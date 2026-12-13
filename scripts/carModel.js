import * as THREE from 'three';
import { S, rayMeshes, cars } from './state.js?v=8';
import { loadBBModel } from './bbmodel.js?v=8';
import { CAR_WHEEL_MODEL, CAR_STEER_MODEL, CAR_WHEEL_RADIUS, CAR_STEER_SIZE } from './config.js?v=8';

/* Модель машины (перед = -Z, справа = +X), собирается из простых блоков */

export function createCar(x, z, yaw, color, tall) {
  const g = new THREE.Group();
  const H = tall ? 0.16 : 0;
  const mBody = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.55 });
  const mBodyD = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide });
  const mGlass = new THREE.MeshStandardMaterial({ color: 0x0c1824, roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.3, depthWrite: false });
  const mDark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.7, metalness: 0.2 });
  const mTrim = new THREE.MeshStandardMaterial({ color: 0x2a2d32, roughness: 0.5, metalness: 0.6 });
  const mDash = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.8 });
  const mBezel = new THREE.MeshStandardMaterial({ color: 0x9aa1ab, roughness: 0.35, metalness: 0.8 });
  const mChrome = new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: 0.2, metalness: 1 });
  const mHead = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c0, emissiveIntensity: 1.3 });
  const mTail = new THREE.MeshStandardMaterial({ color: 0x7a0000, emissive: 0xff1010, emissiveIntensity: 0.5 });
  const mSeat = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.9 });
  const mPlate = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.6 });

  const box = (w, h, d, mat, px, py, pz, o = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(px, py, pz);
    if (o.rx) m.rotation.x = o.rx;
    m.castShadow = o.cast !== false;
    m.receiveShadow = true;
    if (o.ray) rayMeshes.push(m);
    g.add(m);
    return m;
  };

  // кузов
  box(1.9, 0.56, 4.4, mBody, 0, 0.64, 0, { ray: true });
  box(1.7, 0.2, 4.1, mDark, 0, 0.3, 0);
  box(1.84, 0.12, 1.5, mBody, 0, 0.98, -1.45, { rx: 0.05, ray: true });
  box(1.84, 0.12, 0.95, mBody, 0, 0.98, 1.72, { ray: true });
  box(1.92, 0.2, 0.16, mDark, 0, 0.5, -2.2);
  box(1.92, 0.2, 0.16, mDark, 0, 0.5, 2.2);
  box(0.9, 0.14, 0.04, mTrim, 0, 0.74, -2.23);
  box(0.03, 0.05, 2.4, mTrim, -0.96, 0.4, 0.1);
  box(0.03, 0.05, 2.4, mTrim, 0.96, 0.4, 0.1);
  // кабина: стекло + крыша + стойки
  box(1.74, 0.5 + H, 2.3, mGlass, 0, 1.22 + H / 2, 0.15, { cast: false });
  box(1.8, 0.07, 2.1, mBodyD, 0, 1.5 + H, 0.15, { ray: true });
  for (const sx of [-1, 1]) {
    for (const pz of [-0.95, 0.15, 1.25]) box(0.07, 0.5 + H, 0.07, mBodyD, sx * 0.88, 1.22 + H / 2, pz);
    box(0.14, 0.1, 0.08, mBody, sx * 1.02, 1.05, -0.8);                 // зеркала
    box(0.4, 0.14, 0.05, mHead, sx * 0.62, 0.74, -2.22);                 // фары
  }
  const tails = [];
  for (const sx of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.05), mTail);
    t.position.set(sx * 0.62, 0.76, 2.22);
    g.add(t);
  }
  box(0.5, 0.12, 0.02, mPlate, 0, 0.6, 2.23);
  box(0.5, 0.12, 0.02, mPlate, 0, 0.52, -2.24);

  // колёса
  const wheels = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const holder = new THREE.Group();
      holder.position.set(sx * 0.98, 0.38, sz * 1.4);
      const spin = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.26, 20), mDark);
      tire.rotation.z = Math.PI / 2; tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.28, 8), mChrome);
      rim.rotation.z = Math.PI / 2;
      spin.add(tire, rim);
      holder.add(spin);
      g.add(holder);
      wheels.push({ holder, spin, front: sz < 0 });
    }
  }

  // салон
  box(1.7, 0.22, 0.5, mDash, 0, 1.0, -0.85, { cast: false });
  box(0.5, 0.1, 0.3, mDark, -0.42, 1.14, -0.72, { cast: false });
  box(0.22, 0.18, 0.7, mDark, 0.0, 0.88, -0.05, { cast: false });
  for (const sx of [-1, 1]) {
    box(0.5, 0.14, 0.55, mSeat, sx * 0.42, 0.62, 0.35, { cast: false });
    box(0.5, 0.62, 0.12, mSeat, sx * 0.42, 0.95, 0.68, { cast: false });
  }
  box(1.5, 0.14, 0.5, mSeat, 0, 0.62, 1.2, { cast: false });
  box(1.5, 0.6, 0.1, mSeat, 0, 0.95, 1.5, { cast: false });

  // руль
  const pivot = new THREE.Group();
  pivot.position.set(-0.42, 1.06, -0.56);
  pivot.rotation.x = -0.5;
  const wheelMesh = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 24), mDark);
  const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.022), mDark);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.022), mDark);
  spokeB.position.y = -0.065;
  wheelMesh.add(spokeA, spokeB);
  pivot.add(wheelMesh);
  g.add(pivot);

  // РАДИО — справа от руля, на панели
  const radioMesh = box(0.34, 0.12, 0.07, mBezel, 0.05, 1.0, -0.57, { cast: false });
  const mScreen = new THREE.MeshStandardMaterial({ color: 0x1a2a3a, emissive: 0x0a1420, emissiveIntensity: 1.5, roughness: 0.4 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.04), mScreen);
  screen.position.set(0.05, 1.025, -0.532);
  g.add(screen);
  for (const kx of [-0.06, 0.16]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 10), mChrome);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.985, -0.54);
    g.add(knob);
  }

  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  S.scene.add(g);
  const car = {
    group: g, x, z, yaw, speed: 0, steer: 0, wheels, wheelMesh, radio: radioMesh,
    screenMat: mScreen, screenOn: false, tailMat: mTail, braking: false,
    eyeV: new THREE.Vector3(-0.42, 1.3 + H, 0.1), home: { x, z, yaw },
  };
  cars.push(car);
  return car;
}

