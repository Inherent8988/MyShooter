import { clamp } from './utils.js?v=6';
import { RADIO_TRACKS } from './config.js?v=6';
import { settings } from './settings.js?v=6';
import { S, player } from './state.js?v=6';
import { muteEngine } from './audio.js?v=6';

export const radio = { audio: new Audio(), idx: 0, on: false, failed: false, retryAt: 0 };
radio.audio.preload = 'none';
radio.audio.src = RADIO_TRACKS[0];
radio.audio.addEventListener('error', () => { radio.failed = true; });
radio.audio.addEventListener('ended', () => {
  radio.idx = (radio.idx + 1) % RADIO_TRACKS.length;   // 1 → 2 → 3 → снова 1
  radio.audio.src = RADIO_TRACKS[radio.idx];
  reconcileRadio();
});

// Радио играет только пока ты в машине, не на паузе и включено кнопкой «Действие».
// pause() сохраняет позицию трека, поэтому после включения музыка идёт с того же места.
export function reconcileRadio() {
  const a = radio.audio;
  a.volume = clamp(settings.vol * 0.9, 0, 1);
  if (!S.playing || S.paused) muteEngine();
  const want = radio.on && !!player.car && S.playing && !S.paused;
  if (want) {
    if (a.paused && !radio.failed && performance.now() >= radio.retryAt) {
      const p = a.play();
      if (p && p.catch) p.catch(() => { radio.retryAt = performance.now() + 1500; });
    }
  } else if (!a.paused) {
    a.pause();
  }
}
