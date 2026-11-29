// Ниша — живые картинки комнат. Плоские цвета в духе ризографии,
// реагируют на звук: молния вспыхивает вместе с громом, птица пролетает, когда поёт.

const TAU = Math.PI * 2;
const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const wob = (x) => 0.5 + 0.25 * Math.sin(x) + 0.15 * Math.sin(x * 2.3 + 1.3) + 0.1 * Math.sin(x * 5.1 + 2.1);
const decay = (v, rate, dt) => v * Math.pow(rate, dt * 60);

function base() {
  return { key: '', parts: [] };
}

// ——— Дождь у окна ———
function rain() {
  const S = base();
  S.flash = 0; S.bolt = null; S.drops = []; S.ripples = [];
  S.layout = (w, h) => {
    const r = rng(7), gy = h * 0.8;
    S.far = []; S.near = [];
    for (let x = -10; x < w + 10;) { const bw = w * (0.06 + r() * 0.09); S.far.push({ x, bw, bh: h * (0.25 + r() * 0.32) }); x += bw + w * 0.005; }
    for (let x = -20; x < w + 20;) {
      const bw = w * (0.1 + r() * 0.14), bh = h * (0.14 + r() * 0.3), win = [];
      const cols = Math.max(2, (bw / (w * 0.035)) | 0), rows = Math.max(2, (bh / (h * 0.045)) | 0);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows - 1; j++) win.push({ i, j, on: r() < 0.32, cols, rows });
      S.near.push({ x, bw, bh, win }); x += bw + w * 0.01;
    }
    S.gy = gy;
    S.clouds = Array.from({ length: 5 }, () => ({ x: r() * w, y: h * (0.06 + r() * 0.3), l: w * (0.25 + r() * 0.4), sp: 4 + r() * 8 }));
  };
  S.on = (name, d) => {
    if (name === 'thunder') {
      S.flash = d.near ? 0.9 : 0.35;
      if (d.near) S.boltSeed = (Math.random() * 1e9) | 0, S.bolt = 0.25;
    }
    if (name === 'drop') S.ripples.push({ x: Math.random(), y: Math.random(), a: 1 });
  };
  S.draw = (c, w, h, t, dt, mix) => {
    const amt = mix.rain ?? 0.6;
    c.fillStyle = '#A9BED0'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.22)';
    for (const cl of S.clouds) {
      const x = ((cl.x + t * cl.sp) % (w + cl.l)) - cl.l;
      c.beginPath(); c.roundRect(x, cl.y, cl.l, h * 0.025, h * 0.0125); c.fill();
    }
    c.fillStyle = '#7F9AB0';
    for (const b of S.far) c.fillRect(b.x, S.gy - b.bh, b.bw, b.bh);
    if (S.bolt > 0) {
      const r = rng(S.boltSeed);
      c.strokeStyle = `rgba(255,252,235,${Math.min(1, S.bolt * 5)})`; c.lineWidth = Math.max(1.5, w * 0.004);
      c.beginPath(); let x = w * (0.2 + r() * 0.6), y = 0; c.moveTo(x, y);
      while (y < S.gy - h * 0.35) { x += (r() - 0.5) * w * 0.09; y += h * (0.03 + r() * 0.05); c.lineTo(x, y); }
      c.stroke(); S.bolt -= dt;
    }
    for (const b of S.near) {
      c.fillStyle = '#3E5C76'; c.fillRect(b.x, S.gy - b.bh, b.bw, b.bh);
      const cw = b.bw / b.win[0].cols, ch = b.bh / b.win[0].rows;
      for (const wn of b.win) {
        if (Math.random() < 0.0004) wn.on = !wn.on;
        c.fillStyle = wn.on ? '#F2C46D' : '#35526B';
        c.fillRect(b.x + wn.i * cw + cw * 0.25, S.gy - b.bh + wn.j * ch + ch * 0.45, cw * 0.5, ch * 0.42);
      }
    }
    c.fillStyle = '#2C445A'; c.fillRect(0, S.gy, w, h - S.gy);
    // отражения окон на мокром асфальте
    c.fillStyle = 'rgba(242,196,109,.28)';
    for (const b of S.near) {
      const cw = b.bw / b.win[0].cols;
      for (const wn of b.win) if (wn.on && wn.j > wn.rows - 4) {
        const x = b.x + wn.i * cw + cw * 0.3 + Math.sin(t * 3 + wn.i) * 1.5;
        c.fillRect(x, S.gy + h * 0.01, cw * 0.4, h * (0.04 + 0.02 * Math.sin(t * 2 + wn.j)));
      }
    }
    // круги на лужах
    if (Math.random() < amt * dt * 18) S.ripples.push({ x: Math.random(), y: Math.random(), a: 1 });
    c.lineWidth = 1;
    S.ripples = S.ripples.filter((p) => (p.a -= dt * 1.3) > 0);
    for (const p of S.ripples) {
      const rr = (1 - p.a) * w * 0.05;
      c.strokeStyle = `rgba(220,232,242,${p.a * 0.55})`;
      c.beginPath(); c.ellipse(p.x * w, S.gy + h * 0.03 + p.y * (h - S.gy - h * 0.05), rr, rr * 0.28, 0, 0, TAU); c.stroke();
    }
    // струи дождя
    const want = (40 + 260 * amt) | 0;
    while (S.drops.length < want) S.drops.push({ x: Math.random() * 1.2 - 0.1, y: Math.random(), l: 0.03 + Math.random() * 0.05, v: 1.1 + Math.random() * 0.8 });
    S.drops.length = Math.min(S.drops.length, want);
    c.strokeStyle = 'rgba(238,245,250,.62)'; c.lineWidth = Math.max(1, w * 0.0025);
    c.beginPath();
    for (const d of S.drops) {
      d.y += d.v * dt; d.x -= d.v * dt * 0.12;
      if (d.y > 1) { d.y = -d.l; d.x = Math.random() * 1.2 - 0.1; }
      const x = d.x * w, y = d.y * h;
      c.moveTo(x, y); c.lineTo(x - d.l * h * 0.12, y + d.l * h);
    }
    c.stroke();
    if (S.flash > 0.01) { c.fillStyle = `rgba(255,253,240,${S.flash * 0.6})`; c.fillRect(0, 0, w, h); S.flash = decay(S.flash, 0.86, dt); }
  };
  return S;
}

