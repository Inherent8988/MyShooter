import { MAG } from './config.js?v=6';

/* Общее изменяемое состояние игры (то, что нужно нескольким файлам сразу) */
export const S = {
  renderer: null, scene: null, camera: null,
  gun: null, flashMesh: null, flashLight: null, proxy: null,
  playing: false, paused: false, inited: false,
  settingsReturn: 'menu',
  kills: 0, deaths: 0,
  roundLeft: 600,              // сколько секунд осталось до конца раунда
  resScale: 1,                 // 1 = родное разрешение экрана
  touchFire: false, touchCrouch: false,
};

export const player = {
  x: 0, z: -40, y: 0, vy: 0, yaw: 0, pitch: 0,
  hp: 100, ammo: MAG, reloading: 0, fireCd: 0,
  eye: 1.7, crouch: false, alive: true, deadT: 0,
  kick: 0, walkT: 0, moving: false, sinceHit: 99, car: null,
};

export const keys = {};
export const joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };

export const colliders = [];   // 2D-коллизии (AABB в плоскости XZ)
export const rayMeshes = [];   // всё, что блокирует пули и обзор
export const effects = [];     // временные эффекты (трассеры, искры)
export const decals = [];
export const bots = [];
export const cars = [];
export const carLook = { yaw: 0, pitch: 0 };   // осмотр салона головой
