import { $ } from './utils.js?v=8';

const SCREENS = ['intro', 'menu', 'settings', 'locations', 'pause', 'results'];
// show('menu') — показать экран, show(null) — скрыть все
export function show(name) {
  SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== name));
}
