import { $, clamp } from './utils.js?v=8';
import { isTouch } from './config.js?v=8';
import { settings } from './settings.js?v=8';
import { S, player, keys, joy, carLook } from './state.js?v=8';
import { show } from './screens.js?v=8';
import { shoot, startReload } from './weapon.js?v=8';
import { toggleCar, radioAction, actionReady } from './cars.js?v=8';

/* Управление: мышь, клавиатура, сенсорный экран */

export function clearKeys() {
  for (const k in keys) keys[k] = false;
  S.touchFire = false; S.touchCrouch = false;
  joy.x = 0; joy.y = 0; joy.id = null;
  const c = $('tCrouch'); if (c) c.classList.remove('active');
  if (isTouch) idleJoy();
}

export function lockPointer() {
  if (isTouch) { enterTouchPlay(); return; }
  try {
    const p = $('game').requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}

document.addEventListener('mousemove', (e) => {
  if (!S.playing || S.paused || document.pointerLockElement !== $('game')) return;
  const k = 0.0022 * settings.sens;
  if (player.car) {
    carLook.yaw = clamp(carLook.yaw - e.movementX * k, -2.3, 2.3);
    carLook.pitch = clamp(carLook.pitch - e.movementY * k, -0.9, 0.8);
    return;
  }
  player.yaw -= e.movementX * k;
  player.pitch = clamp(player.pitch - e.movementY * k, -1.5, 1.5);
});

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (document.pointerLockElement !== $('game')) return;
  if (actionReady()) radioAction(); else shoot();
});

$('game').addEventListener('click', () => {
  if (!isTouch && S.playing && !S.paused && document.pointerLockElement !== $('game')) lockPointer();
});

window.addEventListener('keydown', (e) => {
  if (!S.playing) return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyR' && !S.paused && !player.car) startReload();
  if (e.code === 'KeyE' && !S.paused) toggleCar();
  if (e.code === 'KeyF' && !S.paused) radioAction();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', clearKeys);

export function enterTouchPlay() {
  if (!S.playing) return;
  S.paused = false;
  show(null);
  const el = document.documentElement;
  const lockLandscape = () => {
    try {
      const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape');
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  };
  let p = null;
  try { if (el.requestFullscreen && !document.fullscreenElement) p = el.requestFullscreen(); } catch (e) {}
  if (p && p.then) p.then(lockLandscape).catch(() => {}); else lockLandscape();
}

export function pauseTouch() {
  if (!S.playing || S.paused) return;
  S.paused = true;
  clearKeys();
  show('pause');
}

function placeJoy(cx, cy) {
  const b = $('joyBase');
  b.style.left = cx + 'px';
  b.style.top = cy + 'px';
}
export function idleJoy() {
  placeJoy(110, window.innerHeight - 110);
  $('joyBase').style.opacity = 0.35;
  $('joyKnob').style.transform = 'translate(-50%, -50%)';
}

if (isTouch) {
  const JOY_R = 55;
  const zone = $('joyZone'), look = $('lookZone'), knob = $('joyKnob');
  const opt = { passive: false };

  // --- джойстик ---
  zone.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (joy.id !== null) return;
    const t = e.changedTouches[0];
    joy.id = t.identifier; joy.ox = t.clientX; joy.oy = t.clientY;
    placeJoy(t.clientX, t.clientY);
    $('joyBase').style.opacity = 0.85;
  }, opt);
  zone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== joy.id) continue;
      let dx = t.clientX - joy.ox, dy = t.clientY - joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const nx = dx / JOY_R, ny = dy / JOY_R;
      if (Math.hypot(nx, ny) < 0.18) { joy.x = 0; joy.y = 0; } else { joy.x = nx; joy.y = ny; }
    }
  }, opt);
  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joy.id) { joy.id = null; joy.x = 0; joy.y = 0; idleJoy(); }
    }
  };
  zone.addEventListener('touchend', endJoy);
  zone.addEventListener('touchcancel', endJoy);

  // --- камера свайпом ---
  let lookId = null, lx = 0, ly = 0;
  look.addEventListener('touchstart', (e) => {
    e.preventDefault();
    if (lookId !== null) return;
    const t = e.changedTouches[0];
    lookId = t.identifier; lx = t.clientX; ly = t.clientY;
  }, opt);
  look.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!S.playing || S.paused) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== lookId) continue;
      const k = 0.0045 * settings.sens;
      if (player.car) {
        carLook.yaw = clamp(carLook.yaw - (t.clientX - lx) * k, -2.3, 2.3);
        carLook.pitch = clamp(carLook.pitch - (t.clientY - ly) * k, -0.9, 0.8);
      } else {
        player.yaw -= (t.clientX - lx) * k;
        player.pitch = clamp(player.pitch - (t.clientY - ly) * k, -1.5, 1.5);
      }
      lx = t.clientX; ly = t.clientY;
    }
  }, opt);
  const endLook = (e) => {
    for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null;
  };
  look.addEventListener('touchend', endLook);
  look.addEventListener('touchcancel', endLook);

  // --- кнопки ---
  function holdBtn(id, down, up) {
    const el = $(id);
    el.addEventListener('touchstart', (e) => { e.preventDefault(); el.classList.add('on'); down(); }, opt);
    const end = (e) => { e.preventDefault(); el.classList.remove('on'); if (up) up(); };
    el.addEventListener('touchend', end, opt);
    el.addEventListener('touchcancel', end, opt);
  }
  holdBtn('tFire', () => { if (actionReady()) { radioAction(); return; } S.touchFire = true; shoot(); }, () => { S.touchFire = false; });
  holdBtn('tJump', () => { keys.Space = true; }, () => { keys.Space = false; });
  holdBtn('tReload', () => { if (!player.car) startReload(); });
  holdBtn('tCrouch', () => { if (player.car) return; S.touchCrouch = !S.touchCrouch; $('tCrouch').classList.toggle('active', S.touchCrouch); });
  holdBtn('tPause', pauseTouch);
  holdBtn('tUse', () => toggleCar());
  holdBtn('tAct', () => radioAction());

  window.addEventListener('resize', idleJoy);
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
