import { ROOMS, LAYERS, roomById } from './rooms.js';
import { player, engine, mountScene } from './player.js';

const $ = (s) => document.querySelector(s);
const KEY = 'nisha:v1';
const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
store.mixes ||= {}; store.since ||= new Date().toISOString().slice(0, 10); store.log ||= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
save();

let room = store.room || 'rain';
let mix = { ...(store.mixes[room] || roomById(room).mix) };

// ссылка с миксом: app.html#r=train&m=train.80,rain.25
(function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const r = h.get('r');
  if (r && ROOMS.some((x) => x.id === r)) {
    room = r; mix = { ...(store.mixes[r] || roomById(r).mix) };
    const m = h.get('m');
    if (m) {
      mix = {};
      m.split(',').forEach((p) => { const [k, v] = p.split('.'); if (LAYERS[k] && +v > 0) mix[k] = Math.min(100, +v) / 100; });
    }
    history.replaceState(null, '', location.pathname);
  }
})();

const scene = mountScene($('#scene'), room);
engine.volume = store.vol ?? 0.8;

// ——— комнаты ———
const list = $('#roomList');
ROOMS.forEach((r, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'room-btn'; b.dataset.id = r.id;
  b.style.setProperty('--c', r.color); b.style.setProperty('--s', r.soft);
  b.innerHTML = `<i></i>${r.short}`;
  b.title = `${r.name} — клавиша ${i + 1}`;
  b.onclick = () => setRoom(r.id);
  list.append(b);
});

function setRoom(id, keepMix) {
  room = id;
  if (!keepMix) mix = { ...(store.mixes[id] || roomById(id).mix) };
  store.room = id; save();
  scene.set(id);
  if (player.playing) player.play(id, mix); else { player.room = id; player.mix = mix; player.emit(); }
  renderRoom(); renderMixer();
}

function renderRoom() {
  const r = roomById(room);
  document.body.style.setProperty('--room', r.color);
  document.body.style.setProperty('--soft', r.soft);
  $('#roomName').textContent = r.name;
  $('#roomMood').textContent = r.mood;
  list.querySelectorAll('.room-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === room)));
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
}

// ——— микшер ———
let rows = [];
function renderMixer() {
  rows = Object.keys(mix);
  const box = $('#mixer');
  box.innerHTML = '';
  rows.forEach((id) => {
    const v = Math.round((mix[id] || 0) * 100);
    const row = document.createElement('div');
    row.className = 'layer';
    row.innerHTML = `<label for="l-${id}">${LAYERS[id]}</label>
      <input class="range" id="l-${id}" type="range" min="0" max="100" value="${v}" style="--v:${v}%">
      <output>${v}</output>`;
    const input = row.querySelector('input'), out = row.querySelector('output');
    input.oninput = () => {
      const val = +input.value;
      input.style.setProperty('--v', val + '%'); out.textContent = val;
      if (val > 0) mix[id] = val / 100; else delete mix[id];
      player.mix = mix;
      if (player.playing && player.room === room) player.setLayer(id, val / 100); else player.emit();
      remember();
    };
    box.append(row);
  });
  renderAdd();
}
function renderAdd() {
  const add = $('#addLayers');
  add.innerHTML = '';
  Object.keys(LAYERS).filter((id) => !rows.includes(id)).forEach((id) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = '+ ' + LAYERS[id];
    b.onclick = () => {
      mix[id] = 0.4;
      if (player.playing && player.room === room) player.setLayer(id, 0.4);
      remember(); renderMixer();
    };
    add.append(b);
  });
}
function remember() { store.mixes[room] = { ...mix }; save(); }
$('#resetMix').onclick = () => {
  delete store.mixes[room]; save();
  mix = { ...roomById(room).mix };
  if (player.playing) player.play(room, mix); else { player.mix = mix; player.emit(); }
  renderMixer();
  toast('Микс вернулся к исходному');
};

// ——— плей ———
const playBtn = $('#play');
const toggle = () => (player.playing ? player.stop() : player.play(room, mix));
playBtn.onclick = (e) => { e.stopPropagation(); toggle(); };
$('#sceneBox').onclick = toggle;
player.onChange(() => {
  $('#sceneBox').classList.toggle('playing', player.playing);
  playBtn.setAttribute('aria-label', player.playing ? 'Пауза' : 'Включить звук');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = player.playing ? 'playing' : 'paused';
  updateMedia();
});

function updateMedia() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: roomById(room).name, artist: 'Ниша', album: 'Живые звуковые комнаты',
    artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
  });
}
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('play', () => player.play(room, mix));
  navigator.mediaSession.setActionHandler('pause', () => player.stop());
}

// ——— громкость ———
const vol = $('#volume');
const setVol = (v) => {
  v = Math.max(0, Math.min(100, v));
  vol.value = v; vol.style.setProperty('--v', v + '%');
  engine.setVolume(v / 100); store.vol = v / 100; save();
};
vol.oninput = () => setVol(+vol.value);
setVol(Math.round(engine.volume * 100));

