import { $, clamp } from './utils.js?v=8';
import { MAG } from './config.js?v=8';
import { S, player } from './state.js?v=8';

export function updateScore() {
  $('kills').textContent = S.kills;
  $('deaths').textContent = S.deaths;
}

export function updateHud() {
  $('ammo').textContent = player.reloading > 0 ? 'Перезарядка…' : `${player.ammo} / ${MAG}`;
  $('hpfill').style.width = clamp(player.hp, 0, 100) + '%';
  $('hptext').textContent = Math.max(0, Math.round(player.hp));
}

let crossTimer = 0;
export function flashCross(kill) {
  const c = $('cross');
  c.classList.add(kill ? 'kill' : 'hit');
  clearTimeout(crossTimer);
  crossTimer = setTimeout(() => c.classList.remove('hit', 'kill'), kill ? 220 : 110);
}

let msgTimer = 0;
export function showMsg(t) {
  const m = $('msg');
  m.textContent = t; m.style.opacity = 1;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { m.style.opacity = 0; }, 1100);
}
