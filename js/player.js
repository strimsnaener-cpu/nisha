// Связывает звук и картинки: какая комната играет, какой у неё микс.
import { Engine } from './audio.js';
import { roomById } from './rooms.js';
import { Scene } from './scenes.js';

export const engine = new Engine();

const listeners = new Set();
export const player = {
  room: null,
  mix: {},
  get playing() { return engine.playing; },
  onChange(fn) { listeners.add(fn); },
  emit() { syncScenes(); listeners.forEach((fn) => fn(player)); },

  async play(roomId, mix) {
    const r = roomById(roomId);
    player.room = r.id;
    player.mix = { ...(mix || r.mix) };
    engine.init();
    engine.setMix(player.mix);
    await engine.start();
    player.emit();
  },
  async toggle(roomId, mix) {
    if (engine.playing && (!roomId || roomId === player.room)) { engine.stop(); player.emit(); return; }
    await player.play(roomId || player.room || 'rain', mix);
  },
  setLayer(id, v) {
    if (v > 0) player.mix[id] = v; else delete player.mix[id];
    if (engine.ctx) engine.setLayer(id, v);
    player.emit();
  },
  stop() { engine.stop(); player.emit(); },
};

export function mountScene(canvas, roomId) {
  const s = new Scene(canvas, roomId);
  s.mix = roomById(roomId).mix;
  syncScenes();
  return s;
}

function syncScenes() {
  for (const s of Scene.all) {
    s.live = engine.playing && s.room === player.room;
    s.mix = s.live ? player.mix : roomById(s.room).mix;
  }
}

['thunder', 'drop', 'spark', 'bird', 'gust', 'wave', 'clack', 'note'].forEach((name) => {
  engine.addEventListener(name, (e) => {
    if (!engine.playing) return;
    for (const s of Scene.all) if (s.room === player.room) s.on(name, e.detail);
  });
});
engine.addEventListener('state', () => player.emit());
