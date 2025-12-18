# YT Browser Demo

Minimal YouTube-like browser demo with local SQLite storage, WebSocket/SSE live updates, and a static UI.

## Run locally (Node 18)
```bash
export NVM_DIR="$HOME/.nvm" && [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
nvm use 18
cd "/Users/maxdodziuk/Documents/CU Sophmore Year 25-26/AI:DES/FinalProjectAI-Des/yt-browser-demo"
cp .env.example .env  # set YOUTUBE_API_KEY in .env
npm install
PORT=3000 node src/server.js
```

Open `http://localhost:3000` for the UI. The server exposes:
- `GET /api/search?q=...` — server-side YouTube proxy (uses `YOUTUBE_API_KEY`).
- `GET /api/videos` — list stored rows.
- `GET /api/videos/random?limit=20` — random slice for the discovery feed.
- `GET /api/videos/:id` — fetch one row.
- `POST /api/videos` — insert metadata `{ filename, title, description, original_name, mime, size }`.
- `GET /ws` (WebSocket) — broadcasts `{ type: "new_video", video }` on inserts.
- `GET /events` (SSE) — same broadcast as SSE for one-way consumers.

## TouchDesigner integration (two options)
- **WebSocket DAT**: connect to `ws://localhost:3000/ws`; on message parse JSON and react to `type === "new_video"` (payload is full DB row).
- **SSE (HTTP DAT)**: open `http://localhost:3000/events`; each line-delimited event contains JSON with the same payload. Suitable if WS is undesired.

## Notes
- Database lives at `data/videos.db` (created automatically). Schema matches `sql/init.sql`.
- Backend stays synchronous via `better-sqlite3`; no migrations needed for current fields.
- Multer is included but not yet wired; current flow stores only metadata from YouTube searches.