// ——— Камин ———
function fire() {
  const S = base();
  S.embers = []; S.boost = 0;
  S.on = (name) => { if (name === 'spark') { S.boost = 1; for (let i = 0; i < 9; i++) S.embers.push(ember(true)); } };
  const ember = (big) => ({ x: 0.38 + Math.random() * 0.24, y: 0.82, vx: (Math.random() - 0.5) * 0.08, vy: -(0.12 + Math.random() * (big ? 0.35 : 0.18)), life: 1, r: big ? 2.2 : 1.4 });
  S.draw = (c, w, h, t, dt, mix) => {
    const amt = mix.fire ?? 0.7, flick = 0.85 + 0.15 * wob(t * 7);
    c.fillStyle = '#EBC3A0'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(140,70,40,.13)'; c.lineWidth = 1;
    const bh = h * 0.05;
    for (let y = 0, row = 0; y < h * 0.34; y += bh, row++) {
      c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
      for (let x = (row % 2) * bh; x < w; x += bh * 2) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + bh); c.stroke(); }
    }
    // свет на стене
    const cx = w / 2, fy = h * 0.84;
    const g = c.createRadialGradient(cx, fy, 0, cx, fy, h * 0.75);
    g.addColorStop(0, `rgba(255,176,90,${(0.32 + S.boost * 0.15) * amt * flick})`); g.addColorStop(1, 'rgba(255,176,90,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // каминный портал
    const px = w * 0.1, pw = w * 0.8, py = h * 0.36;
    c.fillStyle = '#7A3420'; c.fillRect(px - w * 0.04, py - h * 0.035, pw + w * 0.08, h * 0.04);
    c.fillStyle = '#9A4426'; c.fillRect(px, py, pw, h * 0.6);
    const ox = w * 0.24, ow = w * 0.52, oy = h * 0.5;
    c.fillStyle = '#2A1C16';
    c.beginPath(); c.moveTo(ox, h * 0.96); c.lineTo(ox, oy + ow / 2); c.arc(ox + ow / 2, oy + ow / 2, ow / 2, Math.PI, 0); c.lineTo(ox + ow, h * 0.96); c.fill();
    c.fillStyle = '#5C2A1A'; c.fillRect(0, h * 0.96, w, h * 0.04);
    // поленья
    c.save(); c.translate(cx, h * 0.9);
    for (const a of [-0.13, 0.11]) {
      c.save(); c.rotate(a);
      c.fillStyle = '#4A2A1C'; c.beginPath(); c.roundRect(-ow * 0.38, -h * 0.022, ow * 0.76, h * 0.044, h * 0.022); c.fill();
      c.fillStyle = '#C98B5A'; c.beginPath(); c.ellipse(ow * 0.36, 0, h * 0.012, h * 0.02, 0, 0, TAU); c.fill();
      c.restore();
    }
    c.restore();
    // языки пламени: три слоя
    const baseY = h * 0.88, fw = ow * 0.78, x0 = cx - fw / 2;
    [['#D9472B', 1, 0], ['#F2A33A', 0.7, 3], ['#FCE3A6', 0.4, 7]].forEach(([col, sc, ph]) => {
      const H = h * 0.3 * sc * (0.45 + 0.55 * amt) * (1 + S.boost * 0.15);
      const n = 6, tw = (fw * (0.55 + sc * 0.45)) / n, xs = cx - (tw * n) / 2;
      c.fillStyle = col; c.beginPath(); c.moveTo(xs, baseY);
      for (let i = 0; i < n; i++) {
        const xm = xs + tw * (i + 0.5), hh = H * (0.45 + 0.55 * wob(t * (3.1 + i * 0.37) + i * 1.9 + ph));
        const sway = Math.sin(t * 2.3 + i + ph) * tw * 0.25;
        c.quadraticCurveTo(xm - tw * 0.55, baseY - hh * 0.45, xm + sway, baseY - hh);
        c.quadraticCurveTo(xm + tw * 0.55, baseY - hh * 0.45, xs + tw * (i + 1), baseY - H * 0.08);
      }
      c.lineTo(xs + tw * n, baseY); c.closePath(); c.fill();
    });
    // искры
    if (Math.random() < amt * dt * 8) S.embers.push(ember(false));
    S.embers = S.embers.filter((e) => (e.life -= dt * 0.55) > 0);
    for (const e of S.embers) {
      e.x += e.vx * dt + Math.sin(t * 3 + e.vy * 40) * 0.0008; e.y += e.vy * dt;
      c.fillStyle = `rgba(255,${(150 + 90 * e.life) | 0},80,${e.life})`;
      c.beginPath(); c.arc(e.x * w, e.y * h, e.r * (w / 300 + 0.5), 0, TAU); c.fill();
    }
    S.boost = decay(S.boost, 0.93, dt);
    void x0;
  };
  return S;
}

