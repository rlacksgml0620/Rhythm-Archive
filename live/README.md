# Rhythm Archive · Multi Live

4레인 리듬게임 **Rhythm Archive**에 실시간 멀티플레이(**MULTI LIVE**)를 붙인 웹 버전입니다.
Node.js 서버 하나가 게임 페이지와 멀티 방(WebSocket)을 함께 제공합니다.

```
server.js          게임 파일 제공 + 멀티 방 서버 (WebSocket 경로: /live)
package.json       실행 설정 (의존성: ws)
public/            게임 (index.html, 아이콘, 매니페스트)
public/audio/      선택: 가져온 곡의 MP3 (없으면 그 곡만 자동으로 숨겨짐)
```

## 1. 내 컴퓨터에서 바로 실행

Node.js 18 이상이 필요합니다 (https://nodejs.org).

```bash
npm install
npm start
```

- 브라우저에서 `http://localhost:3000` 을 엽니다.
- **같은 와이파이의 폰으로 같이 하기:** 컴퓨터의 내부 IP로 접속합니다 (예: `http://192.168.0.12:3000`).
  - 내부 IP는 Windows에서 `ipconfig`, Mac에서 `ipconfig getifaddr en0` 로 확인합니다.
  - 방화벽이 3000번 포트를 막으면 허용해 주세요.
- 포트를 바꾸려면 `PORT=8080 npm start` 처럼 실행합니다.

## 2. 웹에 올리기 (Render 무료 플랜 예시)

1. 이 폴더를 GitHub 저장소로 올립니다 (또는 Render에 직접 연결).
2. https://render.com → **New → Web Service** → 저장소 선택
3. 설정
   - Runtime: **Node**
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: Free
4. 배포가 끝나면 나오는 `https://<이름>.onrender.com` 주소를 친구들에게 공유합니다.

> 무료 플랜은 한동안 접속이 없으면 잠들어서, 첫 접속에 30~60초가 걸릴 수 있습니다.
> Railway, Fly.io 등 WebSocket을 지원하는 다른 Node 호스팅에서도 같은 방법으로 동작합니다.
> GitHub Pages, Netlify 같은 **정적 호스팅에는 서버가 없어서 멀티가 동작하지 않습니다** (싱글 플레이만 가능).

## 3. 멀티 라이브 하는 법

1. 홈 → **MULTI LIVE** → 닉네임 입력 → **CREATE ROOM**
2. 화면 오른쪽 위의 **4글자 방 코드**를 친구에게 알려 줍니다. 친구는 코드를 입력하고 **JOIN** (최대 8명)
3. 방장은 **CHANGE SONG** 으로 곡을 고릅니다. 각자 **자기 난이도**를 고르고 **READY**
4. 모두 준비되면 방장이 **START** → 서버 시계에 맞춰 모두 같은 순간에 곡이 시작됩니다
5. 플레이 중 오른쪽 위에 **실시간 순위표**가 나옵니다 (■ 색: 올퍼펙/풀콤보 진행 중 여부)
6. 끝나면 결과 화면 아래에 **LIVE RANKING**, 방으로 돌아가면 **LAST MATCH** 결과가 남습니다

- 멀티에서는 일시정지가 없습니다. 오른쪽 위 **✕** 를 두 번 누르면 그 판을 포기하고 방으로 돌아갑니다.
- 방장이 나가면 다음 사람이 방장이 됩니다.
- 판정, 점수, 업적, 스킨은 싱글 플레이와 같고 기록도 각자 기기에 저장됩니다.

## 4. 가져온 곡 (선택)

`public/audio/` 에 아래 파일을 넣으면 해당 곡이 목록에 나타납니다.

| 파일 | 곡 |
|---|---|
| `matadora.mp3` | MATADORA |
| `midu.mp3` | 弥渡山歌 |
| `superidol.mp3` | Super idol的笑容 |

이 세 곡은 다른 아티스트의 음원입니다. 공개된 주소에 올리면 누구나 파일을 받을 수 있으니,
친구들끼리만 쓰는 주소인지 확인하고 넣어 주세요. 파일이 없으면 나머지 23곡(자체 제작 곡)만으로 정상 동작합니다.

## 5. 게임을 고친 뒤 다시 패키징하기 (원본 저장소 기준)

```bash
python3 web/build.py     # web/game.html -> web/index.html
python3 live/pack.py     # web/index.html, 아이콘, 오디오 -> live/public/
```
