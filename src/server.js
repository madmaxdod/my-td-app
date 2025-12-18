require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
// node-fetch is ESM; use dynamic import wrapper in CJS
const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));
const WebSocket = require('ws');
const db = require('./db/db');
const { getFirestore } = require('./firebase');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const firestore = getFirestore();

// Serve static client
app.use(express.static(path.join(__dirname, 'public')));

// SSE clients registry
const sseClients = new Set();

// API: list videos
app.get('/api/videos', async (req, res) => {
  const limit = parseInt(req.query.limit || '100', 10);
  const offset = parseInt(req.query.offset || '0', 10);

  if (firestore) {
    try {
      const snap = await firestore.collection('videos').orderBy('created_at', 'desc').offset(offset).limit(limit).get();
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return res.json(rows);
    } catch (err) {
      console.error('Firestore read failed, falling back to SQLite', err);
    }
  }

  try {
    const rows = db.getVideos({ limit, offset });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// API: random videos (for discovery feed)
app.get('/api/videos/random', (req, res) => {
  const limit = parseInt(req.query.limit || '20', 10);
  try {
    const rows = db.getRandomVideos({ limit });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// API: random live feed from YouTube (not limited to stored videos)
app.get('/api/videos/random-live', async (req, res) => {
  const limit = parseInt(req.query.limit || '1', 10);
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(500).json({ error: 'YOUTUBE_API_KEY not configured' });

  // lightweight random query seeds to diversify results
  const seeds = ['music', 'lofi', 'news', 'sports', 'travel', 'gaming', 'tech', 'science', 'documentary', 'live', 'nature', 'space', 'classical'];
  const seed = seeds[Math.floor(Math.random() * seeds.length)];
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=${Math.min(10, Math.max(1, limit * 3))}&order=relevance&q=${encodeURIComponent(seed)}&key=${encodeURIComponent(key)}`;
    const r = await fetch(url);
    const text = await r.text();
    if (!r.ok) {
      console.error('YouTube random-live error', r.status, text);
      return res.status(r.status).json({ error: 'YouTube API error', status: r.status, body: text });
    }
    const json = JSON.parse(text);
    const items = (json.items || []).map((it) => {
      const vid = it.id && it.id.videoId;
      const sn = it.snippet || {};
      return {
        id: vid,
        filename: vid,
        original_name: sn.channelTitle || '',
        title: sn.title || '',
        description: sn.description || '',
        thumb: sn.thumbnails && sn.thumbnails.high && sn.thumbnails.high.url,
      };
    }).filter((x) => x.filename);
    // pick a random subset up to limit
    const shuffled = items.sort(() => 0.5 - Math.random()).slice(0, limit);
    res.json(shuffled);
  } catch (err) {
    console.error('random-live exception', err);
    res.status(500).json({ error: String(err) });
  }
});

// API: get single video
app.get('/api/videos/:id', async (req, res) => {
  if (firestore) {
    try {
      const doc = await firestore.collection('videos').doc(String(req.params.id)).get();
      if (doc.exists) return res.json({ id: doc.id, ...doc.data() });
    } catch (err) {
      console.error('Firestore get failed, falling back to SQLite', err);
    }
  }

  try {
    const row = db.getVideoById(req.params.id);
    if (!row) return res.status(404).json({ error: 'not found' });
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Health check (confirms env)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    hasApiKey: Boolean(process.env.YOUTUBE_API_KEY),
    port: PORT,
  });
});

// API: insert video metadata (expects JSON)
app.post('/api/videos', async (req, res) => {
  const { filename, original_name, mime, size, title, description, video_url, start_sec, end_sec } = req.body || {};
  if (!filename || !title) return res.status(400).json({ error: 'filename and title are required' });
  if (!video_url) return res.status(400).json({ error: 'video_url is required' });

  const start = Number.isFinite(Number(start_sec)) ? Number(start_sec) : 0;
  const end = Number.isFinite(Number(end_sec)) ? Number(end_sec) : null;
  const dur = end !== null ? Math.max(0, end - start) : null;
  if (end !== null && end <= start) return res.status(400).json({ error: 'end_sec must be greater than start_sec' });
  if (dur !== null && dur > 15) return res.status(400).json({ error: 'clip duration must be <= 15 seconds' });

  try {
    const video = db.insertVideo({ filename, original_name, mime, size, title, description, video_url, start_sec: start, end_sec: end, clip_duration: dur });

    if (firestore) {
      try {
        const docId = String(video.id);
        await firestore.collection('videos').doc(docId).set({ ...video, created_at: video.created_at || new Date().toISOString() });
      } catch (err) {
        console.error('Firestore write failed', err);
      }
    }

    // broadcast via WebSocket
    const payload = JSON.stringify({ type: 'new_video', video });
    if (wss && wss.clients) {
      wss.clients.forEach((c) => {
        if (c.readyState === WebSocket.OPEN) c.send(payload);
      });
    }
    // broadcast via SSE
    sseClients.forEach((resClient) => {
      resClient.write(`data: ${payload}\n\n`);
    });
    res.status(201).json(video);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// SSE endpoint for one-way live updates (TouchDesigner-friendly)
app.get('/events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();
  res.write(`data: ${JSON.stringify({ type: 'hello', now: new Date().toISOString() })}\n\n`);
  sseClients.add(res);
  req.on('close', () => {
    sseClients.delete(res);
  });
});

// Server-side YouTube search proxy — protects API key
app.get('/api/search', async (req, res) => {
  const q = req.query.q;
  if (!q) return res.status(400).json({ error: 'q required' });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return res.status(500).json({ error: 'YOUTUBE_API_KEY not configured' });
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`;
    const r = await fetch(url);
    const text = await r.text();
    if (!r.ok) {
      console.error('YouTube API error', r.status, text);
      return res.status(r.status).json({ error: 'YouTube API error', status: r.status, body: text });
    }
    const json = JSON.parse(text);
    if (json.error) {
      console.error('YouTube API error payload', json.error);
      return res.status(502).json({ error: json.error });
    }
    res.json(json);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Start HTTP server and WebSocket server
const server = app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

const wss = new WebSocket.Server({ server, path: '/ws' });
wss.on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'hello', now: new Date().toISOString() }));
});

module.exports = { app, server, wss };
