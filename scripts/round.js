import { $ } from './utils.js?v=8';
import { ROUND_TIME, RESULTS_TIME } from './config.js?v=8';
import { S, player } from './state.js?v=8';
import { show } from './screens.js?v=8';
import { clearKeys } from './input.js?v=8';
import { leaveCar } from './cars.js?v=8';
import { toMenu } from './ui.js?v=8';

/* Раунд: 10 минут, потом табло итогов и выход в меню */
let shownSec = -1, resTimer = 0;

function fmt(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function drawTimer() {
  const sec = Math.ceil(S.roundLeft);
  if (sec === shownSec) return;
  shownSec = sec;
  $('timer').textContent = fmt(S.roundLeft);
  $('timer').classList.toggle('low', sec <= 30);
}

export function startRound() {
  S.roundLeft = ROUND_TIME;
  shownSec = -1;
  cancelResults();
  drawTimer();
}

export function tickRound(dt) {
  if (!S.playing) return;
  S.roundLeft -= dt;
  drawTimer();
  if (S.roundLeft <= 0) endRound();
}

export function cancelResults() {
  clearInterval(resTimer);
  resTimer = 0;
}

function endRound() {
  S.roundLeft = 0;
  drawTimer();
  S.playing = false; S.paused = false;
  clearKeys();
  if (player.car) leaveCar(true);
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden');
  $('touch').classList.add('hidden');

  // у «Врагов» очки — сколько раз они убили тебя
  const you = S.kills, bots = S.deaths;
  const rows = you >= bots ? [['Ты', you], ['Враги', bots]] : [['Враги', bots], ['Ты', you]];
  const tie = you === bots;
  $('resPlace1').textContent = tie ? 'Ничья' : '1 место';
  $('resPlace2').textContent = tie ? 'Ничья' : '2 место';
  $('resWho1').textContent = rows[0][0]; $('resScore1').textContent = 'Убийств: ' + rows[0][1];
  $('resWho2').textContent = rows[1][0]; $('resScore2').textContent = 'Убийств: ' + rows[1][1];
  show('results');

  let left = RESULTS_TIME;
  const tick = () => { $('resTimer').textContent = 'Возврат в меню через ' + left + ' с'; };
  tick();
  cancelResults();
  resTimer = setInterval(() => {
    left--;
    if (left <= 0) { toMenu(); return; }
    tick();
  }, 1000);
}
