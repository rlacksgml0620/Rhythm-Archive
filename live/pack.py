#!/usr/bin/env python3
"""Copy the built game into live/public so `npm start` serves it.

Run from the repository root after editing web/game.html:
    python3 web/build.py && python3 live/pack.py
Audio files for imported tracks are copied only if they exist in web/audio/.
"""
import pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
WEB, PUB = ROOT / "web", ROOT / "live" / "public"
PUB.mkdir(parents=True, exist_ok=True)
for name in ["index.html", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"]:
    shutil.copy2(WEB / name, PUB / name)
(PUB / "audio").mkdir(exist_ok=True)
copied = []
for mp3 in sorted((WEB / "audio").glob("*.mp3")):
    shutil.copy2(mp3, PUB / "audio" / mp3.name)
    copied.append(mp3.name)
print("packed", PUB, "audio:", ", ".join(copied) or "none")