// ——— Утренний лес ———
function forest() {
  const S = base();
  S.birds = []; S.leaves = []; S.wind = 0.3;
  S.layout = (w, h) => {
    const r = rng(11);
    S.layers = [[0.6, '#A9B887', 0.07], [0.73, '#728D55', 0.1], [0.9, '#4F6B3A', 0.15]].map(([y, col, s]) => {
      const trees = []; for (let x = -w * 0.05; x < w * 1.05; x += w * s * (0.55 + r() * 0.6)) trees.push({ x, s: s * (0.7 + r() * 0.6), p: r() * 6 });
      return { y: h * y, col, trees };
    });
  };
  S.on = (name, d) => {
    if (name === 'bird') {
      const left = (d.p ?? 0) < 0;
      S.birds.push({ x: left ? -0.05 : 1.05, y: 0.12 + Math.random() * 0.28, vx: (left ? 1 : -1) * (0.12 + Math.random() * 0.1), ph: Math.random() * 6 });
    }
    if (name === 'gust') S.wind = 0.2 + d.s * 1.2;
  };
  const pine = (c, x, y, s, sway) => {
    for (let k = 0; k < 3; k++) {
      const ww = s * (1 - k * 0.22), yy = y - s * k * 0.55;
      c.beginPath(); c.moveTo(x - ww / 2, yy); c.lineTo(x + ww / 2, yy); c.lineTo(x + sway * (k + 1) * 0.5, yy - s * 0.95); c.closePath(); c.fill();
    }
    c.fillRect(x - s * 0.04, y - s * 0.02, s * 0.08, s * 0.16);
  };
  S.draw = (c, w, h, t, dt, mix) => {
    c.fillStyle = '#EDE6CC'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#F5D78E'; c.beginPath(); c.arc(w * 0.7, h * 0.2, Math.min(w, h) * 0.1, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 3; i++) c.fillRect(0, h * (0.28 + i * 0.07) + Math.sin(t * 0.2 + i) * 4, w, h * 0.012);
    const wind = (mix.wind ?? 0.3) * S.wind;
    S.layers.forEach((L, li) => {
      c.fillStyle = L.col;
      for (const tr of L.trees) {
        const s = tr.s * w * 1.1, sway = Math.sin(t * (0.9 + li * 0.2) + tr.p) * s * 0.06 * wind * (li + 1) * 0.6;
        pine(c, tr.x, L.y, s, sway);
      }
      if (li === 0) { c.fillStyle = 'rgba(237,230,204,.35)'; c.fillRect(0, 0, w, L.y + h * 0.02); }
    });
    c.fillStyle = '#3E5530'; c.fillRect(0, h * 0.9, w, h * 0.1);
    // ручей
    if ((mix.stream ?? 0) > 0) {
      c.fillStyle = '#9CCBC0';
      c.beginPath(); c.moveTo(0, h * 0.95);
      for (let x = 0; x <= w * 1.02; x += w / 20) c.lineTo(x, h * 0.935 + Math.sin(x / w * 7 + 1) * h * 0.012);
      for (let x = w * 1.02; x >= -w * 0.02; x -= w / 20) c.lineTo(x, h * 0.965 + Math.sin(x / w * 7 + 1.4) * h * 0.012);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        const x = ((i * 0.13 + t * 0.05) % 1) * w, y = h * 0.95 + Math.sin(x / w * 7 + 1.2) * h * 0.012;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.03, y); c.stroke();
      }
    }
    // листья
    const want = ((mix.leaves ?? 0) * 18) | 0;
    while (S.leaves.length < want) S.leaves.push({ x: Math.random(), y: -Math.random() * 0.4, r: Math.random() * 6, v: 0.04 + Math.random() * 0.05, col: Math.random() < 0.5 ? '#D9A33B' : '#C2662D' });
    S.leaves.length = Math.min(S.leaves.length, want);
    for (const L of S.leaves) {
      L.y += L.v * dt; L.x += Math.sin(t * 1.5 + L.r) * 0.0012 + wind * 0.0008; L.r += dt * 2;
      if (L.y > 0.92) { L.y = -0.05; L.x = Math.random(); }
      c.save(); c.translate(L.x * w, L.y * h); c.rotate(L.r); c.fillStyle = L.col;
      c.beginPath(); c.ellipse(0, 0, w * 0.009, w * 0.004, 0, 0, TAU); c.fill(); c.restore();
    }
    // птицы
    S.birds = S.birds.filter((b) => b.x > -0.1 && b.x < 1.1);
    c.strokeStyle = '#2F3B26'; c.lineWidth = Math.max(1.5, w * 0.004); c.lineCap = 'round';
    for (const b of S.birds) {
      b.x += b.vx * dt; b.y += Math.sin(t * 2 + b.ph) * 0.0006;
      const x = b.x * w, y = b.y * h, s = w * 0.022, f = Math.sin(t * 14 + b.ph) * s * 0.5;
      c.beginPath(); c.moveTo(x - s, y - f); c.quadraticCurveTo(x - s * 0.4, y - s * 0.3, x, y); c.quadraticCurveTo(x + s * 0.4, y - s * 0.3, x + s, y - f); c.stroke();
    }
    S.wind += (1 - S.wind) * dt * 0.3;
  };
  return S;
}

