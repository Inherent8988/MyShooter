import * as THREE from 'three';

/* Все «настраиваемые» значения игры собраны здесь */

// Телефон / планшет
export const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
if (isTouch) document.body.classList.add('touch');

// Уровень качества: high (ПК) / mid (телефон) / low (бюджетный телефон)
export const LOW_END = isTouch && ((navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4));
export const TIER = !isTouch ? 'high' : (LOW_END ? 'low' : 'mid');
export const basePR = () => Math.min(window.devicePixelRatio || 1, 2);

export const MAG = 20;          // патронов в магазине
export const BOT_COUNT = 6;     // сколько врагов на карте
export const BOT_SCALE = 1.3;   // размер врагов

export const PLAYER_SPAWNS = [[0, -40], [0, 40], [-38, 0], [38, 0]];
export const BOT_SPAWNS = [
  [-35, -35], [-10, -30], [10, -32], [35, -20], [40, 10], [30, 35],
  [10, 30], [-10, 34], [-36, 10], [-38, -12], [-20, 5], [20, 2], [0, -25], [0, 25],
];

export const ROUND_TIME = 600;   // длина раунда в секундах (10 минут)
export const RESULTS_TIME = 12;  // сколько секунд висит табло итогов до выхода в меню
export const CRATE_MODEL = 'models/Box/box.bbmodel';   // модель коробки (декор карты)

export const CAR_DAMAGE = 0.2;   // во сколько раз урон в машине меньше обычного (0.2 = в 5 раз)
export const ANIMATED_SKY = false; // живые облака (красиво, но заметно грузит видеокарту)

export const CAR_WHEEL_MODEL = 'models/Car/wheel.bbmodel';            // колесо машины
export const CAR_STEER_MODEL = 'models/Car/steering_wheel.bbmodel';    // руль машины
export const CAR_WHEEL_RADIUS = 0.38;   // радиус колеса, м
export const CAR_STEER_SIZE = 0.30;     // диаметр руля, м

export const SHOT_SOUND = 'pistol_shoot.mp3';
export const RADIO_TRACKS = ['car_radio01.wav', 'car_radio02.wav', 'car_radio03.wav'];

export const SUN_DIR = new THREE.Vector3(35, 55, 20).normalize();

/* Оружие в руке. Модель лежит в папке models/ (делается в Blockbench, формат .bbmodel).
   Единицы модели — «пиксели» Blockbench (16 = 1 блок), scale переводит их в метры. */
export const WEAPON = {
  dir: 'models/Pistol/',             // папка с моделями оружия
  model: 'Pistol.bbmodel',           // сам пистолет
  bulletModel: 'BULLET.bbmodel',     // пуля, которая вылетает при выстреле
  magazineModel: 'MAGAZINE_FOR_PISTOL.bbmodel',   // обойма (анимация перезарядки)
  scale: 0.02,                       // размер модели
  offset: [0, -0.16, -0.02],         // сдвиг модели внутри «руки» (x вправо, y вверх, -z вперёд)
  rotation: [0, 0, 0],               // поворот модели в градусах (x, y, z)
  muzzle: [0, 10, -14],              // точка дула в координатах модели (вспышка и трассер)
  pixelArt: true,                    // true — чёткие пиксели, false — сглаживание текстур
  glow: 0.3,                         // подсветка тёмных текстур, чтобы пистолет не был чёрным
  hand: [0.22, -0.2, -0.5],          // положение «руки» относительно камеры
  bulletScale: 0.03,                 // размер пули
  bulletSpeed: 95,                   // скорость полёта пули, м/с
  // обойма в единицах модели пистолета: pos — где стоит в рукояти, rotY — поворот вокруг вертикали
  magazine: { pos: [0, -2, 0], rotY: 90, out: [0, -16, 0] },
};
