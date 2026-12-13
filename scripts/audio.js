import { clamp } from './utils.js?v=6';
import { SHOT_SOUND } from './config.js?v=6';
import { settings } from './settings.js?v=6';

/* Выстрелы идут через Web Audio (отдельно от радио), поэтому не прерывают музыку */
let actx = null, shotBuf = null;

export function initAudioCtx() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    fetch(SHOT_SOUND)
      .then((r) => r.arrayBuffer())
      .then((b) => actx.decodeAudioData(b))
      .then((buf) => { shotBuf = buf; })
      .catch(() => {});
  } catch (e) { actx = null; }
}

const shotAudio = new Audio(SHOT_SOUND);
shotAudio.preload = 'auto';

export function playShot(v = 1) {
  try {
    if (actx && shotBuf) {
      if (actx.state === 'suspended') actx.resume();
      const src = actx.createBufferSource();
      src.buffer = shotBuf;
      const g = actx.createGain();
      g.gain.value = clamp(v * settings.vol, 0, 1);
      src.connect(g); g.connect(actx.destination);
      src.start();
      return;
    }
    const a = shotAudio.cloneNode();
    a.volume = clamp(v * settings.vol, 0, 1);
    a.play().catch(() => {});
  } catch (e) {}
}

/* ---- звук двигателя (синтез, без файлов) ---- */
let engine = null;
export function startEngine() {
  if (!actx || engine) return;
  try {
    if (actx.state === 'suspended') actx.resume();
    const o1 = actx.createOscillator(), o2 = actx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'square';
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    const g = actx.createGain(); g.gain.value = 0;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(actx.destination);
    o1.start(); o2.start();
    engine = { o1, o2, g, lp };
  } catch (e) { engine = null; }
}
export function updateEngine(speed) {
  if (!engine) return;
  const sp = Math.abs(speed);
  const f = 38 + sp * 4.2;
  engine.o1.frequency.value = f;
  engine.o2.frequency.value = f * 0.5;
  engine.lp.frequency.value = 260 + sp * 22;
  engine.g.gain.value = (0.05 + Math.min(0.09, sp * 0.004)) * settings.vol;
}
export function muteEngine() { if (engine) engine.g.gain.value = 0; }
export function stopEngine() {
  if (!engine) return;
  try { engine.g.gain.value = 0; engine.o1.stop(); engine.o2.stop(); } catch (e) {}
  engine = null;
}
