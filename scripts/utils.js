// Мелкие общие функции
export const $ = (id) => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rand = (a, b) => a + Math.random() * (b - a);

export function safeParse(s) {
  try { return JSON.parse(s) || {}; } catch { return {}; }
}

// Плавный поворот угла к цели (с учётом перехода через 2π)
export function turnTo(cur, target, maxStep) {
  let d = target - cur;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return cur + clamp(d, -maxStep, maxStep);
}
