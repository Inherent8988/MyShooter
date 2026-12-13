import * as THREE from 'three';
import { S, effects, decals } from './state.js?v=6';

export function addEffect(obj, life) { S.scene.add(obj); effects.push({ obj, life }); }

export function addTracer(a, b, color) {
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  addEffect(line, 0.05);
}

export function addSpark(p) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  m.position.copy(p);
  addEffect(m, 0.08);
}

export function addDecal(p, normal) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.06, 8), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.75, depthWrite: false }));
  m.position.copy(p).addScaledVector(normal, 0.012);
  m.lookAt(p.clone().add(normal));
  S.scene.add(m);
  decals.push(m);
  if (decals.length > 40) {
    const old = decals.shift();
    S.scene.remove(old); old.geometry.dispose(); old.material.dispose();
  }
}

export function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.life -= dt;
    if (e.life <= 0) {
      S.scene.remove(e.obj);
      if (e.obj.geometry) e.obj.geometry.dispose();
      if (e.obj.material) e.obj.material.dispose();
      effects.splice(i, 1);
    }
  }
}
