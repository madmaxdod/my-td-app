import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getDatabase, ref, push, set } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js';

// Provide your Firebase web config here or via window.FIREBASE_CONFIG before this script loads.
// You can find it in Firebase Console → Project settings → General → Your apps → Config.
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBYvqi0G9xW8A9fw5SLr7QAC1yhybTEUjk",
  authDomain: "tdinator-576a7.firebaseapp.com",
  databaseURL: "https://tdinator-576a7-default-rtdb.firebaseio.com",
  projectId: "tdinator-576a7",
  storageBucket: "tdinator-576a7.appspot.com",
  messagingSenderId: "632956965854",
  appId: "1:632956965854:web:f9797c5d8803528d5b834f",
  measurementId: "G-ZGPRP5L27G",
};

let rtdb = null;

function hasValidFirebaseConfig(cfg) {
  return cfg && cfg.apiKey && cfg.projectId && cfg.databaseURL && !cfg.apiKey.includes('REPLACE_ME');
}

function ensureRTDB() {
  if (rtdb) return rtdb;
  if (!hasValidFirebaseConfig(firebaseConfig)) {
    console.warn('Firebase config missing; skipping Realtime Database writes.');
    return null;
  }
  try {
    const app = initializeApp(firebaseConfig);
    rtdb = getDatabase(app);
    return rtdb;
  } catch (err) {
    console.error('Firebase init failed', err);
    return null;
  }
}

async function saveClipToRTDB(record) {
  const db = ensureRTDB();
  if (!db) return;
  try {
    const clipsRef = ref(db, 'clips');
    const newRef = push(clipsRef);
    await set(newRef, record);
  } catch (err) {
    console.error('Realtime DB write failed', err);
  }
}

async function apiGetRandomVideos(limit = 1) {
  const res = await fetch('/api/videos/random-live?limit=' + encodeURIComponent(limit));
  return res.json();
}

