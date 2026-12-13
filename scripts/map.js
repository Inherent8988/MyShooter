import * as THREE from 'three';
import { S, colliders, rayMeshes } from './state.js?v=8';
import { texRepeat, signTexture } from './textures.js?v=8';
import { createCar } from './carModel.js?v=8';
import { loadBBModel } from './bbmodel.js?v=8';
import { CRATE_MODEL } from './config.js?v=8';

/* Карта «Блок-Пост»: все постройки, стены, машины, деревья */

export function addBox(x, z, w, h, d, color, o = {}) {
  const y = o.y || 0;
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: o.rough ?? 0.9,
    metalness: o.metal ?? 0,
    emissive: o.emissive || 0x000000,
    map: o.tex ? texRepeat(o.tex, Math.max(1, Math.round((w + d) / 6)), Math.max(1, Math.round(h / 3))) : null,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  m.castShadow = o.cast !== false;
  m.receiveShadow = true;
  S.scene.add(m);
  if (o.collide !== false) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  if (o.ray !== false) rayMeshes.push(m);
  return m;
}

const matBlack = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 1 });
function addWheel(x, y, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 14), matBlack);
  m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  S.scene.add(m);
}

function addTree(x, z) {
  addBox(x, z, 0.7, 3, 0.7, 0x5a4026, { tex: 'wood' });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x2f5a30, roughness: 1 });
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4 - i * 0.5, 3.2, 9), leaf);
    cone.position.set(x, 3.6 + i * 1.8, z);
    cone.castShadow = true;
    S.scene.add(cone);
  }
}

function addLightPole(x, z) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 6.5, 8), new THREE.MeshStandardMaterial({ color: 0x555a60, metalness: 0.5, roughness: 0.5 }));
  pole.position.set(x, 3.25, z);
  pole.castShadow = true;
  S.scene.add(pole);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 0.4), new THREE.MeshStandardMaterial({ color: 0xfff3c0, emissive: 0xffe9a0, emissiveIntensity: 1.2 }));
  lamp.position.set(x - Math.sign(x) * 0.5, 6.5, z);
  S.scene.add(lamp);
}

