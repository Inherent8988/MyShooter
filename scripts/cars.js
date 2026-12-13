import * as THREE from 'three';
import { $, clamp } from './utils.js?v=6';
import { settings } from './settings.js?v=6';
import { S, player, keys, joy, cars, bots, carLook } from './state.js?v=6';
import { collides, carDist } from './physics.js?v=6';
import { radio, reconcileRadio } from './radio.js?v=6';
import { startEngine, updateEngine, stopEngine } from './audio.js?v=6';
import { showMsg, updateHud } from './hud.js?v=6';
import { killBot } from './bots.js?v=6';

/* Машины: езда, наезд на врагов, вход/выход, радио (E — сесть/выйти, F — «Действие») */

let fovBoost = 0, actAvail = false, lastUse = '', lastAct = false, lastSpeedTxt = '';

export function actionReady() { return !!player.car && actAvail; }

export function radioAction() {
  if (!player.car || !actAvail) return;
  radio.on = !radio.on;
  reconcileRadio();
  showMsg(radio.on ? 'Радио включено' : 'Радио выключено');
}

export function resetCars() {
  for (const c of cars) {
    c.x = c.home.x; c.z = c.home.z; c.yaw = c.home.yaw; c.speed = 0; c.steer = 0;
  }
}

function carBlocked(c, x, z, yaw) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  for (const k of [-1.35, 0, 1.35]) {
    const cx = x + fx * k, cz = z + fz * k;
    if (Math.abs(cx) > 43 || Math.abs(cz) > 43) return true;
    if (collides(cx, cz, 0.95, c)) return true;
  }
  return false;
}

function nearestCar() {
  let best = null, bd = 1.8;
  for (const c of cars) {
    const d = carDist(c, player.x, player.z);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

export function updateCars(dt) {
  for (const c of cars) {
    const driven = player.car === c && player.alive;
    let thr = 0, str = 0, brake = false;
    if (driven) {
      thr = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y, -1, 1);
      str = clamp((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x, -1, 1);
      brake = !!keys.Space;
    }
    const MAXF = 24, MAXR = 8;
    if (thr > 0) c.speed += (c.speed < 0 ? 22 : 11 * (1 - c.speed / (MAXF + 2))) * thr * dt;
    else if (thr < 0) c.speed -= (c.speed > 0 ? 22 : 8) * -thr * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (driven ? 3 : 6) * dt);
    if (brake) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 30 * dt);
    c.speed = clamp(c.speed, -MAXR, MAXF);
    c.braking = brake || (thr < 0 && c.speed > 0.5) || (thr > 0 && c.speed < -0.5);

    const maxSteer = 0.6 * (1 - Math.min(1, Math.abs(c.speed) / 30) * 0.6);
    c.steer += (str * maxSteer - c.steer) * Math.min(1, dt * 7);

    if (Math.abs(c.speed) > 0.05) {
      const nyaw = c.yaw - (c.speed / 2.8) * Math.tan(c.steer) * dt;
      if (!carBlocked(c, c.x, c.z, nyaw)) c.yaw = nyaw;
    }
    if (Math.abs(c.speed) > 0.01) {
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
      const nx = c.x + fx * c.speed * dt, nz = c.z + fz * c.speed * dt;
      if (!carBlocked(c, nx, nz, c.yaw)) { c.x = nx; c.z = nz; }
      else if (!carBlocked(c, nx, c.z, c.yaw)) { c.x = nx; c.speed *= 0.9; }
      else if (!carBlocked(c, c.x, nz, c.yaw)) { c.z = nz; c.speed *= 0.9; }
      else {
        if (driven && Math.abs(c.speed) > 6) player.kick += 0.04;
        c.speed = -c.speed * 0.25;
      }
    }

    // сбиваем врагов
    if (Math.abs(c.speed) > 3.5) {
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
      for (const b of bots) {
        if (!b.alive) continue;
        const dx = b.pos.x - c.x, dz = b.pos.z - c.z;
        const lf = -dx * sn - dz * cs, lr = dx * cs - dz * sn;
        if (Math.abs(lr) < 1.5 && Math.abs(lf) < 2.7) killBot(b, 'Сбил врага!');
      }
    }

    // визуал
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.yaw;
    for (const w of c.wheels) {
      w.spin.rotation.x -= (c.speed / 0.38) * dt;
      if (w.front) w.holder.rotation.y = -c.steer;
    }
    c.wheelMesh.rotation.z = -c.steer * 3;
    c.tailMat.emissiveIntensity = c.braking ? 2.4 : 0.5;
    const scrOn = radio.on && driven;
    if (scrOn !== c.screenOn) {
      c.screenOn = scrOn;
      c.screenMat.emissive.setHex(scrOn ? 0x33ff77 : 0x0a1420);
      c.screenMat.color.setHex(scrOn ? 0x55ff99 : 0x1a2a3a);
    }
    if (driven) {
      updateEngine(c.speed);
      const txt = Math.round(Math.abs(c.speed) * 3.6) + ' км/ч';
      if (txt !== lastSpeedTxt) { lastSpeedTxt = txt; $('speed').textContent = txt; }
    }
  }
}

