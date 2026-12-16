// Rhythm Archive server: serves the game (./public) and runs multi live rooms over WebSocket (/live).
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PUBLIC = path.join(__dirname, "public");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8",
};

function serveStatic(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, "http://localhost").pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel === "/") rel = "/index.html";
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Content-Length": st.size,
      "Cache-Control": file.endsWith(".html") ? "no-cache" : "public, max-age=86400",
    });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

// ------------------------------------------------------------------ rooms
const MAX_PLAYERS = 8;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const START_DELAY_MS = 1500;                   // time for every client to receive "start"
const rooms = new Map();
let nextId = 1;

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));
const cleanName = (n) => String(n || "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 12) || "PLAYER";
const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };

function makeCode() {
  for (;;) {
    let c = "";
    for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}
function snapshot(room) {
  return {
    code: room.code, hostId: room.hostId, songId: room.songId, phase: room.phase,
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, diff: p.diff, ready: p.ready, state: p.state })),
  };
}
function broadcast(room, msg) { for (const p of room.players.values()) send(p.ws, msg); }
function sendRoom(room) { broadcast(room, { type: "room", room: snapshot(room) }); }
function joinRoom(p, room) {
  p.room = room; p.ready = false; p.state = "lobby"; p.final = null;
  room.players.set(p.id, p);
  sendRoom(room);
}
function leaveRoom(p) {
  const room = p.room;
  if (!room) return;
  room.players.delete(p.id);
  p.room = null;
  if (!room.players.size) { clearTimeout(room.timer); rooms.delete(room.code); return; }
  if (room.hostId === p.id) room.hostId = room.players.keys().next().value;
  if (room.phase === "playing") finishIfDone(room);
  sendRoom(room);
}
function finishIfDone(room, force = false) {
  if (room.phase !== "playing") return;
  if (!force && [...room.players.values()].some((p) => p.state === "playing")) return;
  clearTimeout(room.timer);
  const list = [...room.players.values()]
    .map((p) => ({ id: p.id, name: p.name, diff: p.diff, ...(p.final || { score: 0, dnf: true }) }))
    .sort((a, b) => b.score - a.score);
  room.phase = "lobby";
  for (const p of room.players.values()) { p.state = "lobby"; p.ready = false; p.final = null; }
  broadcast(room, { type: "results", songId: room.songId, list });
  sendRoom(room);
}

function onMessage(p, m) {
  const room = p.room;
  switch (m.type) {
    case "ping":
      return send(p.ws, { type: "pong", t: m.t, server: Date.now() });
    case "hello":
      p.name = cleanName(m.name);
      return;
    case "create": {
      if (room) leaveRoom(p);
      const r = { code: makeCode(), hostId: p.id, songId: String(m.songId || "demo_neon_pulse").slice(0, 64), phase: "lobby", players: new Map(), timer: null };
      rooms.set(r.code, r);
      p.diff = clampInt(m.diff, 0, 3);
      return joinRoom(p, r);
    }
    case "join": {
      const r = rooms.get(String(m.code || "").toUpperCase());
      if (!r) return send(p.ws, { type: "error", message: "ROOM NOT FOUND" });
      if (r.players.size >= MAX_PLAYERS) return send(p.ws, { type: "error", message: "ROOM IS FULL" });
      if (r.phase !== "lobby") return send(p.ws, { type: "error", message: "MATCH IN PROGRESS" });
      if (room) leaveRoom(p);
      p.diff = clampInt(m.diff, 0, 3);
      return joinRoom(p, r);
    }
    case "leave":
      return leaveRoom(p);
    case "setSong":
      if (!room || room.hostId !== p.id || room.phase !== "lobby") return;
      room.songId = String(m.songId || "").slice(0, 64);
      for (const q of room.players.values()) q.ready = false;
      return sendRoom(room);
    case "setDiff":
      if (!room || room.phase !== "lobby") return;
      p.diff = clampInt(m.diff, 0, 3);
      return sendRoom(room);
    case "ready":
      if (!room || room.phase !== "lobby") return;
      p.ready = !!m.ready;
      return sendRoom(room);
    case "start": {
      if (!room || room.hostId !== p.id || room.phase !== "lobby") return;
      if (![...room.players.values()].every((q) => q.ready || q.id === p.id)) return send(p.ws, { type: "error", message: "NOT EVERYONE IS READY" });
      room.phase = "playing";
      const startAt = Date.now() + START_DELAY_MS, diffs = {};
      for (const q of room.players.values()) { q.state = "playing"; q.final = null; diffs[q.id] = q.diff; }
      broadcast(room, { type: "start", songId: room.songId, startAt, diffs });
      const seconds = clampInt(m.duration, 30, 600);
      room.timer = setTimeout(() => finishIfDone(room, true), START_DELAY_MS + (seconds + 30) * 1000);
      return sendRoom(room);
    }
    case "progress":
      if (!room || p.state !== "playing") return;
      if (Date.now() - p.lastProgress < 120) return;
      p.lastProgress = Date.now();
      return broadcast(room, { type: "progress", id: p.id, score: clampInt(m.score, 0, 1e6), combo: clampInt(m.combo, 0, 1e5), ap: !!m.ap, fc: !!m.fc });
    case "final":
      if (!room || p.state !== "playing") return;
      p.state = "done";
      p.final = {
        score: clampInt(m.score, 0, 1e6), rank: String(m.rank || "").slice(0, 3), ap: !!m.ap, fc: !!m.fc,
        cleared: !!m.cleared, maxCombo: clampInt(m.maxCombo, 0, 1e5), forfeit: !!m.forfeit,
      };
      broadcast(room, { type: "progress", id: p.id, score: p.final.score, combo: 0, ap: p.final.ap, fc: p.final.fc, done: true });
      sendRoom(room);
      return finishIfDone(room);
  }
}

function createServer() {
  const server = http.createServer(serveStatic);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on("upgrade", (req, socket, head) => {
    if (new URL(req.url, "http://localhost").pathname !== "/live") return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });
  wss.on("connection", (ws) => {
    const p = { id: "p" + nextId++, name: "PLAYER", ws, room: null, diff: 1, ready: false, state: "lobby", final: null, alive: true, lastProgress: 0 };
    ws.on("pong", () => { p.alive = true; });
    ws.on("message", (data) => {
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (m && typeof m.type === "string") onMessage(p, m);
    });
    ws.on("close", () => leaveRoom(p));
    send(ws, { type: "welcome", id: p.id });
  });
  // drop connections that stopped answering
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      const p = [...rooms.values()].flatMap((r) => [...r.players.values()]).find((x) => x.ws === ws);
      if (p && !p.alive) { ws.terminate(); continue; }
      if (p) p.alive = false;
      ws.ping();
    }
  }, 30000);
  server.on("close", () => clearInterval(beat));
  return server;
}

module.exports = { createServer };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => console.log(`Rhythm Archive running on http://localhost:${port}`));
}
