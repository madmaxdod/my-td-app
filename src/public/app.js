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

let player = null;
let duration = 0;
let selected = false;
let progressTimer = null;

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
  const start = Number(startSlider.value || 0);
  let end = Number(endSlider.value || 0);
  if (end - start > 15) end = start + 15;
  const dur = Math.max(0, end - start);
  const payload = {
    filename: currentVideo.filename,
    original_name: currentVideo.original_name,
    mime: 'youtube/video',
    size: 0,
    title: currentVideo.title || 'untitled',
    description: currentVideo.description || '',
    start_sec: start,
    clip_duration: dur
  };
  await apiInsertVideo(payload);
});

// Load IFrame API then first video
const tag = document.createElement('script');
tag.src = 'https://www.youtube.com/iframe_api';
document.body.appendChild(tag);
window.onYouTubeIframeAPIReady = () => {
  loadRandom();
};
