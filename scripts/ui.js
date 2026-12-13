import { $ } from './utils.js?v=8';
import { settings, saveSettings } from './settings.js?v=8';
import { S, player } from './state.js?v=8';
import { show } from './screens.js?v=8';
import { applyShaders, applyRes } from './shaders.js?v=8';
import { clearKeys, lockPointer } from './input.js?v=8';
import { leaveCar } from './cars.js?v=8';
import { startGame } from './game.js?v=8';
import { cancelResults } from './round.js?v=8';

/* Меню, настройки, интро, пауза */

function bindSlider(id, key, outId, fmt, onChange) {
  const el = $(id), out = $(outId);
  el.value = settings[key];
  out.textContent = fmt(settings[key]);
  el.addEventListener('input', () => {
    settings[key] = parseFloat(el.value);
    out.textContent = fmt(settings[key]);
    saveSettings();
    if (onChange) onChange();
  });
}

const video = $('introVideo');
video.volume = settings.vol;

bindSlider('sensRange', 'sens', 'sensVal', (v) => v.toFixed(2));
bindSlider('volRange', 'vol', 'volVal', (v) => Math.round(v * 100) + '%', () => { video.volume = settings.vol; });
bindSlider('fovRange', 'fov', 'fovVal', (v) => Math.round(v) + '°', () => {
  if (S.camera) { S.camera.fov = settings.fov; S.camera.updateProjectionMatrix(); }
});

const arChk = $('autoResChk');
arChk.checked = !!settings.autoRes;
arChk.addEventListener('change', () => {
  settings.autoRes = arChk.checked;
  saveSettings();
  if (!arChk.checked) { S.resScale = 1; if (S.inited) applyRes(); }
});

const shChk = $('shadersChk');
shChk.checked = !!settings.shaders;
shChk.addEventListener('change', () => {
  settings.shaders = shChk.checked;
  saveSettings();
  applyShaders(settings.shaders);
});

let introDone = false;
function endIntro() {
  if (introDone) return;
  introDone = true;
  try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {}
  show('menu');
}
video.addEventListener('ended', endIntro);
video.addEventListener('error', endIntro);
$('skipIntro').onclick = endIntro;
$('introTap').onclick = () => {
  $('introTap').classList.add('hidden');
  video.play().catch(endIntro);
};
video.play().catch(() => { $('introTap').classList.remove('hidden'); });

export function toMenu() {
  cancelResults();
  if (player.car) leaveCar(true);
  S.playing = false; S.paused = false;
  clearKeys();
  if (document.pointerLockElement) document.exitPointerLock();
  $('game').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');
  document.body.classList.remove('playing');
  show('menu');
}

$('btnPlay').onclick = () => show('locations');
$('btnSettings').onclick = () => { S.settingsReturn = 'menu'; show('settings'); };
$('settingsBack').onclick = () => show(S.settingsReturn);
$('locBack').onclick = () => show('menu');
$('locBlock').onclick = () => startGame();
$('btnResume').onclick = lockPointer;
$('pauseSettings').onclick = () => { S.settingsReturn = 'pause'; show('settings'); };
$('pauseMenu').onclick = toMenu;
$('resMenu').onclick = toMenu;

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === $('game');
  if (locked) {
    if (S.playing) { S.paused = false; show(null); }
  } else if (S.playing && !S.paused) {
    S.paused = true; clearKeys(); show('pause');
  }
});
