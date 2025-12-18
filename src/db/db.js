const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'videos.db');
const db = new Database(dbPath);

function init() {
  const schemaPath = path.join(__dirname, '../../sql/init.sql');
  if (fs.existsSync(schemaPath)) {
    const sql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(sql);
  } else {
    db.exec(`CREATE TABLE IF NOT EXISTS videos (id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL, original_name TEXT, mime TEXT, size INTEGER, title TEXT, description TEXT, video_url TEXT, start_sec REAL DEFAULT 0, end_sec REAL, clip_duration REAL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);`);
  }

  // best-effort migrations for existing DBs
  try { db.exec('ALTER TABLE videos ADD COLUMN start_sec REAL DEFAULT 0'); } catch (e) {}
  try { db.exec('ALTER TABLE videos ADD COLUMN clip_duration REAL'); } catch (e) {}
  try { db.exec('ALTER TABLE videos ADD COLUMN video_url TEXT'); } catch (e) {}
  try { db.exec('ALTER TABLE videos ADD COLUMN end_sec REAL'); } catch (e) {}
}

function insertVideo({ filename, original_name, mime, size, title, description, video_url, start_sec, end_sec, clip_duration }) {
  const stmt = db.prepare('INSERT INTO videos (filename, original_name, mime, size, title, description, video_url, start_sec, end_sec, clip_duration) VALUES (?,?,?,?,?,?,?,?,?,?)');
  const info = stmt.run(
    filename,
    original_name || '',
    mime || '',
    size || 0,
    title || '',
    description || '',
    video_url || '',
    Number.isFinite(start_sec) ? start_sec : 0,
    Number.isFinite(end_sec) ? end_sec : null,
    Number.isFinite(clip_duration) ? clip_duration : null
  );
  return getVideoById(info.lastInsertRowid);
}

function getVideos({ limit = 100, offset = 0 } = {}) {
  const stmt = db.prepare('SELECT * FROM videos ORDER BY created_at DESC LIMIT ? OFFSET ?');
  return stmt.all(limit, offset);
}

function getRandomVideos({ limit = 20 } = {}) {
  const stmt = db.prepare('SELECT * FROM videos ORDER BY RANDOM() LIMIT ?');
  return stmt.all(limit);
}

function getVideoById(id) {
  const stmt = db.prepare('SELECT * FROM videos WHERE id = ?');
  return stmt.get(id);
}

init();

module.exports = { init, insertVideo, getVideos, getRandomVideos, getVideoById };
