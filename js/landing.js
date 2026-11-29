import { ROOMS, LAYERS, roomById } from './rooms.js';
import { player, engine, mountScene } from './player.js';

const $ = (s, el = document) => el.querySelector(s);
const PLAY = '<svg class="i-play" viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>';

// ——— герой ———
let heroRoom = 'rain';
const heroScene = mountScene($('#heroCanvas'), heroRoom);
const heroRooms = $('#heroRooms');
ROOMS.forEach((r) => {
  const b = document.createElement('button');
  b.className = 'chip'; b.type = 'button'; b.textContent = r.short; b.dataset.id = r.id;
  b.onclick = () => setHero(r.id, player.playing);
  heroRooms.append(b);
});
function setHero(id, andPlay) {
  heroRoom = id;
  heroScene.set(id);
  if (andPlay) player.play(id); else player.emit();
}
$('#heroPlay').onclick = () => player.toggle(heroRoom);
$('#heroListen').onclick = () => {
  if (!player.playing) player.play(heroRoom);
  $('#stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

// ——— сетка комнат ———
const grid = $('#roomGrid');
ROOMS.forEach((r, i) => {
  const el = document.createElement('article');
  el.className = 'room reveal'; el.dataset.id = r.id;
  el.innerHTML = `
    <div class="arch-frame"><div class="arch"><canvas></canvas></div></div>
    <button class="play" type="button" aria-label="Слушать: ${r.name}">${PLAY}</button>
    <div class="room-meta"><span class="room-num">0${i + 1}</span><h3>${r.name}</h3><span class="eq"><i></i><i></i><i></i></span></div>
    <p>${r.mood}</p>
    <div class="tags">${Object.keys(r.mix).map((k) => `<span>${LAYERS[k]}</span>`).join('')}</div>`;
  mountScene($('canvas', el), r.id);
  $('.play', el).onclick = () => { player.toggle(r.id); if (heroRoom !== r.id) { heroRoom = r.id; heroScene.set(r.id); } };
  grid.append(el);
});

// ——— состояние ———
player.onChange(() => {
  const on = player.playing;
  $('#stage').classList.toggle('playing', on && player.room === heroRoom);
  $('#heroPlay').setAttribute('aria-label', on ? 'Пауза' : 'Включить звук');
  heroRooms.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === heroRoom)));
  const r = roomById(heroRoom);
  $('#heroCap').textContent = `${r.name} · ${Object.keys(r.mix).map((k) => LAYERS[k].toLowerCase()).join(', ')}`;
  document.querySelectorAll('.room').forEach((el) => el.classList.toggle('playing', on && el.dataset.id === player.room));
  $('#scopeBtn').textContent = on ? 'Пауза' : 'Включить';
});
player.emit();

// ——— осциллограф ———
const scope = $('#scope'), sc = scope.getContext('2d');
let data = null;
$('#scopeBtn').onclick = () => player.toggle(player.room || heroRoom);
function drawScope() {
  const dpr = Math.min(2, devicePixelRatio || 1), W = scope.clientWidth, H = scope.clientHeight;
  if (scope.width !== W * dpr) { scope.width = W * dpr; scope.height = H * dpr; }
  sc.setTransform(dpr, 0, 0, dpr, 0, 0);
  sc.clearRect(0, 0, W, H);
  sc.strokeStyle = 'rgba(241,235,224,.12)'; sc.lineWidth = 1;
  for (let y = 0; y <= 4; y++) { sc.beginPath(); sc.moveTo(0, (H / 4) * y); sc.lineTo(W, (H / 4) * y); sc.stroke(); }
  sc.strokeStyle = '#F1EBE0'; sc.lineWidth = 1.6; sc.beginPath();
  if (engine.analyser && player.playing) {
    data = data || new Float32Array(engine.analyser.fftSize);
    engine.analyser.getFloatTimeDomainData(data);
    const step = data.length / W;
    for (let x = 0; x < W; x++) { const v = data[(x * step) | 0]; const y = H / 2 + v * H * 0.9; x ? sc.lineTo(x, y) : sc.moveTo(x, y); }
  } else {
    const t = performance.now() / 1000;
    for (let x = 0; x < W; x++) { const y = H / 2 + Math.sin(x / 40 + t) * 2 * Math.sin(x / 300 + t * 0.3); x ? sc.lineTo(x, y) : sc.moveTo(x, y); }
  }
  sc.stroke();
  if (player.playing) {
    $('#counter').innerHTML = `Звуковых событий создано: <b>${engine.count.toLocaleString('ru')}</b> · из них повторов: <b>0</b>`;
  }
  requestAnimationFrame(drawScope);
}
requestAnimationFrame(drawScope);

// ——— мелочи ———
const top = $('.top');
addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 10), { passive: true });
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