// ——— таймер ———
const MODES = [
  { id: 'focus', name: 'Фокус 25', min: 25, kind: 'focus' },
  { id: 'deep', name: 'Глубоко 50', min: 50, kind: 'focus' },
  { id: 'break', name: 'Перерыв 5', min: 5, kind: 'break' },
  { id: 'sleep30', name: 'Сон 30', min: 30, kind: 'sleep' },
  { id: 'sleep60', name: 'Сон 60', min: 60, kind: 'sleep' },
];
let mode = MODES[0], endAt = 0, left = mode.min * 60 * 1000, running = false, faded = false;
const modes = $('#modes');
MODES.forEach((m) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.textContent = m.name; b.dataset.id = m.id;
  b.setAttribute('role', 'radio');
  b.onclick = () => setMode(m);
  modes.append(b);
});
function setMode(m) {
  mode = m; running = false; faded = false; left = m.min * 60000;
  if (!player.playing) engine.setVolume(store.vol ?? 0.8);
  renderTimer();
}
const fmt = (ms) => { const s = Math.ceil(ms / 1000); return `${String((s / 60) | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
function renderTimer() {
  modes.querySelectorAll('.chip').forEach((b) => { const on = b.dataset.id === mode.id; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-checked', String(on)); });
  $('#clock').textContent = fmt(left);
  $('#timerGo').textContent = running ? 'Пауза' : left < mode.min * 60000 ? 'Дальше' : 'Старт';
  $('#bar').style.width = (100 * (1 - left / (mode.min * 60000))) + '%';
  document.title = running ? `${fmt(left)} · ${roomById(room).short} — Ниша` : 'Ниша';
  const today = store.log[new Date().toISOString().slice(0, 10)] || 0;
  $('#stats').textContent = today ? `сегодня ${today} мин фокуса` : '';
}
$('#timerGo').onclick = () => {
  if (running) { running = false; left = endAt - Date.now(); }
  else {
    running = true; endAt = Date.now() + left;
    if (!player.playing) player.play(room, mix);
  }
  renderTimer();
};
$('#timerReset').onclick = () => setMode(mode);
setInterval(() => {
  if (!running) return;
  left = Math.max(0, endAt - Date.now());
  if (mode.kind === 'sleep' && !faded && left < 60000 && player.playing) { faded = true; engine.fadeOut(left / 1000); }
  if (left <= 0) finish();
  renderTimer();
}, 250);
function finish() {
  running = false;
  if (mode.kind === 'sleep') { player.stop(); setMode(mode); engine.setVolume(store.vol ?? 0.8); return; }
  engine.bell();
  if (mode.kind === 'focus') {
    const d = new Date().toISOString().slice(0, 10);
    store.log[d] = (store.log[d] || 0) + mode.min; save();
    toast(`${mode.min} минут фокуса — отлично. Перерыв?`, 'Перерыв 5', () => { setMode(MODES[2]); $('#timerGo').click(); });
  } else {
    toast('Перерыв окончен. Ещё одна сессия?', 'Фокус 25', () => { setMode(MODES[0]); $('#timerGo').click(); });
  }
  left = 0;
  setTimeout(() => { if (!running) setMode(mode); }, 50);
}

// ——— поделиться ———
$('#share').onclick = async () => {
  const m = Object.entries(mix).map(([k, v]) => `${k}.${Math.round(v * 100)}`).join(',');
  const url = `${location.origin}${location.pathname}#r=${room}&m=${m}`;
  const data = { title: 'Мой микс в Нише', text: `${roomById(room).name} — послушай мой микс`, url };
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share(data); return; } catch {} }
  try { await navigator.clipboard.writeText(url); toast('Ссылка на микс скопирована'); }
  catch { prompt('Скопируй ссылку:', url); }
};

// ——— установка как приложение ———
let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; $('#install').hidden = false; });
$('#install').onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#install').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// ——— тост ———
let tt;
function toast(text, action, fn) {
  const t = $('#toast');
  t.innerHTML = '';
  t.append(text);
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { fn(); t.classList.remove('show'); }; t.append(b); }
  t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), action ? 9000 : 2600);
}

// ——— клавиши ———
addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea') && e.code !== 'Space') return;
  if (e.code === 'Space') { e.preventDefault(); toggle(); }
  else if (/^Digit[1-6]$/.test(e.code)) setRoom(ROOMS[+e.code.slice(5) - 1].id);
  else if (e.code === 'ArrowUp') { e.preventDefault(); setVol(+vol.value + 5); }
  else if (e.code === 'ArrowDown') { e.preventDefault(); setVol(+vol.value - 5); }
});

player.room = room; player.mix = mix;
renderRoom(); renderMixer(); setMode(MODES[0]); player.emit();
