import {
  newGame, rollOpening, roll, legalMoves, playMove, endTurn, pipCount, BAR, OFF, TARGET_SCORE,
} from './engine.js';
import { createView } from './view.js';
import { soundOn, toggleSound } from './sound.js';

const NAMES = ['Beyaz', 'Siyah'];
const SAVE_KEY = 'tavla-v1';
const DICE_NAMES = {
  11: 'Hep yek', 22: 'Dubara', 33: 'Dü se', 44: 'Dört cihar', 55: 'Dü beş', 66: 'Dü şeş',
  21: 'Dü yek', 31: 'Se yek', 32: 'Se ba dü', 41: 'Cihar ü yek', 42: 'Cihar ü dü', 43: 'Cihar ü se',
  51: 'Penc ü yek', 52: 'Penc ü dü', 53: 'Penc ü se', 54: 'Penc ü cihar',
  61: 'Şeş yek', 62: 'Şeş ü dü', 63: 'Şeş ü se', 64: 'Şeş cihar', 65: 'Şeş beş',
};
const $ = (id) => document.getElementById(id);

let { state, history } = load();
let selected = null;
let busy = false; // zarlar yuvarlanırken dokunma kapalı

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved?.state?.board?.length === 24 && Array.isArray(saved.history)) return saved;
  } catch { /* kayıt yok veya okunamıyor */ }
  return { state: newGame(), history: [] };
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state, history })); } catch { /* kayıtsız devam */ }
}

function update(next, past = []) {
  state = next;
  history = past;
  // Barda pul varsa oynanacak tek yer orası, elle seçtirmeye gerek yok.
  selected = legalMoves(state).some((m) => m.from === BAR) ? BAR : null;
  save();
  render();
}

function tap(place) {
  if (busy) return;
  const moves = legalMoves(state);
  const options = moves.filter((m) => m.from === selected && m.to === place);
  if (selected !== null && options.length) {
    // Toplarken iki zar da olabiliyorsa küçüğünü harca.
    const move = options.reduce((a, b) => (b.die < a.die ? b : a));
    return update(playMove(state, move), [...history, state]);
  }
  selected = selected !== place && moves.some((m) => m.from === place) ? place : null;
  if (selected === null && moves.some((m) => m.from === BAR)) selected = BAR;
  render();
}

const matchOver = () => Math.max(...state.score) >= TARGET_SCORE;

async function rollThen(next) {
  // Sonuç hemen kaydedilir; sayfayı yenilemek zarı değiştirmez.
  state = next;
  history = [];
  selected = null;
  busy = true;
  save();
  render({ rolling: true });
  await view.throwDice(diceList());
  busy = false;
  update(state);
}

function mainAction() {
  if (busy) return;
  if (state.phase === 'opening') rollThen(rollOpening(state));
  else if (state.phase === 'roll') rollThen(roll(state));
  else if (state.phase === 'move') update(endTurn(state));
  else update(newGame(matchOver() ? [0, 0] : state.score));
}

// --- Görünüm ---

// Atılan iki zar; oynananlar soluk görünür. Çift zarda her zar iki oynayışa karşılık gelir.
function diceList() {
  if (state.phase === 'opening' || (state.phase === 'roll' && isFresh())) {
    return state.opening[0] ? state.opening.map((value, player) => ({ value, player })) : [];
  }
  const [a, b] = state.rolled;
  if (!a) return [];
  const player = state.turn, left = state.dice;
  if (a === b) return [{ value: a, player, used: left.length <= 2 }, { value: b, player, used: left.length === 0 }];
  return [a, b].map((value) => ({ value, player, used: !left.includes(value) }));
}
const isFresh = () => pipCount(state, 0) === 167 && pipCount(state, 1) === 167;

function messageText(moves) {
  const name = NAMES[state.turn];
  if (state.phase === 'opening') {
    return state.opening[0] ? `Berabere, tekrar atın` : 'Büyük atan başlar';
  }
  if (state.phase === 'roll') {
    return isFresh() ? `${name} başlıyor.` : `Sıra ${['beyazda', 'siyahta'][state.turn]}.`;
  }
  if (state.phase === 'over') {
    const won = NAMES[state.winner];
    if (matchOver()) return `Maç bitti: ${won} kazandı!`;
    return state.mars ? `Mars! ${won}: 2 puan` : `${won} kazandı: 1 puan`;
  }
  const rolled = DICE_NAMES[[...state.rolled].sort((a, b) => b - a).join('')];
  if (moves.length) {
    return state.rolled[0] === state.rolled[1] && history.length ? `${rolled}: ${state.dice.length} oynayış kaldı` : `${rolled}!`;
  }
  return history.length ? 'Hamle tamam' : `${rolled}. Gele!`;
}

function render({ rolling = false } = {}) {
  const moves = rolling ? [] : legalMoves(state);
  const sources = new Set(moves.map((m) => m.from));
  const targets = new Set(moves.filter((m) => m.from === selected).map((m) => m.to));
  view.show(state, { sources, targets, selected: rolling ? null : selected });
  if (!rolling) view.showDice(diceList());

  for (const p of [0, 1]) {
    const el = $(`player${p}`);
    el.classList.toggle('active', state.turn === p && ['roll', 'move'].includes(state.phase));
    el.innerHTML = `<i></i><b>${NAMES[p]}</b><span>Kalan ${pipCount(state, p)}</span><strong>${state.score[p]}</strong>`;
  }
  $('message').textContent = rolling ? '' : targets.has(OFF) ? 'Toplamak için tablaya dokun' : messageText(moves);
  $('undo').disabled = rolling || state.phase !== 'move' || history.length === 0;
  $('main').disabled = rolling || (state.phase === 'move' && moves.length > 0);
  $('main').textContent = { opening: 'Zar at', roll: 'Zar at', move: 'Sırayı ver' }[state.phase]
    ?? (matchOver() ? 'Yeni maç' : 'Sonraki oyun');
}

function renderSound() {
  $('sound').setAttribute('aria-label', soundOn() ? 'Sesi kapat' : 'Sesi aç');
  $('sound').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z${soundOn() ? 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'}"/></svg>`;
}

$('undo').addEventListener('click', () => { if (!busy) update(history.at(-1), history.slice(0, -1)); });
$('main').addEventListener('click', mainAction);
$('sound').addEventListener('click', () => { toggleSound(); renderSound(); });
$('reset').addEventListener('click', () => { $('confirm').returnValue = ''; $('confirm').showModal(); });
$('confirm').addEventListener('close', () => { if ($('confirm').returnValue === 'yes' && !busy) update(newGame()); });

export const view = createView($('board'), {
  onTap: tap,
  insets: () => ({ top: $('top').offsetHeight, bottom: $('bottom').offsetHeight }),
});
renderSound();
render();
