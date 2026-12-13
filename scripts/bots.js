import * as THREE from 'three';
import { rand, clamp, turnTo } from './utils.js?v=7';
import { BOT_SCALE, BOT_SPAWNS } from './config.js?v=7';
import { S, player, rayMeshes } from './state.js?v=7';
import { collides, moveWithCollision } from './physics.js?v=7';
import { addTracer } from './effects.js?v=7';
import { playShot } from './audio.js?v=7';
import { updateScore, showMsg, flashCross } from './hud.js?v=7';
import { damagePlayer } from './player.js?v=7';

/* Враги: создание, ИИ, попадания */

export function createBot() {
  const bot = {
    group: new THREE.Group(), pos: { x: 0, z: 0 }, yaw: 0, hp: 100, alive: false,
    hitMeshes: [], legL: null, legR: null, walkT: 0, amp: 0, respawn: 0, deathT: 0,
    sees: false, losT: 0, shootT: 1, strafeT: 0, strafeDir: 1, target: { x: 0, z: 0 }, targetT: 0, stuck: 0,
  };
  const g = bot.group;
  g.rotation.order = 'YXZ';
  g.scale.setScalar(BOT_SCALE);
  const mUni = new THREE.MeshStandardMaterial({ color: 0x6a2f2a, roughness: 0.9 });
  const mVest = new THREE.MeshStandardMaterial({ color: 0x2a2c2b, roughness: 0.8 });
  const mSkin = new THREE.MeshStandardMaterial({ color: 0xd9a77e, roughness: 0.8 });
  const mHelm = new THREE.MeshStandardMaterial({ color: 0x1f2420, roughness: 0.6 });
  const mPants = new THREE.MeshStandardMaterial({ color: 0x3a3a33, roughness: 0.9 });
  const mGun = new THREE.MeshStandardMaterial({ color: 0x151515, metalness: 0.5, roughness: 0.5 });

  function part(parent, geo, mat, x, y, z, head) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.bot = bot;
    m.userData.head = !!head;
    bot.hitMeshes.push(m);
    parent.add(m);
    return m;
  }
  // торс, жилет
  part(g, new THREE.BoxGeometry(0.5, 0.65, 0.28), mUni, 0, 1.2, 0);
  part(g, new THREE.BoxGeometry(0.54, 0.4, 0.32), mVest, 0, 1.28, 0);
  // голова и каска
  part(g, new THREE.BoxGeometry(0.26, 0.26, 0.26), mSkin, 0, 1.72, 0, true);
  part(g, new THREE.BoxGeometry(0.31, 0.13, 0.31), mHelm, 0, 1.86, 0, true);
  // ноги
  bot.legL = new THREE.Group(); bot.legL.position.set(-0.13, 0.85, 0);
  bot.legR = new THREE.Group(); bot.legR.position.set(0.13, 0.85, 0);
  part(bot.legL, new THREE.BoxGeometry(0.22, 0.85, 0.24), mPants, 0, -0.425, 0);
  part(bot.legR, new THREE.BoxGeometry(0.22, 0.85, 0.24), mPants, 0, -0.425, 0);
  g.add(bot.legL, bot.legR);
  // руки вперёд
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.37, 1.45, 0);
    arm.rotation.x = -1.25;
    arm.rotation.z = -sx * 0.12;
    part(arm, new THREE.BoxGeometry(0.17, 0.62, 0.17), mUni, 0, -0.3, 0);
    g.add(arm);
  }
  // оружие
  const gm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.32), mGun);
  gm.position.set(0.1, 1.25, 0.5);
  gm.castShadow = true;
  g.add(gm);

  // невидимый запас для попадания по корпусу (легче целиться)
  const aim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.5, 0.55), new THREE.MeshBasicMaterial({ visible: false }));
  aim.position.set(0, 0.75, 0);
  aim.userData.bot = bot;
  aim.userData.head = false;
  bot.hitMeshes.push(aim);
  g.add(aim);

  g.visible = false;
  S.scene.add(g);
  return bot;
}

export function spawnBot(b, initial) {
  const list = BOT_SPAWNS.slice().sort(() => Math.random() - 0.5);
  let pick = list[0];
  for (const s of list) {
    if (initial || Math.hypot(s[0] - player.x, s[1] - player.z) > 25) { pick = s; break; }
  }
  b.pos.x = pick[0]; b.pos.z = pick[1];
  b.yaw = rand(0, Math.PI * 2);
  b.hp = 100; b.alive = true; b.deathT = 0; b.sees = false;
  b.shootT = rand(1, 2); b.losT = 0; b.stuck = 0;
  b.group.visible = true;
  b.group.rotation.x = 0;
  b.group.position.set(b.pos.x, 0, b.pos.z);
  pickTarget(b);
}

function pickTarget(b) {
  for (let i = 0; i < 8; i++) {
    let tx, tz;
    if (Math.random() < 0.55) {
      tx = clamp(player.x + rand(-14, 14), -42, 42);
      tz = clamp(player.z + rand(-14, 14), -42, 42);
    } else {
      const s = BOT_SPAWNS[(Math.random() * BOT_SPAWNS.length) | 0];
      tx = s[0]; tz = s[1];
    }
    if (!collides(tx, tz, 0.5)) { b.target.x = tx; b.target.z = tz; break; }
  }
  b.targetT = rand(5, 10);
}

