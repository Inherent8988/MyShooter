import { safeParse } from './utils.js?v=6';

export const settings = Object.assign(
  { sens: 1, vol: 0.7, fov: 75, shaders: false, autoRes: false },
  safeParse(localStorage.getItem('vs_settings'))
);
export function saveSettings() {
  localStorage.setItem('vs_settings', JSON.stringify(settings));
}
