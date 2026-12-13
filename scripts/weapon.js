import * as THREE from 'three';
import { rand } from './utils.js';
import { MAG, WEAPON } from './config.js';
import { S, player, rayMeshes, bots } from './state.js';
import { playShot } from './audio.js';
import { addTracer, addSpark, addDecal } from './effects.js';
import { updateHud } from './hud.js';
import { hitBot } from './bots.js';
import { loadBBModel } from './bbmodel.js';

let gunKick = 0, flashT = 0;
let procGun = null;                              // запасной пистолет из блоков (если модель не загрузилась)
const muzzleLocal = new THREE.Vector3(0, 0.04, -0.34);   // дуло в координатах «руки»

export function buildGun() {
  const gun = new THREE.Group();
  S.gun = gun;

  // запасной пистолет — виден, пока не загрузится модель из models/
  procGun = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x25272b, metalness: 0.6, roughness: 0.4 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x4a4e55, metalness: 0.5, roughness: 0.5 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.32), dark);
  slide.position.set(0, 0.04, -0.1);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.26), grey);
  frame.position.set(0, -0.015, -0.08);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.16, 0.08), dark);
  grip.position.set(0, -0.1, 0.04);
  grip.rotation.x = 0.2;
  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.02, 0.02), grey);
  sight.position.set(0, 0.092, -0.24);
  procGun.add(slide, frame, grip, sight);
  gun.add(procGun);

  S.flashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.22),
    new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, side: THREE.DoubleSide })
  );
  S.flashMesh.renderOrder = 10;
  S.flashMesh.visible = false;
  gun.add(S.flashMesh);

  S.flashLight = new THREE.PointLight(0xffc766, 0, 8);
  gun.add(S.flashLight);
  placeMuzzle(0.04, -0.34);

  gun.position.set(...WEAPON.hand);
  S.camera.add(gun);

  loadWeaponModel();
}

function placeMuzzle(y, z) {
  muzzleLocal.set(0, y, z);
  S.flashMesh.position.set(0, y, z + 0.04);
  S.flashLight.position.set(0, y + 0.01, z - 0.06);
}

// Подгружает models/Pistol.bbmodel и ставит его в руку вместо запасного пистолета
async function loadWeaponModel() {
  try {
    const model = await loadBBModel(WEAPON.model, { pixelArt: WEAPON.pixelArt, glow: WEAPON.glow });
    model.scale.setScalar(WEAPON.scale);
    model.position.set(...WEAPON.offset);
    model.rotation.set(...WEAPON.rotation.map((d) => d * Math.PI / 180));
    S.gun.add(model);
    procGun.visible = false;
    model.updateMatrix();
    const m = new THREE.Vector3(...WEAPON.muzzle).applyMatrix4(model.matrix);
    placeMuzzle(m.y, m.z);
    muzzleLocal.x = m.x;
    S.weaponModel = model;
  } catch (e) {
    console.warn('Модель оружия не загружена, используется запасная:', e);
  }
}

export function startReload() {
  if (player.reloading > 0 || player.ammo >= MAG || !player.alive) return;
  player.reloading = 1.4;
  updateHud();
}

const raycaster = new THREE.Raycaster();
raycaster.far = 200;
const _muzzle = new THREE.Vector3();

export function shoot() {
  if (!S.playing || S.paused || !player.alive || player.car) return;
  if (player.reloading > 0 || player.fireCd > 0) return;
  if (player.ammo <= 0) { startReload(); return; }

  player.ammo--;
  player.fireCd = 0.2;
  playShot(1);
  gunKick = 1; player.kick += 0.025;
  S.flashMesh.visible = true; S.flashMesh.rotation.z = rand(0, 6.28);
  S.flashLight.intensity = 4; flashT = 0.05;

  S.camera.updateMatrixWorld(true);
  raycaster.setFromCamera({ x: 0, y: 0 }, S.camera);
  const targets = rayMeshes.slice();
  for (const b of bots) if (b.alive) targets.push(...b.hitMeshes);
  const hit = raycaster.intersectObjects(targets, false)[0];

  _muzzle.copy(muzzleLocal);
  S.gun.localToWorld(_muzzle);
  const end = hit ? hit.point.clone() : raycaster.ray.at(120, new THREE.Vector3());
  addTracer(_muzzle.clone(), end, 0xffe08a);

  if (hit) {
    const bot = hit.object.userData.bot;
    addSpark(hit.point);
    if (bot) {
      hitBot(bot, hit.object.userData.head);
    } else if (hit.face) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      addDecal(hit.point, n);
    }
  }

  updateHud();
  if (player.ammo === 0) startReload();
}

export function updateGun(dt) {
  const [hx, hy, hz] = WEAPON.hand;
  gunKick = Math.max(0, gunKick - dt * 9);
  const bob = player.moving && player.alive ? Math.sin(player.walkT * 1.2) * 0.012 : 0;
  const bobY = player.moving && player.alive ? Math.abs(Math.cos(player.walkT * 1.2)) * 0.01 : 0;
  const reloadDip = player.reloading > 0 ? Math.sin(Math.min(1, (1.4 - player.reloading) / 1.4) * Math.PI) : 0;
  S.gun.position.set(hx + bob, hy + bobY - reloadDip * 0.18, hz + gunKick * 0.07);
  S.gun.rotation.x = gunKick * 0.22 + reloadDip * 0.6;
  S.gun.visible = player.alive && !player.car;
  if (flashT > 0) {
    flashT -= dt;
    if (flashT <= 0) { S.flashMesh.visible = false; S.flashLight.intensity = 0; }
  }
}