export function enterCar(c) {
  player.car = c;
  carLook.yaw = 0; carLook.pitch = 0;
  player.crouch = false; S.touchCrouch = false;
  document.body.classList.add('incar');
  startEngine();
}

export function leaveCar(force) {
  const c = player.car;
  if (!c) return;
  if (!force && Math.abs(c.speed) > 8) { showMsg('Сначала остановись'); return; }
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  const rx = cs, rz = -sn, fx = -sn, fz = -cs;
  const spots = [[-2.1 * rx, -2.1 * rz], [2.1 * rx, 2.1 * rz], [-3.4 * fx, -3.4 * fz], [3.4 * fx, 3.4 * fz]];
  let spot = null;
  for (const s of spots) {
    const px = clamp(c.x + s[0], -43, 43), pz = clamp(c.z + s[1], -43, 43);
    if (!collides(px, pz, 0.45)) { spot = [px, pz]; break; }
  }
  if (!spot) {
    if (!force) { showMsg('Нет места, чтобы выйти'); return; }
    spot = [clamp(c.x + spots[0][0], -43, 43), clamp(c.z + spots[0][1], -43, 43)];
  }
  player.x = spot[0]; player.z = spot[1]; player.y = 0;
  player.yaw = c.yaw + carLook.yaw;
  player.pitch = carLook.pitch;
  player.car = null;
  radio.on = false;
  document.body.classList.remove('incar');
  stopEngine();
  reconcileRadio();
}

export function toggleCar() {
  if (!S.playing || S.paused || !player.alive) return;
  if (player.car) { leaveCar(false); return; }
  const c = nearestCar();
  if (c) enterCar(c);
}

export function carPlayer(dt) {
  const c = player.car;
  player.x = c.x; player.z = c.z; player.y = 0; player.moving = false;
  player.sinceHit += dt;
  if (player.hp < 100 && player.sinceHit > 3) {
    player.hp = Math.min(100, player.hp + 10 * dt);
    updateHud();
  }
  player.crouch = false;
  player.eye += (1.7 - player.eye) * Math.min(1, dt * 12);
}

const _eye = new THREE.Vector3(), _rv = new THREE.Vector3();
export function carCamera() {
  const c = player.car;
  c.group.position.set(c.x, 0, c.z);
  c.group.rotation.y = c.yaw;
  c.group.updateMatrixWorld(true);
  _eye.copy(c.eyeV);
  c.group.localToWorld(_eye);
  S.camera.position.copy(_eye);
  S.camera.rotation.y = c.yaw + carLook.yaw;
  S.camera.rotation.x = carLook.pitch + player.kick;
  S.camera.rotation.z = 0;
  S.camera.updateMatrixWorld(true);
}

// Нужно смотреть именно на радио: угол между взглядом и направлением на радио
const _fw = new THREE.Vector3();
function lookingAtRadio() {
  const c = player.car;
  if (!c) return false;
  c.radio.getWorldPosition(_rv);
  _rv.sub(S.camera.position).normalize();
  S.camera.getWorldDirection(_fw);
  return _fw.dot(_rv) > Math.cos(0.2);
}

export function updatePrompts() {
  let use = '', act = false;
  if (player.alive && S.playing && !S.paused) {
    if (player.car) { use = 'Выйти'; act = lookingAtRadio(); }
    else if (nearestCar()) use = 'Сесть';
  }
  actAvail = act;
  if (use !== lastUse) {
    lastUse = use;
    $('hintUse').textContent = use ? '[E] ' + use : '';
    $('hintUse').classList.toggle('hidden', !use);
    $('tUse').textContent = use;
    $('tUse').classList.toggle('hidden', !use);
  }
  if (act !== lastAct) {
    lastAct = act;
    $('hintAct').classList.toggle('hidden', !act);
    // кнопка «стрелять» превращается в «Действие», пока смотришь на радио
    document.body.classList.toggle('actready', act);
    $('tFire').textContent = act ? 'Действие' : 'Огонь';
  }
}

export function updateFovBoost(dt) {
  const boost = player.car ? Math.min(14, Math.abs(player.car.speed) * 0.55) : 0;
  fovBoost += (boost - fovBoost) * Math.min(1, dt * 4);
  const tf = settings.fov + fovBoost;
  if (Math.abs(S.camera.fov - tf) > 0.05) { S.camera.fov = tf; S.camera.updateProjectionMatrix(); }
}
