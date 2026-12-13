import * as THREE from 'three';
import { $, clamp } from './utils.js?v=7';
import { MAG, PLAYER_SPAWNS, CAR_DAMAGE } from './config.js?v=7';
import { S, player, keys, joy, bots } from './state.js?v=7';
import { moveWithCollision } from './physics.js?v=7';
import { updateHud, updateScore } from './hud.js?v=7';
import { leaveCar, carPlayer, carCamera, updateFovBoost, updatePrompts } from './cars.js?v=7';

/* Игрок: спавн, урон, движение, камера */

export function resetPlayer(full) {
  if (player.car) leaveCar(true);
  // спавн дальше всего от живых ботов
  let best = PLAYER_SPAWNS[0], bestD = -1;
  for (const s of PLAYER_SPAWNS) {
    let md = 1e9;
    for (const b of bots) if (b.alive) md = Math.min(md, Math.hypot(s[0] - b.pos.x, s[1] - b.pos.z));
    if (full) md = Math.random();
    if (md > bestD) { bestD = md; best = s; }
  }
  player.x = best[0]; player.z = best[1]; player.y = 0; player.vy = 0;
  player.yaw = Math.atan2(-(0 - best[0]), -(0 - best[1]));
  player.pitch = 0; player.kick = 0;
  player.hp = 100; player.ammo = MAG; player.reloading = 0; player.fireCd = 0;
  player.alive = true; player.eye = 1.7; player.crouch = false;
  $('dead').classList.add('hidden');
  updateHud();
}

export function damagePlayer(dmg) {
  if (!player.alive) return;
  if (player.car) dmg *= CAR_DAMAGE;   // в машине урона меньше
  player.hp -= dmg;
  player.sinceHit = 0;
  const d = $('dmg');
  d.style.opacity = 0.8;
  setTimeout(() => { d.style.opacity = 0; }, 120);
  if (player.hp <= 0) {
    player.hp = 0;
    if (player.car) leaveCar(true);
    player.alive = false; player.deadT = 2.5;
    S.deaths++; updateScore();
    $('dead').classList.remove('hidden');
  }
  updateHud();
}

export function updatePlayer(dt) {
  player.fireCd = Math.max(0, player.fireCd - dt);

  if (!player.alive) {
    player.deadT -= dt;
    player.eye += (0.4 - player.eye) * Math.min(1, dt * 6);
    if (player.deadT <= 0) resetPlayer(false);
  } else if (player.car) {
    carPlayer(dt);
  } else {
    // лечение: если 3 секунды не получал урон — ХП восстанавливается
    player.sinceHit += dt;
    if (player.hp < 100 && player.sinceHit > 3) {
      player.hp = Math.min(100, player.hp + 10 * dt);
      updateHud();
    }

    player.crouch = !!(keys.ShiftLeft || keys.ShiftRight || S.touchCrouch);

    const fwd = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y, -1, 1);
    const str = clamp((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x, -1, 1);
    let mx = -Math.sin(player.yaw) * fwd + Math.cos(player.yaw) * str;
    let mz = -Math.cos(player.yaw) * fwd - Math.sin(player.yaw) * str;
    const len = Math.hypot(mx, mz);
    player.moving = len > 0;
    if (len > 0) {
      mx /= len; mz /= len;
      const speed = (player.crouch ? 2.3 : 5) * Math.min(1, len);
      moveWithCollision(player, mx * speed * dt, mz * speed * dt, 0.4);
      player.walkT += dt * speed * 1.6;
    }

    // прыжок
    if (keys.Space && player.y === 0 && !player.crouch) player.vy = 5.5;
    if (player.y > 0 || player.vy > 0) {
      player.vy -= 16 * dt;
      player.y += player.vy * dt;
      if (player.y <= 0) { player.y = 0; player.vy = 0; }
    }

    const targetEye = player.crouch ? 1.05 : 1.7;
    player.eye += (targetEye - player.eye) * Math.min(1, dt * 12);

    if (player.reloading > 0) {
      player.reloading -= dt;
      if (player.reloading <= 0) { player.reloading = 0; player.ammo = MAG; updateHud(); }
    }
  }

  player.kick *= Math.max(0, 1 - dt * 10);
  if (player.car && player.alive) {
    carCamera();
  } else {
    S.camera.position.set(player.x, player.y + player.eye, player.z);
    S.camera.rotation.y = player.yaw;
    S.camera.rotation.x = player.pitch + player.kick;
    S.camera.rotation.z = player.alive ? 0 : 0.6;
  }
  updateFovBoost(dt);
  updatePrompts();
  if (S.proxy) {
    S.proxy.visible = !player.car;
    S.proxy.position.set(player.x, player.y, player.z);
    S.proxy.rotation.y = player.yaw;
    S.proxy.scale.y = Math.max(0.25, player.eye / 1.7);
  }
}

export function buildPlayerProxy() {
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  S.proxy = new THREE.Group();
  const parts = [
    [0.42, 0.85, 0.26, 0.425], [0.5, 0.65, 0.28, 1.2], [0.26, 0.26, 0.26, 1.72],
  ];
  for (const [w, h, d, y] of parts) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = y;
    m.castShadow = true;
    S.proxy.add(m);
  }
  S.scene.add(S.proxy);
}