// ——— Прибой ———
function sea() {
  const S = base();
  S.wash = null;
  S.on = (name, d) => { if (name === 'wave') S.wash = { t: 0, lvl: d.lvl ?? 0.7 }; };
  S.draw = (c, w, h, t, dt, mix) => {
    const hz = h * 0.5, shore = h * 0.76;
    c.fillStyle = '#F4DEC1'; c.fillRect(0, 0, w, hz);
    c.fillStyle = '#F9ECDD';
    for (let i = 0; i < 4; i++) {
      const l = w * (0.3 + (i % 2) * 0.2), x = ((i * 0.31 * w + t * (3 + i)) % (w + l)) - l;
      c.beginPath(); c.roundRect(x, h * (0.1 + i * 0.07), l, h * 0.018, h * 0.009); c.fill();
    }
    c.fillStyle = '#E58463'; c.beginPath(); c.arc(w * 0.5, hz + h * 0.02, Math.min(w, h) * 0.14, Math.PI, 0); c.fill();
    const bands = ['#1F6F73', '#2D8784', '#4FA39B', '#7CC0B3'];
    bands.forEach((col, i) => {
      const y0 = hz + (shore - hz) * (i / bands.length), amp = h * (0.003 + i * 0.004);
      c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w * 1.02; x += w / 24) c.lineTo(x, y0 + Math.sin(x / w * (8 - i) + t * (0.6 + i * 0.25) + i) * amp);
      c.lineTo(w, h); c.fill();
    });
    // блики солнца
    c.fillStyle = 'rgba(246,186,150,.8)';
    for (let i = 0; i < 7; i++) {
      const y = hz + h * 0.015 + i * h * 0.022, ww = w * (0.16 - i * 0.015) * (0.6 + 0.4 * wob(t * 2 + i * 3));
      c.fillRect(w * 0.5 - ww / 2 + Math.sin(t + i) * 3, y, ww, h * 0.006);
    }
    // песок и накат волны
    let reach = 0;
    if (S.wash) {
      S.wash.t += dt;
      const k = S.wash.t;
      reach = k < 1.5 ? Math.sin((k / 1.5) * Math.PI / 2) : Math.max(0, 1 - (k - 1.5) / 2.6);
      reach *= S.wash.lvl * (0.6 + 0.4 * (mix.sea ?? 0.8));
      if (k > 4.2) S.wash = null;
    }
    c.fillStyle = '#EBD3A6'; c.fillRect(0, shore, w, h - shore);
    const edge = shore + reach * h * 0.15;
    c.fillStyle = '#D9BC8A';
    c.fillRect(0, shore, w, Math.max(0, edge - shore + h * 0.02));
    c.fillStyle = '#7CC0B3'; c.beginPath(); c.moveTo(0, shore - 2);
    for (let x = 0; x <= w * 1.02; x += w / 24) c.lineTo(x, edge - h * 0.01 + Math.sin(x / w * 9 + t) * h * 0.006);
    c.lineTo(w, shore - 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = Math.max(2, h * 0.006); c.lineJoin = 'round';
    c.beginPath();
    for (let x = 0; x <= w * 1.02; x += w / 24) { const y = edge - h * 0.01 + Math.sin(x / w * 9 + t) * h * 0.006; x ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    // ракушки
    c.fillStyle = '#F6E9D3';
    [[0.2, 0.9], [0.66, 0.86], [0.82, 0.95]].forEach(([x, y]) => { c.beginPath(); c.arc(x * w, y * h, w * 0.012, Math.PI, 0); c.fill(); });
  };
  return S;
}

// ——— Ночной поезд ———
function train() {
  const S = base();
  S.shake = 0; S.lights = []; S.streaks = [];
  S.on = (name) => { if (name === 'clack') S.shake = 1; };
  S.layout = (w) => {
    const r = rng(5);
    S.trees = Array.from({ length: 14 }, (_, i) => ({ x: i / 14 + r() * 0.05, s: 0.6 + r() * 0.7 }));
    S.stars = Array.from({ length: 30 }, () => [r(), r() * 0.45, r()]);
    void w;
  };
  S.draw = (c, w, h, t, dt, mix) => {
    const sy = Math.sin(t * 60) * S.shake * Math.max(1, h * 0.003);
    S.shake = decay(S.shake, 0.82, dt);
    c.fillStyle = '#C8931A'; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,.07)';
    for (let x = w * 0.08; x < w; x += w * 0.16) c.fillRect(x, 0, 1, h);
    const wx = w * 0.12, wy = h * 0.14 + sy, ww = w * 0.76, wh = h * 0.5;
    c.save();
    c.beginPath(); c.roundRect(wx, wy, ww, wh, Math.min(ww, wh) * 0.16); c.clip();
    c.fillStyle = '#1E2A44'; c.fillRect(wx, wy, ww, wh);
    c.fillStyle = '#F1E6C4';
    for (const [x, y, p] of S.stars) { c.globalAlpha = 0.4 + 0.6 * wob(t * 1.5 + p * 9); c.fillRect(wx + x * ww, wy + y * wh, 1.5, 1.5); }
    c.globalAlpha = 1;
    c.fillStyle = '#EFE3B8'; c.beginPath(); c.arc(wx + ww * 0.75, wy + wh * 0.22, wh * 0.07, 0, TAU); c.fill();
    // холмы — медленно
    c.fillStyle = '#2C3B5C'; c.beginPath(); c.moveTo(wx, wy + wh);
    for (let x = 0; x <= ww * 1.02; x += ww / 30) { const u = (x + t * 14) / ww; c.lineTo(wx + x, wy + wh * (0.62 - 0.08 * Math.sin(u * 5) - 0.05 * Math.sin(u * 11 + 1))); }
    c.lineTo(wx + ww, wy + wh); c.fill();
    // огни деревень
    if (Math.random() < dt * 0.9) S.lights.push({ x: 1.05, y: 0.66 + Math.random() * 0.08 });
    S.lights = S.lights.filter((l) => (l.x -= dt * 0.12) > -0.05);
    c.fillStyle = '#F4C56A';
    for (const l of S.lights) c.fillRect(wx + l.x * ww, wy + l.y * wh, 2.5, 2.5);
    // деревья — быстрее
    c.fillStyle = '#141B2C';
    for (const tr of S.trees) {
      const x = wx + (((tr.x - t * 0.18) % 1 + 1) % 1) * ww * 1.2 - ww * 0.1, s = wh * 0.22 * tr.s;
      c.beginPath(); c.moveTo(x - s * 0.35, wy + wh * 0.82); c.lineTo(x, wy + wh * 0.82 - s); c.lineTo(x + s * 0.35, wy + wh * 0.82); c.fill();
    }
    c.fillRect(wx, wy + wh * 0.8, ww, wh * 0.2);
    // столбы и провода — быстрее всех
    const gap = ww * 0.55, off = (t * ww * 0.9) % gap;
    c.strokeStyle = '#0D121D'; c.lineWidth = Math.max(1, w * 0.002);
    for (let x = wx + ww - off + gap; x > wx - gap; x -= gap) {
      c.fillStyle = '#0D121D'; c.fillRect(x, wy + wh * 0.18, Math.max(2, w * 0.008), wh * 0.82);
      c.beginPath(); c.moveTo(x, wy + wh * 0.22); c.quadraticCurveTo(x - gap / 2, wy + wh * 0.32, x - gap, wy + wh * 0.22); c.stroke();
    }
    // капли на стекле
    const want = ((mix.rain ?? 0) * 40) | 0;
    while (S.streaks.length < want) S.streaks.push({ x: Math.random(), y: Math.random(), v: 0.2 + Math.random() * 0.3 });
    S.streaks.length = Math.min(S.streaks.length, want);
    c.strokeStyle = 'rgba(210,222,255,.45)'; c.lineWidth = 1.2; c.beginPath();
    for (const d of S.streaks) {
      d.x -= d.v * dt; d.y += d.v * dt * 0.35;
      if (d.x < -0.05 || d.y > 1) { d.x = 1 + Math.random() * 0.1; d.y = Math.random() * 0.8; }
      c.moveTo(wx + d.x * ww, wy + d.y * wh); c.lineTo(wx + (d.x + 0.04) * ww, wy + (d.y - 0.014) * wh);
    }
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,.06)';
    c.beginPath(); c.moveTo(wx + ww * 0.1, wy); c.lineTo(wx + ww * 0.3, wy); c.lineTo(wx + ww * 0.05, wy + wh); c.lineTo(wx - ww * 0.15, wy + wh); c.fill();
    c.restore();
    c.strokeStyle = '#2F2A24'; c.lineWidth = Math.max(4, w * 0.018);
    c.beginPath(); c.roundRect(wx, wy, ww, wh, Math.min(ww, wh) * 0.16); c.stroke();
    // столик и чай
    c.fillStyle = '#6B4A2B'; c.fillRect(w * 0.06, h * 0.68 + sy, w * 0.88, h * 0.035);
    const cx = w * 0.7, cy = h * 0.68 + sy, cr = w * 0.05;
    c.fillStyle = '#F1E6D0'; c.beginPath(); c.roundRect(cx - cr, cy - cr * 1.5, cr * 2, cr * 1.5, [2, 2, cr * 0.5, cr * 0.5]); c.fill();
    c.strokeStyle = '#F1E6D0'; c.lineWidth = Math.max(2, w * 0.008);
    c.beginPath(); c.arc(cx + cr * 1.05, cy - cr * 0.85, cr * 0.38, -1.2, 1.2); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = Math.max(1, w * 0.004);
    for (let k = 0; k < 2; k++) {
      c.beginPath();
      for (let i = 0; i <= 12; i++) { const y = cy - cr * 1.7 - i * cr * 0.18, x = cx - cr * 0.3 + k * cr * 0.6 + Math.sin(t * 2 + i * 0.6 + k * 2) * cr * 0.18; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.stroke();
    }
    // спинка сиденья
    c.fillStyle = '#8E2F22'; c.beginPath(); c.roundRect(-w * 0.05, h * 0.79, w * 1.1, h * 0.3, w * 0.06); c.fill();
    c.fillStyle = 'rgba(0,0,0,.14)';
    for (let x = w * 0.12; x < w; x += w * 0.19) { c.beginPath(); c.arc(x, h * 0.88, w * 0.008, 0, TAU); c.fill(); }
  };
  return S;
}

