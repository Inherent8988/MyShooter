/* =====================================================================
   VORTEX SHOOTER — точка входа
   Рядом с index.html: intro.mp4, fone.png, pistol_shoot.mp3, car_radio01-03.wav
   Папки: scripts/ (код), models/ (модели .bbmodel из Blockbench)
   ===================================================================== */
import './config.js';
import './ui.js';
import './input.js';
import './game.js';
import { S, player, cars, carLook, bots, keys } from './state.js';
import { radio } from './radio.js';
import { shoot } from './weapon.js';

if (location.search.includes('debug')) window.__vs = { S, player, cars, radio, carLook, bots, keys, shoot };
