<!-- Copilot instructions for contributors and AI coding agents -->
# Project-specific guidance for AI coding agents

This repository is a minimal YouTube-like browser demo. The guidance below highlights the concrete, discoverable patterns an AI agent should know to be immediately productive.

- **Repo entry points**: `package.json` declares `main: "src/server.js"` and scripts:
  - `npm start` → `node src/server.js`
  - `npm run dev` → `nodemon src/server.js`
  Note: `src/server.js` is currently not present in the tree — implement it under `src/` if adding the HTTP server.

- **Database layer**: `src/db/db.js`
  - Uses `better-sqlite3` with a synchronous API.
  - On module load it creates a `data` directory (relative to repo root) and opens `data/videos.db`.
  - It runs schema SQL from `sql/init.sql` if present; otherwise it creates the `videos` table inline.
  - Exported functions: `init`, `insertVideo({ filename, original_name, mime, size, title, description })`, `getVideos({limit,offset})`, `getVideoById(id)`.
  - Example usage inside new endpoints: `const db = require('./db/db'); const video = db.insertVideo({ filename, original_name, mime, size, title, description });`

- **Schema**: `sql/init.sql` — canonical columns: `id, filename, original_name, mime, size, title, description, created_at`.
  - Keep schema changes backward compatible with the simple retrieval patterns in `db.js` (select * and order by `created_at`).

- **File storage**: There is a `data/` folder created at runtime for the SQLite DB. If adding uploaded video files, prefer `data/uploads/` or similar relative to the repo root and ensure `src/db/db.js` behavior is preserved.

- **Dependencies & runtime**:
  - Key runtime deps: `express`, `multer`, `better-sqlite3`, `ws`, `node-fetch`.
  - Dev: `nodemon` (used by `npm run dev`).
  - Typical start sequence for local development:
    - `npm install`
    - `npm run dev`

- **Patterns & conventions to follow**
  - Keep the DB access synchronous and centralized in `src/db/db.js` — other modules require it and call exported functions directly.
  - Keep initialization idempotent: `init()` is called on import; follow that pattern for other init steps.
  - Use `sql/init.sql` as the source of truth for schema changes when possible.
  - Route handlers (to be created in `src/`) should return plain JS objects that mirror the `videos` table columns (no hidden transforms).

- **Areas that need attention / discovered gaps**
  - `src/server.js` is referenced but missing; implementing it is the natural next step (Express app, `POST /upload` using `multer`, `GET /videos`, `GET /videos/:id`).
  - No tests or CI config are present — if adding tests, prefer small integration tests that exercise `src/db/db.js` against an ephemeral `data/` directory.

- **When modifying DB or storage behavior**
  - Update `sql/init.sql` and keep `src/db/db.js` compatible with `getVideos()` and `getVideoById()` usage.
  - Avoid introducing async DB drivers unless you also centralize migration and adapt all call sites.

If anything in these notes is unclear or you'd like me to expand examples (for example, scaffolding `src/server.js` with upload endpoints or a test harness), tell me which area to prioritize and I'll update the file.
