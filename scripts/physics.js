import { clamp } from './utils.js?v=6';
import { colliders, cars } from './state.js?v=6';

// Расстояние от точки до прямоугольника машины (перед = -Z)
export function carDist(c, x, z) {
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
  const dx = x - c.x, dz = z - c.z;
  const lf = -dx * sn - dz * cs, lr = dx * cs - dz * sn;
  return Math.hypot(Math.max(0, Math.abs(lr) - 0.95), Math.max(0, Math.abs(lf) - 2.2));
}
export function carHit(c, x, z, r) { return carDist(c, x, z) < r; }

export function collides(x, z, r, skipCar) {
  for (const c of colliders) {
    if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
  }
  for (const c of cars) {
    if (c !== skipCar && carHit(c, x, z, r)) return true;
  }
  return false;
}

export function moveWithCollision(p, dx, dz, r) {
  if (!collides(p.x + dx, p.z, r)) p.x += dx;
  if (!collides(p.x, p.z + dz, r)) p.z += dz;
  p.x = clamp(p.x, -43.4, 43.4);
  p.z = clamp(p.z, -43.4, 43.4);
}
