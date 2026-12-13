import * as THREE from 'three';
import { $ } from './utils.js?v=8';
import { isTouch, TIER, BOT_COUNT, basePR } from './config.js?v=8';
import { settings } from './settings.js?v=8';
import { S, player, bots } from './state.js?v=8';
import { show } from './screens.js?v=8';
import { buildMap, loadCrateModels } from './map.js?v=8';
import { loadCarModels } from './carModel.js?v=8';
import { buildGun, shoot, updateGun } from './weapon.js?v=8';
import { createBot, spawnBot, updateBot } from './bots.js?v=8';
import { buildPlayerProxy, resetPlayer, updatePlayer } from './player.js?v=8';
import { updateEffects } from './effects.js?v=8';
import { updateScore } from './hud.js?v=8';
import { initAudioCtx } from './audio.js?v=8';
import { reconcileRadio } from './radio.js?v=8';
import { resetCars, updateCars } from './cars.js?v=8';
import { createLights, initSky, applyShaders, adaptRes, resetAdapt, renderFrame, resizeFx } from './shaders.js?v=8';
import { lockPointer, idleJoy } from './input.js?v=8';
import { startRound, tickRound } from './round.js?v=8';

/* Главный файл игры: создание сцены, старт, игровой цикл */

function init() {
  S.renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true });
  S.renderer.setPixelRatio(basePR() * S.resScale);
  S.renderer.setSize(window.innerWidth, window.innerHeight);
  S.renderer.shadowMap.enabled = true;
  S.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if (TIER !== 'high') S.renderer.shadowMap.autoUpdate = false;   // тени через кадр

  S.scene = new THREE.Scene();
  S.scene.background = new THREE.Color(0x9ec5e6);
  S.scene.fog = new THREE.Fog(0x9ec5e6, 45, 135);

  S.camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.05, 300);
  S.camera.rotation.order = 'YXZ';
  S.scene.add(S.camera);

  createLights();
  buildMap();
  loadCrateModels();
  loadCarModels();
  buildGun();
  for (let i = 0; i < BOT_COUNT; i++) bots.push(createBot());
  buildPlayerProxy();
  initSky();
  applyShaders(settings.shaders);

  window.addEventListener('resize', () => {
    S.renderer.setSize(window.innerWidth, window.innerHeight);
    resizeFx(window.innerWidth, window.innerHeight);
    S.camera.aspect = window.innerWidth / window.innerHeight;
    S.camera.updateProjectionMatrix();
  });
}

export function startGame() {
  if (!S.inited) { init(); S.inited = true; }
  show(null);
  $('game').classList.remove('hidden');
  $('hud').classList.remove('hidden');
  document.body.classList.add('playing');
  resetAdapt();
  if (isTouch) { $('touch').classList.remove('hidden'); idleJoy(); }
  S.kills = 0; S.deaths = 0; updateScore();
  startRound();
  initAudioCtx();
  resetCars();
  bots.forEach((b) => spawnBot(b, true));
  resetPlayer(true);
  S.playing = true; S.paused = false;
  lockPointer();
}

function update(dt, realDt) {
  tickRound(realDt);   // таймер раунда идёт по реальному времени, даже если игра тормозит
  if (!S.playing) return;
  if (S.touchFire) shoot();
  updateCars(dt);
  updatePlayer(dt);
  for (const b of bots) updateBot(b, dt);
  updateEffects(dt);
  updateGun(dt);
}

// Реальный FPS: считаем фактически отрисованные кадры за интервал
let last = performance.now();
let fpsFrames = 0, fpsStart = performance.now();
const fpsEl = $('fps');
function countFps(now) {
  fpsFrames++;
  const el = now - fpsStart;
  if (el >= 500) {
    const fps = Math.round(fpsFrames * 1000 / el);
    fpsEl.textContent = 'FPS: ' + fps;
    adaptRes(fps);
    fpsFrames = 0; fpsStart = now;
  }
}

let pauseAcc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.05, rawDt);
  last = now;
  countFps(now);
  reconcileRadio();
  if (!S.inited) return;
  // В меню 3D-сцену не рисуем, на паузе рисуем редко
  if (!S.playing) return;
  if (S.paused) { pauseAcc += dt; if (pauseAcc < 0.25) return; pauseAcc = 0; }
  const portrait = isTouch && window.innerHeight > window.innerWidth;
  if (!S.paused && !portrait) update(dt, Math.min(1, rawDt));
  renderFrame(dt, now);
}
requestAnimationFrame(loop);