/* ---- колёса и руль из models/Car/: заменяют простые блоки на всех машинах ---- */
const shadowOn = (o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

export async function loadCarModels() {
  if (!cars.length) return;
  // колесо
  try {
    const w = await loadBBModel(CAR_WHEEL_MODEL, { pixelArt: true, glow: 0.3 });
    const box = new THREE.Box3().setFromObject(w);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    w.position.set(-c.x, -c.y, -c.z);                       // центр колеса — на оси вращения
    const k = (CAR_WHEEL_RADIUS * 2) / Math.max(size.y, size.z);
    const proto = new THREE.Group();
    proto.add(w);
    proto.scale.setScalar(k);
    shadowOn(proto);
    for (const car of cars) {
      for (const wh of car.wheels) {
        while (wh.spin.children.length) wh.spin.remove(wh.spin.children[0]);
        const m = proto.clone();
        const side = wh.holder.position.x < 0 ? -1 : 1;
        if (side < 0) m.rotation.y = Math.PI;               // левая сторона: лицевая сторона наружу
        wh.spin.add(m);
      }
    }
  } catch (e) { console.warn('Модель колеса не загружена, остаются простые колёса:', e); }

  // руль
  try {
    const s = await loadBBModel(CAR_STEER_MODEL, { pixelArt: true, glow: 0.3 });
    const box = new THREE.Box3().setFromObject(s);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    s.position.set(-c.x, -c.y, -c.z);
    const proto = new THREE.Group();
    proto.add(s);
    proto.scale.setScalar(CAR_STEER_SIZE / Math.max(size.x, size.y));
    shadowOn(proto);
    for (const car of cars) {
      const wm = car.wheelMesh;
      while (wm.children.length) wm.remove(wm.children[0]);
      wm.geometry = new THREE.BufferGeometry();             // старый бублик убираем
      wm.add(proto.clone());
    }
  } catch (e) { console.warn('Модель руля не загружена, остаётся простой руль:', e); }
}
