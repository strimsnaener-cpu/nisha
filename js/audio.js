// Ниша — звуковой движок.
// Ни одного аудиофайла: каждый слой синтезируется Web Audio API в реальном времени,
// поэтому звук никогда не повторяется по кругу.

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const expo = (mean) => -Math.log(1 - Math.random()) * mean; // интервалы «как в природе»

export class Engine extends EventTarget {
  constructor() {
    super();
    this.ctx = null;
    this.voices = {};   // id -> { gain, voice, value }
    this.volume = 0.8;
    this.playing = false;
    this.count = 0;
  }

  init() {
    if (this.ctx) return;
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3;
    comp.attack.value = 0.01; comp.release.value = 0.4;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.master.connect(comp).connect(this.analyser).connect(ctx.destination);

    this.mix = ctx.createGain();      // шина слоёв
    this.mix.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(3.4, 2.6);
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.mix);

    this.buf = {
      white: this.noise('white'),
      pink: this.noise('pink'),
      brown: this.noise('brown'),
    };

    // планировщик событий: смотрит на 0.6 с вперёд
    this._tick = setInterval(() => this.schedule(), 90);
  }

  get now() { return this.ctx.currentTime; }

  noise(type, sec = 7) {
    const ctx = this.ctx, len = (ctx.sampleRate * sec) | 0;
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'white') d[i] = w * 0.5;
        else if (type === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      }
      // плавная склейка петли, чтобы не было щелчка
      const fade = 2000;
      for (let i = 0; i < fade; i++) {
        const k = i / fade;
        d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
      }
    }
    return b;
  }

  impulse(sec, decay) {
    const ctx = this.ctx, len = (ctx.sampleRate * sec) | 0;
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  // ——— кирпичики ———
  src(type, loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.buf[type]; s.loop = loop;
    return s;
  }
  filter(type, freq, q = 0.7) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    return f;
  }
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  pan(v) {
    if (!this.ctx.createStereoPanner) return this.gain(1);
    const p = this.ctx.createStereoPanner(); p.pan.value = v; return p;
  }
  chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }

  // постоянная «подложка» из шума
  bed(out, type, filters, level) {
    const s = this.src(type);
    const g = this.gain(level);
    this.chain(s, ...filters, g, out);
    s.start(0, rnd(0, 6));
    return { s, g, filters, stop: (t) => { try { s.stop(t); } catch (e) {} } };
  }

  // короткий шумовой всплеск: капля, треск, шорох
  burst(out, t, o) {
    const s = this.src(o.type || 'white', false);
    const f = this.filter(o.ftype || 'bandpass', o.freq, o.q || 1);
    const g = this.ctx.createGain();
    const a = o.attack || 0.002;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
    this.chain(s, f, g, this.pan(o.pan || 0), out);
    if (o.send) g.connect(this.reverb);
    s.start(t, rnd(0, 6));
    s.stop(t + a + o.dur + 0.05);
  }

  emit(name, t, detail = {}) {
    const ms = Math.max(0, (t - this.now) * 1000);
    setTimeout(() => this.dispatchEvent(new CustomEvent(name, { detail })), ms);
  }

  schedule() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const horizon = this.now + 0.6;
    for (const id in this.voices) {
      const v = this.voices[id].voice;
      if (!v.event || this.voices[id].value <= 0) continue;
      if (v.next < this.now) v.next = this.now + 0.05;
      let guard = 0;
      while (v.next < horizon && guard++ < 80) { v.next = v.event(v.next); this.count++; }
    }
  }

  // ——— управление ———
  async start() {
    this.init();
    await this.ctx.resume();
    this.playing = true;
    const g = this.master.gain;
    g.cancelScheduledValues(this.now);
    g.setValueAtTime(g.value, this.now);
    g.linearRampToValueAtTime(this.volume, this.now + 1.2);
    this.dispatchEvent(new Event('state'));
  }

  stop(fade = 0.8) {
    if (!this.ctx) return;
    this.playing = false;
    const g = this.master.gain;
    g.cancelScheduledValues(this.now);
    g.setValueAtTime(g.value, this.now);
    g.linearRampToValueAtTime(0, this.now + fade);
    clearTimeout(this._suspend);
    this._suspend = setTimeout(() => { if (!this.playing) this.ctx.suspend(); }, fade * 1000 + 200);
    this.dispatchEvent(new Event('state'));
  }

  setVolume(v) {
    this.volume = v;
    if (this.ctx && this.playing) this.master.gain.setTargetAtTime(v, this.now, 0.08);
  }

  // плавное затухание (таймер сна)
  fadeOut(sec) {
    if (!this.ctx) return;
    const g = this.master.gain;
    g.cancelScheduledValues(this.now);
    g.setValueAtTime(g.value, this.now);
    g.linearRampToValueAtTime(0, this.now + sec);
  }

  setLayer(id, value) {
    this.init();
    let L = this.voices[id];
    if (!L && value > 0) {
      const g = this.gain(0);
      g.connect(this.mix);
      L = this.voices[id] = { gain: g, voice: VOICES[id](this, g), value: 0 };
      L.voice.next = this.now + (L.voice.delay || 0.05);
    }
    if (!L) return;
    L.value = value;
    const target = value * value * (LEVEL[id] || 1);
    L.gain.gain.setTargetAtTime(target, this.now, 0.35);
    clearTimeout(L.kill);
    if (value <= 0) {
      L.kill = setTimeout(() => {
        if (L.value > 0) return;
        L.voice.stop?.(this.now);
        L.gain.disconnect();
        delete this.voices[id];
      }, 2500);
    }
  }

  setMix(mix) {
    for (const id in this.voices) if (!(id in mix)) this.setLayer(id, 0);
    for (const id in mix) this.setLayer(id, mix[id]);
  }

  // мягкий колокол таймера
  bell() {
    this.init();
    if (this.ctx.state !== 'running') this.ctx.resume();
    const t = this.now + 0.05;
    const out = this.gain(0.9);
    out.connect(this.master.gain.value < 0.05 ? this.ctx.destination : this.mix);
    out.connect(this.reverb);
    [[1, 0.5, 6], [2.76, 0.18, 3.5], [5.4, 0.08, 2], [8.9, 0.03, 1.2]].forEach(([r, a, d]) => {
      [0, 0.9].forEach((off, k) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.value = 528 * r * (k ? 0.75 : 1);
        g.gain.setValueAtTime(0.0001, t + off);
        g.gain.linearRampToValueAtTime(a * 0.4, t + off + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + off + d);
        o.connect(g).connect(out); o.start(t + off); o.stop(t + off + d + 0.1);
      });
    });
  }
}