// ——— Летняя ночь ———
function night() {
  const S = base();
  S.flies = []; S.flare = null;
  S.layout = (w, h) => {
    const r = rng(3);
    S.stars = Array.from({ length: 90 }, () => [r(), r() * 0.62, r(), r()]);
    S.grass = Array.from({ length: 140 }, () => [r(), 0.5 + r() * 0.8, r() * 6]);
    void w; void h;
  };
  S.on = (name) => { if (name === 'note') S.flare = { i: (Math.random() * 90) | 0, a: 1 }; };
  S.draw = (c, w, h, t, dt, mix) => {
    c.fillStyle = '#2E3160'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < S.stars.length; i++) {
      const [x, y, p, s] = S.stars[i];
      c.fillStyle = `rgba(243,231,196,${0.35 + 0.65 * wob(t * (0.6 + p) + p * 20)})`;
      const r = (s < 0.15 ? 1.6 : 1) * Math.max(1, w / 400);
      c.fillRect(x * w, y * h, r, r);
    }
    if (S.flare) {
      const [x, y] = S.stars[S.flare.i], a = S.flare.a, L = w * 0.03 * a;
      c.strokeStyle = `rgba(255,246,214,${a})`; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x * w - L, y * h); c.lineTo(x * w + L, y * h); c.moveTo(x * w, y * h - L); c.lineTo(x * w, y * h + L); c.stroke();
      if ((S.flare.a -= dt * 0.35) <= 0) S.flare = null;
    }
    const mr = Math.min(w, h) * 0.08;
    c.fillStyle = '#F0E2AE'; c.beginPath(); c.arc(w * 0.72, h * 0.2, mr, 0, TAU); c.fill();
    c.fillStyle = '#2E3160'; c.beginPath(); c.arc(w * 0.72 + mr * 0.45, h * 0.2 - mr * 0.2, mr * 0.92, 0, TAU); c.fill();
    c.fillStyle = '#25285A'; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w * 1.02; x += w / 30) c.lineTo(x, h * (0.7 - 0.06 * Math.sin(x / w * 4 + 0.5)));
    c.lineTo(w, h); c.fill();
    c.fillStyle = '#1B1D42'; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w * 1.02; x += w / 30) c.lineTo(x, h * (0.82 - 0.04 * Math.sin(x / w * 6 + 2)));
    c.lineTo(w, h); c.fill();
    const wind = 0.4 + (mix.wind ?? 0.15) * 2;
    c.fillStyle = '#15172F';
    for (const [x, s, p] of S.grass) {
      const gx = x * w, gh = h * 0.1 * s, sw = Math.sin(t * 1.3 + p + x * 3) * gh * 0.2 * wind;
      c.beginPath(); c.moveTo(gx - w * 0.004, h); c.quadraticCurveTo(gx, h - gh * 0.5, gx + sw, h - gh); c.quadraticCurveTo(gx + w * 0.002, h - gh * 0.5, gx + w * 0.004, h); c.fill();
    }
    const want = (4 + (mix.crickets ?? 0.5) * 16) | 0;
    while (S.flies.length < want) S.flies.push({ x: Math.random(), y: 0.6 + Math.random() * 0.35, p: Math.random() * 6, s: 0.5 + Math.random() });
    S.flies.length = Math.min(S.flies.length, want);
    for (const f of S.flies) {
      f.x += Math.sin(t * 0.4 * f.s + f.p) * 0.0009; f.y += Math.cos(t * 0.5 * f.s + f.p * 2) * 0.0006;
      const a = Math.max(0, Math.sin(t * 1.2 * f.s + f.p)), x = f.x * w, y = f.y * h, R = w * 0.025;
      const g = c.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(232,242,122,${0.9 * a})`); g.addColorStop(1, 'rgba(232,242,122,0)');
      c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2);
    }
  };
  return S;
}

const MAKERS = { rain, fire, forest, sea, train, night };

// Когда звук выключен, картинка всё равно живёт — события придумываются сами.
const GHOST = {
  rain: [['thunder', 22, { near: true }], ['drop', 0.3, {}]],
  fire: [['spark', 3.5, {}]],
  forest: [['bird', 5, {}], ['gust', 3, { s: 0.4 }]],
  sea: [['wave', 7.5, { lvl: 0.75 }]],
  train: [['clack', 1.12, {}]],
  night: [['note', 4, {}]],
};

// Сцена на холсте: сама следит за размером, рисует только когда видна.
export class Scene {
  constructor(canvas, roomId) {
    this.canvas = canvas; this.c = canvas.getContext('2d');
    this.mix = {}; this.visible = true;
    this.set(roomId);
    new IntersectionObserver(([e]) => (this.visible = e.isIntersecting)).observe(canvas);
    Scene.all.add(this);
    Scene.loop();
  }
  set(roomId) {
    this.room = roomId; this.s = MAKERS[roomId](); this.key = '';
    this.ghosts = (GHOST[roomId] || []).map(([n, every, d]) => ({ n, every, d, left: every * (0.2 + Math.random() * 0.8) }));
  }
  on(name, detail) { this.s.on?.(name, detail || {}); }
  frame(t, dt) {
    if (!this.visible) return;
    if (!this.live) for (const g of this.ghosts) {
      if ((g.left -= dt) <= 0) {
        g.left = g.every * (0.6 + Math.random() * 0.8);
        this.on(g.n, { ...g.d, p: Math.random() - 0.5 });
      }
    }
    const cv = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const key = W + 'x' + H;
    if (key !== this.key) { this.key = key; this.s.layout?.(W, H); }
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.s.draw(this.c, W, H, t, dt, this.mix);
  }
  static loop() {
    if (Scene.running) return;
    Scene.running = true;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000) * (reduce ? 0.25 : 1); last = now;
      Scene.time += dt;
      for (const s of Scene.all) s.frame(Scene.time, dt);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
Scene.all = new Set();
Scene.time = 0;