async function apiInsertVideo(payload) {
  const res = await fetch('/api/videos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

let currentVideo = null;
const playerContainer = document.getElementById('player-container');
const selectBtn = document.getElementById('select-btn');
const startSlider = document.getElementById('start-slider');
const endSlider = document.getElementById('end-slider');
const progress = document.getElementById('progress');
const startLabel = document.getElementById('start-label');
const endLabel = document.getElementById('end-label');
const progressLabel = document.getElementById('progress-label');
const controls = document.getElementById('controls');
const skipBtn = document.getElementById('skip');
const saveBtn = document.getElementById('save');
const sendStatus = document.getElementById('send-status');

let player = null;
let duration = 0;
let selected = false;
let progressTimer = null;
let isSending = false;
let sentForClipKey = null;

function setSendStatus(text, show = true) {
  if (!sendStatus) return;
  sendStatus.textContent = text;
  sendStatus.style.display = show ? 'inline-block' : 'none';
}

function resetSendState() {
  isSending = false;
  sentForClipKey = null;
  saveBtn.disabled = false;
  saveBtn.textContent = 'Send clip';
  setSendStatus('', false);
}

function clipKey(filename, start, end) {
  return `${filename || ''}:${start}:${end}`;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function syncLabels() {
  startLabel.textContent = `${startSlider.value}s`;
  endLabel.textContent = `${endSlider.value}s`;
  progressLabel.textContent = `${formatTime(progress.value)} / ${formatTime(duration)}`;
}

function clampClipSpan() {
  const start = Number(startSlider.value);
  let end = Number(endSlider.value);
  if (end - start > 15) end = start + 15;
  if (end > duration) end = duration;
  if (start >= end) end = Math.min(start + 1, duration);
  endSlider.value = end;
}

function updateRanges() {
  startSlider.max = duration || 0;
  endSlider.max = duration || 0;
  progress.max = duration || 0;
  clampClipSpan();
  syncLabels();
}

function attachProgressUpdater() {
  if (progressTimer) clearInterval(progressTimer);
  progressTimer = setInterval(() => {
    if (!player || typeof player.getCurrentTime !== 'function') return;
    const t = player.getCurrentTime();
    progress.value = t;
    syncLabels();
  }, 500);
}

function onPlayerReady() {
  duration = player.getDuration() || 0;
  startSlider.value = 0;
  endSlider.value = Math.min(15, duration || 15);
  progress.value = 0;
  updateRanges();
  attachProgressUpdater();
  player.playVideo();
}

function createPlayer(videoId) {
  if (player) {
    player.loadVideoById(videoId);
    return;
  }
  player = new YT.Player('player-container', {
    videoId,
    playerVars: {
      autoplay: 1,
      mute: 1,
      rel: 0,
      controls: 1,
      playsinline: 1,
    },
    events: {
      onReady: onPlayerReady,
      onStateChange: (ev) => {
        if (ev.data === YT.PlayerState.PLAYING && duration === 0) {
          duration = player.getDuration() || 0;
          updateRanges();
        }
      },
    },
  });
}

function applyClipPreview() {
  if (!player) return;
  const start = Number(startSlider.value || 0);
  clampClipSpan();
  player.seekTo(start, true);
  player.playVideo();
}

async function loadRandom() {
  try {
    const vids = await apiGetRandomVideos(1);
    if (!vids || !vids.length) return;
    currentVideo = vids[0];
    selected = false;
    resetSendState();
    selectBtn.textContent = 'Select this video';
    controls.classList.remove('active');
    createPlayer(currentVideo.filename);
  } catch (e) {
    console.error('random load', e);
  }
}

selectBtn.addEventListener('click', () => {
  if (!currentVideo) return;
  selected = true;
  selectBtn.textContent = 'Selected';
  resetSendState();
  // set clip to current playback position when selecting
  const currentTime = player?.getCurrentTime ? player.getCurrentTime() : 0;
  startSlider.value = Math.max(0, Math.min(currentTime, duration));
  endSlider.value = Math.min(duration, Number(startSlider.value) + 15);
  clampClipSpan();
  controls.classList.add('active');
  applyClipPreview();
});

skipBtn.addEventListener('click', loadRandom);
startSlider.addEventListener('input', () => { clampClipSpan(); syncLabels(); if (selected) applyClipPreview(); });
endSlider.addEventListener('input', () => { clampClipSpan(); syncLabels(); if (selected) applyClipPreview(); });
progress.addEventListener('input', () => {
  if (!player) return;
  player.seekTo(Number(progress.value || 0), true);
});

document.getElementById('save').addEventListener('click', async () => {
  if (!currentVideo || !selected) return;
  if (isSending) return;
  const start = Number(startSlider.value || 0);
  let end = Number(endSlider.value || 0);
  if (end - start > 15) end = start + 15;
  const dur = Math.max(0, end - start);
  const key = clipKey(currentVideo.filename, start, end);
  if (sentForClipKey && sentForClipKey === key) return;

  const payload = {
    filename: currentVideo.filename,
    original_name: currentVideo.original_name,
    video_url: `https://www.youtube.com/watch?v=${currentVideo.filename}`,
    mime: 'youtube/video',
    size: 0,
    title: currentVideo.title || 'untitled',
    description: currentVideo.description || '',
    start_sec: start,
    end_sec: end,
    clip_duration: dur
  };

  isSending = true;
  saveBtn.disabled = true;
  saveBtn.textContent = 'Sending...';
  setSendStatus('', false);

  try {
    const saved = await apiInsertVideo(payload);
    const record = { ...payload, id: saved?.id || null, created_at: saved?.created_at || new Date().toISOString() };
    await saveClipToRTDB(record);
    sentForClipKey = key;
    saveBtn.textContent = 'Sent';
    setSendStatus('Clip sent', true);
  } catch (err) {
    console.error('send clip failed', err);
    saveBtn.disabled = false;
    saveBtn.textContent = 'Send clip';
    setSendStatus('Send failed', true);
  } finally {
    isSending = false;
  }
});

// Load IFrame API then first video
const tag = document.createElement('script');
tag.src = 'https://www.youtube.com/iframe_api';
document.body.appendChild(tag);
window.onYouTubeIframeAPIReady = () => {
  loadRandom();
};
