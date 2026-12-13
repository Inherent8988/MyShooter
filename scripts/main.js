/* =====================================================================
   VORTEX SHOOTER — точка входа
   Рядом с index.html: intro.mp4, fone.png, pistol_shoot.mp3, car_radio01-03.wav
   Папки: scripts/ (код), models/ (модели .bbmodel из Blockbench)
   ===================================================================== */
import './config.js?v=7';
import './ui.js?v=7';
import './input.js?v=7';
import './game.js?v=7';
import { S, player, cars, carLook, bots, keys } from './state.js?v=7';
import { radio } from './radio.js?v=7';
import { shoot } from './weapon.js?v=7';

if (location.search.includes('debug')) window.__vs = { S, player, cars, radio, carLook, bots, keys, shoot };