// громкость слоя при ползунке на максимуме
const LEVEL = {
  rain: 0.9, thunder: 1, fire: 1, wind: 0.9, leaves: 0.8, birds: 0.7,
  sea: 1, train: 1, crickets: 0.6, pad: 0.8, stream: 0.8,
};

// ——— голоса ———
export const VOICES = {
  rain(E, out) {
    const a = E.bed(out, 'pink', [E.filter('highpass', 450), E.filter('lowpass', 6500)], 0.55);
    const b = E.bed(out, 'brown', [E.filter('lowpass', 900)], 0.22);
    return {
      event(t) {
        const heavy = Math.random() < 0.05;
        E.burst(out, t, heavy
          ? { freq: rnd(700, 1400), q: 2, dur: rnd(0.05, 0.1), gain: rnd(0.15, 0.3), pan: rnd(-0.8, 0.8), send: true }
          : { freq: rnd(1800, 7500), q: rnd(1, 4), dur: rnd(0.012, 0.05), gain: rnd(0.03, 0.18), pan: rnd(-0.9, 0.9) });
        if (Math.random() < 0.06) E.emit('drop', t);
        return t + expo(0.028);
      },
      stop(t) { a.stop(t); b.stop(t); },
    };
  },

  thunder(E, out) {
    return {
      delay: rnd(3, 8),
      event(t) {
        const s = rnd(0.5, 1), dur = rnd(6, 10);
        const near = Math.random() < 0.35;
        const src = E.src('brown', false);
        const lp = E.filter('lowpass', near ? 900 : 380);
        const g = E.ctx.createGain();
        lp.frequency.setValueAtTime(near ? 900 : 380, t);
        lp.frequency.exponentialRampToValueAtTime(110, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.9 * s, t + (near ? 0.04 : 0.6));
        let x = t + 0.8;
        for (let k = 0; k < 4; k++) {
          g.gain.setTargetAtTime(rnd(0.15, 0.35) * s, x, 0.35);
          x += rnd(0.5, 1.3);
          g.gain.linearRampToValueAtTime(rnd(0.35, 0.7) * s, x);
        }
        g.gain.setTargetAtTime(0.0001, x, dur / 5);
        E.chain(src, lp, g, E.pan(rnd(-0.5, 0.5)), out);
        g.connect(E.reverb);
        src.start(t, rnd(0, 5)); src.stop(t + dur + 4);
        if (near) E.burst(out, t, { type: 'white', ftype: 'lowpass', freq: 2500, dur: 0.5, gain: 0.35 * s, attack: 0.005 });
        E.emit('thunder', t, { s, near });
        return t + rnd(16, 42);
      },
    };
  },

  fire(E, out) {
    const a = E.bed(out, 'brown', [E.filter('lowpass', 420)], 0.55);
    const b = E.bed(out, 'pink', [E.filter('bandpass', 260, 0.6)], 0.12);
    return {
      event(t) {
        if (Math.random() < 0.1) a.g.gain.setTargetAtTime(rnd(0.35, 0.65), t, 0.6);
        const n = Math.random() < 0.25 ? (2 + Math.random() * 4) | 0 : 1;
        for (let i = 0; i < n; i++) {
          E.burst(out, t + i * rnd(0.008, 0.03), {
            ftype: 'highpass', freq: rnd(1200, 5200), q: 0.8,
            dur: rnd(0.003, 0.018), gain: rnd(0.08, 0.45), pan: rnd(-0.5, 0.5), attack: 0.0006,
          });
        }
        if (Math.random() < 0.035) {
          E.burst(out, t, { freq: rnd(350, 800), q: 3, dur: 0.06, gain: 0.5, attack: 0.001, send: true });
          E.emit('spark', t);
        }
        return t + expo(0.13);
      },
      stop(t) { a.stop(t); b.stop(t); },
    };
  },

  wind(E, out) {
    const bp = E.filter('bandpass', 500, 0.9);
    const a = E.bed(out, 'pink', [bp], 0.45);
    const b = E.bed(out, 'brown', [E.filter('lowpass', 260)], 0.25);
    return {
      event(t) {
        const s = rnd(0.12, 0.65);
        bp.frequency.setTargetAtTime(rnd(260, 1100), t, rnd(0.8, 2));
        a.g.gain.setTargetAtTime(s, t, rnd(0.8, 2));
        E.emit('gust', t, { s });
        return t + rnd(1.6, 3.4);
      },
      stop(t) { a.stop(t); b.stop(t); },
    };
  },

  leaves(E, out) {
    const a = E.bed(out, 'white', [E.filter('highpass', 2600), E.filter('lowpass', 9000)], 0.06);
    return {
      event(t) {
        a.g.gain.setTargetAtTime(rnd(0.015, 0.16), t, rnd(0.2, 0.7));
        return t + rnd(0.4, 1.4);
      },
      stop(t) { a.stop(t); },
    };
  },

  birds(E, out) {
    const note = (t, f0, f1, d, g, p) => {
      const o = E.ctx.createOscillator(), gg = E.ctx.createGain();
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + d);
      gg.gain.setValueAtTime(0.0001, t);
      gg.gain.linearRampToValueAtTime(g, t + 0.008);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + d);
      const pn = E.pan(p);
      E.chain(o, gg, pn, out); gg.connect(E.reverb);
      o.start(t); o.stop(t + d + 0.02);
    };
    return {
      delay: rnd(1, 3),
      event(t) {
        const p = rnd(-0.9, 0.9), g = rnd(0.05, 0.12), f = rnd(2600, 4600);
        const kind = pick(['fall', 'trill', 'whistle']);
        let x = t;
        if (kind === 'fall') {
          const n = 3 + (Math.random() * 4 | 0);
          for (let i = 0; i < n; i++) { note(x, f, f * 0.68, 0.09, g, p); x += rnd(0.1, 0.14); }
        } else if (kind === 'trill') {
          const n = 8 + (Math.random() * 8 | 0);
          for (let i = 0; i < n; i++) { note(x, i % 2 ? f * 1.15 : f, i % 2 ? f * 1.1 : f * 1.02, 0.035, g * 0.8, p); x += 0.045; }
        } else {
          note(x, f * 0.7, f * 0.72, 0.28, g, p); note(x + 0.32, f * 0.72, f, 0.22, g, p);
        }
        E.emit('bird', t, { p });
        return t + rnd(2.2, 8);
      },
    };
  },

  sea(E, out) {
    const bed = E.bed(out, 'brown', [E.filter('lowpass', 220)], 0.25);
    let side = 1;
    return {
      event(t) {
        const dur = rnd(6.5, 10.5), peak = t + dur * rnd(0.38, 0.5), lvl = rnd(0.5, 0.9);
        side = -side;
        const src = E.src('pink', false);
        const lp = E.filter('lowpass', 300, 0.4);
        const g = E.ctx.createGain();
        g.gain.setValueAtTime(0.03, t);
        g.gain.linearRampToValueAtTime(lvl, peak);
        g.gain.setTargetAtTime(0.0001, peak + 0.3, dur / 4.5);
        lp.frequency.setValueAtTime(320, t);
        lp.frequency.exponentialRampToValueAtTime(rnd(1500, 2600), peak);
        lp.frequency.exponentialRampToValueAtTime(380, t + dur);
        E.chain(src, lp, g, E.pan(side * rnd(0.15, 0.4)), out);
        src.start(t, rnd(0, 5)); src.stop(t + dur + 3);
        // шипение пены на гребне
        const foam = E.src('white', false), hp = E.filter('highpass', 3200), fg = E.ctx.createGain();
        fg.gain.setValueAtTime(0.0001, peak - 0.3);
        fg.gain.linearRampToValueAtTime(0.09 * lvl, peak + 0.2);
        fg.gain.setTargetAtTime(0.0001, peak + 0.6, 0.9);
        E.chain(foam, hp, fg, E.pan(-side * 0.3), out);
        foam.start(peak - 0.3, rnd(0, 5)); foam.stop(peak + 6);
        E.emit('wave', peak, { lvl });
        return t + dur * rnd(0.55, 0.75);
      },
      stop(t) { bed.stop(t); },
    };
  },

  train(E, out) {
    const a = E.bed(out, 'brown', [E.filter('lowpass', 170)], 0.6);
    const b = E.bed(out, 'pink', [E.filter('bandpass', 750, 0.5)], 0.07);
    const clack = (t, g) => {
      const o = E.ctx.createOscillator(), og = E.ctx.createGain();
      o.frequency.setValueAtTime(78, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      og.gain.setValueAtTime(0.0001, t);
      og.gain.linearRampToValueAtTime(0.5 * g, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(og).connect(out); o.start(t); o.stop(t + 0.2);
      E.burst(out, t, { freq: 1300, q: 3, dur: 0.05, gain: 0.16 * g, attack: 0.001 });
    };
    return {
      event(t) {
        const g = rnd(0.75, 1);
        clack(t, g); clack(t + 0.13, g * 0.85);
        E.emit('clack', t);
        if (Math.random() < 0.5) { clack(t + 0.55, g * 0.6); clack(t + 0.68, g * 0.5); }
        return t + rnd(1.05, 1.2);
      },
      stop(t) { a.stop(t); b.stop(t); },
    };
  },

  crickets(E, out) {
    const bugs = [4300, 4720, 3950].map((f, i) => {
      const o = E.ctx.createOscillator(), g = E.gain(0);
      o.frequency.value = f;
      E.chain(o, g, E.pan([-0.6, 0.55, 0.05][i]), out);
      o.start();
      return { o, g };
    });
    const air = E.bed(out, 'brown', [E.filter('lowpass', 300)], 0.06);
    return {
      event(t) {
        const b = pick(bugs), n = 3 + (Math.random() * 2 | 0), lv = rnd(0.04, 0.09);
        for (let k = 0; k < n; k++) {
          const x = t + k * 0.034;
          b.g.gain.setValueAtTime(0, x);
          b.g.gain.linearRampToValueAtTime(lv, x + 0.006);
          b.g.gain.linearRampToValueAtTime(0, x + 0.022);
        }
        return t + (Math.random() < 0.06 ? rnd(1.5, 3) : rnd(0.17, 0.34));
      },
      stop(t) { bugs.forEach((b) => b.o.stop(t)); air.stop(t); },
    };
  },

  pad(E, out) {
    // ре-дорийская пентатоника: спокойно, без «грусти»
    const notes = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72];
    const voice = (t, m, len, lv) => {
      const f = 440 * Math.pow(2, (m - 69) / 12);
      const lp = E.filter('lowpass', 1100, 0.3), g = E.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(lv, t + rnd(1.4, 2.8));
      g.gain.setTargetAtTime(0.0001, t + len * 0.45, len / 4);
      lp.connect(g); g.connect(out); g.connect(E.reverb);
      [[f, 'sine', 1], [f * 1.004, 'triangle', 0.35], [f * 2, 'sine', 0.08]].forEach(([fr, type, a]) => {
        const o = E.ctx.createOscillator(), og = E.gain(a);
        o.type = type; o.frequency.value = fr;
        o.connect(og).connect(lp); o.start(t); o.stop(t + len + 2);
      });
    };
    return {
      delay: 0.4,
      event(t) {
        const m = pick(notes), len = rnd(6, 10);
        voice(t, m, len, 0.1);
        if (Math.random() < 0.3) voice(t + rnd(0.3, 1.2), m + pick([7, 12, -5]), len, 0.06);
        E.emit('note', t, { m });
        return t + rnd(2.2, 5.2);
      },
    };
  },

  stream(E, out) {
    const bp = E.filter('bandpass', 1400, 1.2);
    const a = E.bed(out, 'white', [bp], 0.22);
    return {
      event(t) {
        bp.frequency.setTargetAtTime(rnd(900, 2400), t, 0.08);
        if (Math.random() < 0.5) {
          const o = E.ctx.createOscillator(), g = E.ctx.createGain(), f = rnd(500, 1300);
          o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * rnd(1.4, 2), t + 0.05);
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.03, t + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
          E.chain(o, g, E.pan(rnd(-0.6, 0.6)), out); o.start(t); o.stop(t + 0.08);
        }
        return t + expo(0.09);
      },
      stop(t) { a.stop(t); },
    };
  },
};