const losRay = new THREE.Raycaster();
const _from = new THREE.Vector3(), _to = new THREE.Vector3();
function los(b) {
  _from.set(b.pos.x, 2.0, b.pos.z);
  _to.set(player.x, player.y + player.eye, player.z);
  const dir = _to.clone().sub(_from);
  const d = dir.length();
  dir.normalize();
  losRay.set(_from, dir);
  losRay.far = d;
  return losRay.intersectObjects(rayMeshes, false).length === 0;
}

function botShoot(b, dist) {
  const from = new THREE.Vector3(b.pos.x + Math.sin(b.yaw) * 0.8, 1.7, b.pos.z + Math.cos(b.yaw) * 0.8);
  const to = new THREE.Vector3(player.x, player.y + player.eye - 0.25, player.z);
  const chance = clamp(0.7 - dist * 0.014, 0.12, 0.6) * (player.crouch ? 0.8 : 1);
  const hit = Math.random() < chance;
  if (!hit) to.add(new THREE.Vector3(rand(-1.6, 1.6), rand(-1, 1), rand(-1.6, 1.6)));
  addTracer(from, to, 0xff6a3d);
  playShot(clamp(1 - dist / 70, 0.1, 0.8) * 0.8);
  if (hit) damagePlayer(rand(7, 13));
}

export function updateBot(b, dt) {
  if (!b.alive) {
    b.deathT += dt;
    b.group.rotation.x = -Math.min(1, b.deathT / 0.5) * Math.PI / 2;
    b.group.position.y = Math.min(1, b.deathT / 0.5) * 0.15;
    b.respawn -= dt;
    if (b.respawn <= 0) spawnBot(b, false);
    return;
  }

  const dx = player.x - b.pos.x, dz = player.z - b.pos.z;
  const dist = Math.hypot(dx, dz);

  b.losT -= dt;
  if (b.losT <= 0) {
    b.losT = 0.2 + Math.random() * 0.1;
    b.sees = player.alive && dist < 55 && los(b);
  }

  let mx = 0, mz = 0, speed = 0;
  if (b.sees) {
    b.yaw = turnTo(b.yaw, Math.atan2(dx, dz), 7 * dt);
    b.strafeT -= dt;
    if (b.strafeT <= 0) { b.strafeT = rand(1, 2.5); b.strafeDir = Math.random() < 0.5 ? -1 : 1; }
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    if (dist > 16) { mx = fx; mz = fz; speed = 3.2; }
    else if (dist < 7) { mx = -fx; mz = -fz; speed = 2.4; }
    else { mx = rx * b.strafeDir; mz = rz * b.strafeDir; speed = 2.2; }
    b.shootT -= dt;
    if (b.shootT <= 0) { b.shootT = rand(0.7, 1.5); botShoot(b, dist); }
  } else {
    const tx = b.target.x - b.pos.x, tz = b.target.z - b.pos.z;
    b.targetT -= dt;
    if (Math.hypot(tx, tz) < 2 || b.targetT <= 0) pickTarget(b);
    b.yaw = turnTo(b.yaw, Math.atan2(tx, tz), 5 * dt);
    mx = Math.sin(b.yaw); mz = Math.cos(b.yaw); speed = 3;
  }

  if (speed > 0) {
    const ox = b.pos.x, oz = b.pos.z;
    moveWithCollision(b.pos, mx * speed * dt, mz * speed * dt, 0.6);
    const moved = Math.hypot(b.pos.x - ox, b.pos.z - oz);
    if (moved < speed * dt * 0.3) b.stuck += dt; else b.stuck = 0;
    if (b.stuck > 0.6) { b.stuck = 0; pickTarget(b); b.strafeDir *= -1; }
    b.walkT += dt * speed * 2.4;
  }
  b.amp += ((speed > 0 ? 0.7 : 0) - b.amp) * Math.min(1, dt * 8);
  b.legL.rotation.x = Math.sin(b.walkT) * b.amp;
  b.legR.rotation.x = -Math.sin(b.walkT) * b.amp;

  b.group.position.set(b.pos.x, 0, b.pos.z);
  b.group.rotation.y = b.yaw;
}

export function hitBot(b, head) {
  if (!b.alive) return;
  b.hp -= head ? 100 : 34;
  if (b.hp <= 0) {
    b.alive = false; b.deathT = 0; b.respawn = rand(3, 5);
    S.kills++; updateScore();
    showMsg(head ? 'Хедшот! Враг убит' : 'Враг убит');
    flashCross(true);
  } else {
    flashCross(false);
    b.target.x = player.x; b.target.z = player.z; b.targetT = 6;
  }
}

export function killBot(b, msg) {
  if (!b.alive) return;
  b.hp = 0; b.alive = false; b.deathT = 0; b.respawn = rand(3, 5);
  S.kills++; updateScore();
  showMsg(msg);
  flashCross(true);
}
