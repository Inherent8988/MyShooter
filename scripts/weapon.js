import * as THREE from 'three';
import { rand } from './utils.js?v=6';
import { MAG, WEAPON } from './config.js?v=6';
import { S, player, rayMeshes, bots } from './state.js?v=6';
import { clamp } from './utils.js?v=6';
import { playShot } from './audio.js?v=6';
import { addTracer, addSpark, addDecal } from './effects.js?v=6';
import { updateHud } from './hud.js?v=6';
import { hitBot } from './bots.js?v=6';
import { loadBBModel } from './bbmodel.js?v=6';

let gunKick = 0, flashT = 0;
let procGun = null;
let bulletProto = null;                          // пуля (из BULLET.bbmodel)
let magHolder = null, magProto = null;           // обойма в пистолете и образец для падающей
const bullets = [];                              // летящие пули
const dropped = [];                              // упавшие обоймы
let reloadStage = 0;                              // запасной пистолет из блоков (если модель не загрузилась)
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

// Подгружает модели из models/Pistol/ и ставит пистолет в руку вместо запасного
async function loadWeaponModel() {
  const url = (f) => WEAPON.dir + f;
  try {
    const model = await loadBBModel(url(WEAPON.model), { pixelArt: WEAPON.pixelArt, glow: WEAPON.glow });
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

    // обойма — внутри модели пистолета (в её единицах)
    loadBBModel(url(WEAPON.magazineModel), { pixelArt: WEAPON.pixelArt, glow: 0.6 }).then((mag) => {
      new THREE.Box3().setFromObject(mag).getCenter(_c);
      mag.position.set(-_c.x, 0, -_c.z);            // центрируем по горизонтали
      magProto = new THREE.Group();
      magProto.rotation.y = WEAPON.magazine.rotY * Math.PI / 180;
      magProto.add(mag);
      magHolder = new THREE.Group();
      magHolder.add(magProto.clone());
      model.add(magHolder);
      setMagOffset(0);
    }).catch((e) => console.warn('Обойма не загружена:', e));
  } catch (e) {
    console.warn('Модель оружия не загружена, используется запасная:', e);
  }
  loadBBModel(url(WEAPON.bulletModel), { pixelArt: WEAPON.pixelArt, glow: 0.6 }).then((b) => {
    // центрируем и поворачиваем так, чтобы длина пули шла по +Z (туда смотрит lookAt)
    new THREE.Box3().setFromObject(b).getCenter(_c);
    b.position.set(-_c.x, -_c.y, -_c.z);
    const pivot = new THREE.Group();
    pivot.rotation.y = -Math.PI / 2;
    pivot.scale.setScalar(WEAPON.bulletScale);
    pivot.add(b);
    bulletProto = new THREE.Group();
    bulletProto.add(pivot);
  }).catch((e) => console.warn('Пуля не загружена:', e));
}

const _c = new THREE.Vector3();

// t: 0 — обойма на месте, 1 — полностью выдвинута (вниз)
function setMagOffset(k) {
  const p = WEAPON.magazine.pos, o = WEAPON.magazine.out;
  magHolder.position.set(p[0] + o[0] * k, p[1] + o[1] * k, p[2] + o[2] * k);
}

/* Анимация перезарядки: старая обойма выскальзывает и падает, новая заходит снизу */
function animateReload(t) {
  if (!magHolder) return;
  const ease = (x) => x * x * (3 - 2 * x);
  const sub = (a, b) => clamp((t - a) / (b - a), 0, 1);
  if (t < 0.1) { magHolder.visible = true; setMagOffset(0); reloadStage = 0; }
  else if (t < 0.4) { magHolder.visible = true; setMagOffset(ease(sub(0.1, 0.4))); }   // выезжает вниз
  else if (t < 0.5) { magHolder.visible = true; setMagOffset(1); }                      // секунду «висит» в руке
  else if (t < 0.6) {
    if (reloadStage < 1) { dropMagazine(); reloadStage = 1; }                           // старая падает
    magHolder.visible = false;
  } else if (t < 0.9) { magHolder.visible = true; setMagOffset(1 - ease(sub(0.6, 0.9))); }   // новая заходит снизу
  else { magHolder.visible = true; setMagOffset(0); }
}

function endReloadAnim() {
  reloadStage = 0;
  if (magHolder) { magHolder.visible = true; setMagOffset(0); }
}

const _q = new THREE.Quaternion(), _s = new THREE.Vector3();
function dropMagazine() {
  S.scene.updateMatrixWorld(true);
  const o = magHolder.children[0].clone();
  const src = magHolder.children[0];
  src.updateWorldMatrix(true, false);
  src.matrixWorld.decompose(o.position, _q, _s);
  o.quaternion.copy(_q); o.scale.copy(_s);
  S.scene.add(o);
  dropped.push({ obj: o, v: new THREE.Vector3(rand(-0.4, 0.4), -0.6, rand(-0.2, 0.2)), spin: new THREE.Vector3(rand(-6, 6), rand(-3, 3), rand(-6, 6)), life: 2.2, rest: false });
}

function spawnBullet(from, to) {
  if (!bulletProto) return;
  const o = bulletProto.clone();
  o.position.copy(from);
  o.lookAt(to);
  S.scene.add(o);
  const dist = from.distanceTo(to);
  bullets.push({ obj: o, dir: to.clone().sub(from).normalize(), left: dist });
}

function updateProjectiles(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    const step = Math.min(b.left, WEAPON.bulletSpeed * dt);
    b.obj.position.addScaledVector(b.dir, step);
    b.left -= step;
    if (b.left <= 0) { S.scene.remove(b.obj); bullets.splice(i, 1); }
  }
  for (let i = dropped.length - 1; i >= 0; i--) {
    const d = dropped[i];
    d.life -= dt;
    if (!d.rest) {
      d.v.y -= 9.8 * dt;
      d.obj.position.addScaledVector(d.v, dt);
      d.obj.rotation.x += d.spin.x * dt; d.obj.rotation.y += d.spin.y * dt; d.obj.rotation.z += d.spin.z * dt;
      if (d.obj.position.y < 0.04) { d.obj.position.y = 0.04; d.rest = true; }
    }
    if (d.life <= 0) { S.scene.remove(d.obj); dropped.splice(i, 1); }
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
  spawnBullet(_muzzle, end);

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
  S.gun.position.set(hx + bob - reloadDip * 0.13, hy + bobY + reloadDip * 0.16, hz + gunKick * 0.07 + reloadDip * 0.08);
  S.gun.rotation.x = gunKick * 0.22 + reloadDip * 0.8;
  S.gun.rotation.z = -reloadDip * 0.45;   // слегка заваливаем пистолет, чтобы было видно обойму
  if (player.reloading > 0) animateReload(clamp((1.4 - player.reloading) / 1.4, 0, 1));
  else if (reloadStage || (magHolder && !magHolder.visible)) endReloadAnim();
  updateProjectiles(dt);
  S.gun.visible = player.alive && !player.car;
  if (flashT > 0) {
    flashT -= dt;
    if (flashT <= 0) { S.flashMesh.visible = false; S.flashLight.intensity = 0; }
  }
}
