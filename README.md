# WatchParty

**WatchParty** is a real-time synchronized watch-party, voice lounge, and screen-sharing web application built with **React**, **Django**, **Django Channels (ASGI WebSockets)**, **WebRTC**, and a companion **Chromium extension** for remote playback control.

Create a public or private lounge in one click, hop on low-latency WebRTC voice/video with neural noise suppression, stream movies or browser tabs in cinema mode, and hand over remote Play/Pause/Seek control to friends.

---

## Key Features

- **Public & Private Lounges**: Launch custom 5-character room codes in Video Lounge or Screen Share mode with configurable participant limits and host approval controls (mute on join, voice/webcam permission gates).
- **WebRTC Voice & Video Mesh + AI Noise Suppression**: Multi-peer audio/video calls powered by client-side **RNNoise WebAssembly (`@timephy/rnnoise-wasm`)**, microphone device selection, live audio input metering, Push-to-Talk (`Space`), and per-participant volume sliders.
- **Cinema-Grade Screen Sharing**: Peer-to-peer screen/tab streaming with **Crop Top Bar**, **Picture-in-Picture (PiP)**, fullscreen cinema mode, auto-hiding bottom HUD, live room chat, and floating emoji reactions.
- **Remote Playback Bridge & Control Handover**: Viewers can **Request Control**, and the Host can **Hand Over** or **Take Back** control anytime. The active controller can remotely trigger **Play**, **Pause**, **-10s**, and **+10s** on the host's shared media tab via `watchparty-remote-extension`.
- **Flexible Auth & Friends System**: Supports one-click **Sign in with Google** (verified server-side via `google-auth`), email/username + password, email/mobile OTP, instant Guest sessions, and Discord-style `#tag` friend requests with live online and room presence.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite, Tailwind CSS, Axios, Lucide React, `@react-oauth/google`, `@timephy/rnnoise-wasm` |
| **Backend** | Django, Django REST Framework, Django Channels, Daphne (ASGI), `google-auth` |
| **Real-Time** | WebSockets (`/ws/watchparty/<room_code>/`), WebRTC (`RTCPeerConnection`) |
| **Extension** | Chrome / Brave / Edge Manifest V3 (`chrome.scripting`, `chrome.tabs`) |

---

## Project Structure

```text
WATCHPARTY/
├── backend/                     # Django + DRF + Channels (Daphne ASGI)
│   ├── core/                    # Settings, ASGI entrypoint, root URLs
│   ├── watchparty/              # Models, REST APIs, WebSocket consumers, migrations
│   ├── requirements.txt
│   └── .env.example
├── frontend/                    # React + Vite client
│   ├── src/
│   │   ├── components/          # AuthModal, FriendsManager, ExtensionGuideModal
│   │   ├── pages/               # Home (lounge directory) & Room (WebRTC stage + chat)
│   │   └── services/api.js      # Relative /api Axios client
│   ├── vite.config.js           # Proxies /api and /ws -> http://127.0.0.1:8000
│   └── .env.example
└── watchparty-remote-extension/ # Chromium Manifest V3 remote playback bridge
    ├── manifest.json
    ├── background.js
    └── bridge.js
```

---

## Getting Started

### 1. Backend (`backend/`)

```powershell
cd backend
python -m venv venv
venv\Scripts\python.exe -m pip install -r requirements.txt
venv\Scripts\python.exe manage.py migrate
venv\Scripts\python.exe manage.py runserver
```

> `daphne` is enabled in `INSTALLED_APPS`, so `manage.py runserver` runs the ASGI server supporting both HTTP REST APIs and WebSocket connections on `http://127.0.0.1:8000`.

### 2. Frontend (`frontend/`)

```powershell
cd frontend
npm install
npm run dev
```

Vite starts on `http://localhost:5173` and proxies `/api` and `/ws` (`ws: true`) to `http://127.0.0.1:8000`.

### 3. Remote Playback Extension (Optional, for Host Tab Control)

1. Open `chrome://extensions`, `brave://extensions`, or `edge://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `watchparty-remote-extension/` folder.
4. Refresh the WatchParty room tab; it detects the extension automatically (`Remote Ready`).

---

## Sign in with Google Setup (Optional)

1. **Create a Web OAuth Client ID** in the [Google Cloud Console](https://console.cloud.google.com/apis/credentials) (**APIs & Services -> Credentials -> Create Credentials -> OAuth client ID -> Web application**).
2. **Add Authorized JavaScript Origins**:
   - `http://localhost:5173`
   - `http://localhost:5174`
   - `http://127.0.0.1:5173`
   - `http://127.0.0.1:5174`
3. **Configure `.env` Files**: Copy `backend/.env.example` -> `backend/.env` and `frontend/.env.example` -> `frontend/.env`, then paste the same Client ID into both:
   ```env
   # backend/.env
   GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   ```
   ```env
   # frontend/.env
   VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
   ```
   Restart both servers after saving `.env`.