export function buildMap() {
  // Земля
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ map: texRepeat('ground', 40, 40), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  S.scene.add(ground);
  rayMeshes.push(ground);

  // Дорога
  const road = new THREE.Mesh(new THREE.PlaneGeometry(12, 90), new THREE.MeshStandardMaterial({ map: texRepeat('asphalt', 3, 22), roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.02;
  road.receiveShadow = true;
  S.scene.add(road);

  // Разметка
  for (let z = -42; z <= 42; z += 5) {
    if (Math.abs(z) < 5) continue;
    addBox(0, z, 0.2, 0.02, 2, 0xf0f0f0, { y: 0.03, collide: false, ray: false, cast: false });
  }
  for (const sx of [-5.6, 5.6]) addBox(sx, 0, 0.15, 0.02, 90, 0xf0f0f0, { y: 0.03, collide: false, ray: false, cast: false });

  // Периметр
  const W = '#b8b7b1';
  addBox(0, -45, 92, 4, 1, W, { tex: 'concrete' });
  addBox(0, 45, 92, 4, 1, W, { tex: 'concrete' });
  addBox(-45, 0, 1, 4, 92, W, { tex: 'concrete' });
  addBox(45, 0, 1, 4, 92, W, { tex: 'concrete' });
  for (let i = -40; i <= 40; i += 16) {
    addBox(i, -44.3, 1.4, 4.6, 1.8, '#9a9993', { tex: 'concrete', collide: false });
    addBox(i, 44.3, 1.4, 4.6, 1.8, '#9a9993', { tex: 'concrete', collide: false });
    addBox(-44.3, i, 1.8, 4.6, 1.4, '#9a9993', { tex: 'concrete', collide: false });
    addBox(44.3, i, 1.8, 4.6, 1.4, '#9a9993', { tex: 'concrete', collide: false });
  }
  // Ворота на концах дороги
  addBox(0, -44.3, 12, 3.4, 0.5, '#3c5a7a', { tex: 'metal', metal: 0.4 });
  addBox(0, 44.3, 12, 3.4, 0.5, '#3c5a7a', { tex: 'metal', metal: 0.4 });

  // ---- КПП ----
  // навес
  addBox(0, 0, 16, 0.6, 8, '#4d5a4a', { y: 5, collide: false, tex: 'metal' });
  for (const sx of [-6.5, 6.5]) for (const sz of [-3, 3]) addBox(sx, sz, 1.0, 5, 1.0, '#a4a39e', { tex: 'concrete' });
  // вывески
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: signTexture('БЛОК-ПОСТ', 'VORTEX · КПП №1') }));
  signFront.position.set(0, 6.2, 4.06);
  S.scene.add(signFront);
  const signBack = signFront.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.set(0, 6.2, -4.06);
  S.scene.add(signBack);
  addBox(0, 4.03, 9.4, 2.5, 0.1, 0x202020, { y: 5, collide: false, cast: false });
  addBox(0, -4.03, 9.4, 2.5, 0.1, 0x202020, { y: 5, collide: false, cast: false });

  // будки охраны
  for (const sx of [-9.5, 9.5]) {
    addBox(sx, 0, 3, 3, 4, '#8a8f7a', { tex: 'concrete' });
    addBox(sx, 0, 3.5, 0.3, 4.5, '#3a3f38', { y: 3 });
    addBox(sx - Math.sign(sx) * 1.53, 0, 0.06, 1, 2.4, 0x1a2a3a, { y: 1.1, collide: false, metal: 0.6, rough: 0.2, emissive: 0x0a1018 });
  }

  // шлагбаумы: правый опущен, левый поднят
  const armMat = (i) => new THREE.MeshStandardMaterial({ color: i % 2 ? 0xe8e8e8 : 0xd62b2b, roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.16), armMat(i));
    seg.position.set(5.5 - 0.46 - i * 0.92, 1.05, 0);
    seg.castShadow = true;
    S.scene.add(seg);
  }
  colliders.push({ minX: 0, maxX: 5.9, minZ: -0.15, maxZ: 0.15 });
  const armUp = new THREE.Group();
  armUp.position.set(-5.5, 1.05, 0);
  armUp.rotation.z = 1.25;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.16), armMat(i));
    seg.position.set(0.46 + i * 0.92, 0, 0);
    seg.castShadow = true;
    armUp.add(seg);
  }
  S.scene.add(armUp);

  // бетонные блоки (змейка) перед и после КПП
  for (const sgn of [-1, 1]) {
    addBox(-5 * 1, sgn * 12, 3.2, 0.9, 0.8, '#bdbcb6', { tex: 'concrete' });
    addBox(0, sgn * 14.5, 3.2, 0.9, 0.8, '#bdbcb6', { tex: 'concrete' });
    addBox(5, sgn * 12, 3.2, 0.9, 0.8, '#bdbcb6', { tex: 'concrete' });
  }

  // машины в очереди
  createCar(-3, -6, 0, '#a82424', false);
  createCar(3.5, 7, Math.PI, '#2456a8', false);
  createCar(2.5, -28, Math.PI, '#d4a82a', false);
  createCar(-2.5, 28, 0, '#e8e8e8', false);
  createCar(-15, 1, Math.PI / 2, '#3f6b3c', true);
  createCar(14, 1, -Math.PI / 2, '#d9701c', true);

  // грузовик
  addBox(20, -12, 2.6, 2.8, 4.5, '#4f5b3a', { y: 0.6, tex: 'metal' });
  addBox(20, -8.8, 2.6, 2.2, 2, '#3e4a2d', { y: 0.6, tex: 'metal' });
  for (const sx of [-1.3, 1.3]) for (const sz of [-13.2, -10.5, -8.6]) addWheel(20 + sx, 0.45, sz);

  // мешки с песком
  const SB = '#b59f72';
  addBox(-15, -8, 5, 0.6, 1.1, SB); addBox(-15, -8, 4.4, 0.5, 0.9, SB, { y: 0.6, collide: false });
  addBox(15, 8, 5, 0.6, 1.1, SB);   addBox(15, 8, 4.4, 0.5, 0.9, SB, { y: 0.6, collide: false });
  addBox(-13, 6, 1.1, 0.6, 4, SB);  addBox(-13, 6, 0.9, 0.5, 3.4, SB, { y: 0.6, collide: false });
  addBox(16, -6, 1.1, 0.6, 4, SB);  addBox(16, -6, 0.9, 0.5, 3.4, SB, { y: 0.6, collide: false });

  // контейнеры
  const C = { r: '#a63d2f', b: '#2f5d8f', g: '#3f7a45', y: '#c28a2c' };
  addBox(-24, -20, 6, 2.6, 2.5, C.r, { tex: 'metal', metal: 0.3 });
  addBox(-24, -20, 6, 2.6, 2.5, C.y, { y: 2.6, tex: 'metal', metal: 0.3, collide: false });
  addBox(-18, -26, 2.5, 2.6, 6, C.b, { tex: 'metal', metal: 0.3 });
  addBox(24, 22, 6, 2.6, 2.5, C.g, { tex: 'metal', metal: 0.3 });
  addBox(24, 18.5, 6, 2.6, 2.5, C.b, { tex: 'metal', metal: 0.3 });
  addBox(30, -8, 2.5, 2.6, 6, C.y, { tex: 'metal', metal: 0.3 });

  // склад
  addBox(-31, 24, 14, 5, 9, '#7d8286', { tex: 'metal', metal: 0.2 });
  addBox(-31, 24, 15, 0.5, 10, '#44494d', { y: 5 });
  addBox(-23.95, 24, 0.1, 3.4, 3.4, '#2a2d30', { collide: false, cast: false });

  // бетонные укрытия
  addBox(30, 12, 5, 1.4, 1, '#bdbcb6', { tex: 'concrete' });
  addBox(34, 16, 1, 1.4, 4, '#bdbcb6', { tex: 'concrete' });

  // ящики
  const CR = '#8a6a3f';
  addCrate(12, -26, 1.2, 1.2, 1.2, {});
  addCrate(13.3, -26, 1.2, 1.2, 1.2, {});
  addCrate(12.6, -26, 1.1, 1.2, 1.1, { y: 1.2, collide: false });
  addCrate(-8, 22, 1.2, 1.2, 1.2, {});
  addCrate(-9.3, 22.4, 1.2, 1.2, 1.2, {});
  addCrate(-8.6, 22.1, 1.1, 1.2, 1.1, { y: 1.2, collide: false });
  addCrate(36, 30, 1.4, 1.4, 1.4, {});
  addCrate(-36, -25, 1.4, 1.4, 1.4, {});

  // вышка
  const TX = 28, TZ = -28;
  for (const sx of [-2, 2]) for (const sz of [-2, 2]) addBox(TX + sx, TZ + sz, 0.4, 7, 0.4, '#5a4630', { tex: 'wood' });
  addBox(TX, TZ, 5.5, 0.3, 5.5, '#6a5238', { y: 7, collide: false, tex: 'wood' });
  addBox(TX, TZ - 2.7, 5.5, 1, 0.15, '#6a5238', { y: 7.3, collide: false });
  addBox(TX, TZ + 2.7, 5.5, 1, 0.15, '#6a5238', { y: 7.3, collide: false });
  addBox(TX - 2.7, TZ, 0.15, 1, 5.5, '#6a5238', { y: 7.3, collide: false });
  addBox(TX + 2.7, TZ, 0.15, 1, 5.5, '#6a5238', { y: 7.3, collide: false });
  for (const sx of [-2.5, 2.5]) for (const sz of [-2.5, 2.5]) addBox(TX + sx, TZ + sz, 0.2, 3, 0.2, '#5a4630', { y: 7.3, collide: false });
  addBox(TX, TZ, 6.4, 0.3, 6.4, '#3d4a3a', { y: 10.3, collide: false, tex: 'metal' });
  addBox(TX - 3.2, TZ, 0.15, 7, 0.9, '#5a4630', { collide: false, tex: 'wood' });

  // ---- СТЕНЫ И УКРЫТИЯ ----
  const WALL_H = 3.4;
  const wall = (x, z, w, d, color = '#b3b2ab') => {
    addBox(x, z, w, WALL_H, d, color, { tex: 'concrete' });
    addBox(x, z, w + 0.2, 0.25, d + 0.2, '#6f6e69', { y: WALL_H, collide: false, ray: false });
  };
  wall(24.5, -2, 5, 0.8);
  wall(32, -2, 4, 0.8);
  wall(23.5, 8, 3, 0.8);
  wall(31, 8, 6, 0.8);
  wall(22, 0, 0.8, 4);
  wall(22, 6.5, 0.8, 3);
  wall(34, 3, 0.8, 10);
  wall(28, 3, 0.8, 4);
  wall(-31.5, -13, 5, 0.8);
  wall(-23, -13, 6, 0.8);
  wall(-32, -2, 4, 0.8);
  wall(-23.5, -2, 7, 0.8);
  wall(-34, -7.5, 0.8, 11);
  wall(-20, -11, 0.8, 4);
  wall(-20, -4, 0.8, 4);
  wall(-27, -7.5, 0.8, 4);
  wall(16, 22, 8, 0.8);
  wall(20.4, 26, 0.8, 8);
  wall(-14, -18, 8, 0.8);
  wall(-18.4, -14.2, 0.8, 7.6);
  wall(14, -20, 8, 0.8);
  wall(10.4, -16, 0.8, 8);
  wall(-8, -36, 6, 0.8);
  wall(8, -36, 6, 0.8);
  wall(-8, 36, 6, 0.8);
  wall(8, 36, 6, 0.8);
  wall(-28, -32, 10, 0.8);
  wall(-23.4, -28, 0.8, 8);
  wall(36, -28, 0.8, 10);
  wall(38, 22, 8, 0.8);
  wall(34.4, 26, 0.8, 8);
  wall(-16, 16, 8, 0.8);
  // ящики внутри зданий
  addCrate(31, 5.5, 1.2, 1.2, 1.2, {});
  addCrate(-30.5, -4, 1.2, 1.2, 1.2, {});
  addCrate(-23, -10.5, 1.2, 1.2, 1.2, {});

  // фонари и деревья
  for (const z of [-30, -20, 20, 30]) { addLightPole(-7.8, z); addLightPole(7.8, z); }
  for (const [x, z] of [[-40, -30], [-41, 0], [-40, 38], [40, 38], [41, 5], [40, -36], [-12, 41], [12, -41], [24, 41], [-24, -41]]) addTree(x, z);
}


/* ---- коробки: невидимый блок даёт коллизию/пули, а вид берётся из models/Box/ ---- */
const crates = [];
function addCrate(x, z, w, h, d, o = {}) {
  const m = addBox(x, z, w, h, d, '#8a6a3f', { tex: 'wood', ...o });
  crates.push(m);
  return m;
}

export async function loadCrateModels() {
  if (!crates.length) return;
  try {
    const proto = await loadBBModel(CRATE_MODEL, { pixelArt: true, glow: 0.25 });
    const box = new THREE.Box3().setFromObject(proto);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    proto.position.set(-c.x, -box.min.y, -c.z);   // низ на земле, по центру
    const wrap = new THREE.Group();
    wrap.add(proto);
    for (const m of crates) {
      const p = m.geometry.parameters;
      const g = wrap.clone();
      g.scale.set(p.width / size.x, p.height / size.y, p.depth / size.z);
      g.position.set(m.position.x, m.position.y - p.height / 2, m.position.z);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      S.scene.add(g);
      m.visible = false; m.castShadow = false;   // старая деревянная коробка больше не рисуется
    }
  } catch (e) {
    console.warn('Модель коробки не загружена, остаются деревянные блоки:', e);
  }
}
