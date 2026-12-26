import {
  newGame, rollOpening, roll, legalMoves, playMove, endTurn, pipCount, BAR, OFF, TARGET_SCORE,
} from './engine.js';
import { createView } from './view.js';
import { soundOn, toggleSound, knock } from './sound.js';
import { openLink, randomText, cleanCode, CODE_LENGTH } from './net.js';

const COLORS = ['Beyaz', 'Siyah'];
const LOCAL_KEY = 'tavla-v1', ROOM_KEY = 'tavla-oda', NAME_KEY = 'tavla-isim';
const DICE_NAMES = {
  11: 'Hep yek', 22: 'Dubara', 33: 'Dü se', 44: 'Dört cihar', 55: 'Dü beş', 66: 'Dü şeş',
  21: 'Dü yek', 31: 'Se yek', 32: 'Se ba dü', 41: 'Cihar ü yek', 42: 'Cihar ü dü', 43: 'Cihar ü se',
  51: 'Penc ü yek', 52: 'Penc ü dü', 53: 'Penc ü se', 54: 'Penc ü cihar',
  61: 'Şeş yek', 62: 'Şeş ü dü', 63: 'Şeş ü se', 64: 'Şeş cihar', 65: 'Şeş beş',
};
const $ = (id) => document.getElementById(id);

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* depolama kapalı: oyun yine oynanır, kaydedilmez */ }
};

// --- Oyun durumu ---

let state = newGame();
let history = [];
let selected = null;
let busy = false;    // zarlar yuvarlanırken dokunma kapalı
let playing = false; // menüdeyken false

// Online oda: { code, role, id, guestId, rev, theirName, joined }. Aynı telefonda null.
let room = null;
let link = null;
let connected = false;
let waiting = null;  // zar yuvarlanırken karşıdan gelen son durum

const me = () => (room?.role === 'guest' ? 1 : 0);
const myTurn = () => !room || state.turn === me();
const myName = () => (read(NAME_KEY) || '').trim();
const nameOf = (player) => (!room ? COLORS[player] : player === me() ? myName() || 'Sen' : room.theirName || 'Rakip');
const matchOver = () => Math.max(...state.score) >= TARGET_SCORE;
const isFresh = () => pipCount(state, 0) === 167 && pipCount(state, 1) === 167;

function save() {
  if (room) write(ROOM_KEY, { room, state, history });
  else write(LOCAL_KEY, { state, history });
}

function goodState(s) {
  const pair = (a) => Array.isArray(a) && a.length === 2;
  return s && Array.isArray(s.board) && s.board.length === 24 && s.board.every(Number.isInteger)
    && pair(s.bar) && pair(s.off) && pair(s.score) && pair(s.opening) && Array.isArray(s.dice) && Array.isArray(s.rolled)
    && [0, 1].every((p) => s.board.reduce((t, n) => t + Math.max(0, p ? -n : n), 0) + s.bar[p] + s.off[p] === 15)
    && [0, 1].includes(s.turn) && ['opening', 'roll', 'move', 'over'].includes(s.phase);
}

function settle() {
  const mine = myTurn() ? legalMoves(state) : [];
  // Barda pul varsa oynanacak tek yer orası, elle seçtirmeye gerek yok.
  selected = mine.some((m) => m.from === BAR) ? BAR : null;
  save();
  render();
}

function publish(thrown = false) {
  if (!room) return;
  room.rev++;
  link?.send({ type: 'state', rev: room.rev, state, thrown });
}

function update(next, past = []) {
  state = next;
  history = past;
  publish();
  settle();
}

async function animateThrow() {
  selected = null;
  busy = true;
  save();
  render();
  await view.throwDice(diceList());
  busy = false;
  if (!playing) return;
  if (waiting) {
    const message = waiting;
    waiting = null;
    receiveState(message);
  } else settle();
}

function rollThen(next) {
  // Sonuç hemen kaydedilir ve gönderilir; sayfayı yenilemek zarı değiştirmez.
  state = next;
  history = [];
  publish(true);
  animateThrow();
}

function tap(place) {
  if (busy || !playing || !myTurn()) return;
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

// Açılış zarı ve yeni oyun iki tarafın da basabildiği işlerdir; çakışmasın diye hep kurucu yapar.
function sharedAction() {
  if (state.phase === 'opening') rollThen(rollOpening(state));
  else if (state.phase === 'over') update(newGame(matchOver() ? [0, 0] : state.score));
}

function mainAction() {
  if (busy || !playing) return;
  if (state.phase === 'opening' || state.phase === 'over') {
    if (room?.role === 'guest') link?.send({ type: 'ask', phase: state.phase });
    else sharedAction();
  } else if (!myTurn()) return;
  else if (state.phase === 'roll') rollThen(roll(state));
  else update(endTurn(state));
}

// --- Oda ---

function receiveState(message) {
  if (!goodState(message.state) || !Number.isInteger(message.rev)) return;
  // Yeni olan kazanır; eşitlikte kurucununki geçerli.
  const newer = message.rev > room.rev || (message.rev === room.rev && room.role === 'guest');
  if (!newer) {
    if (message.rev < room.rev) link.send({ type: 'state', rev: room.rev, state });
    return;
  }
  if (busy) { waiting = message; return; }
  state = message.state;
  history = [];
  room.rev = message.rev;
  if (message.thrown && state.phase !== 'over') animateThrow();
  else settle();
}

function receive(message) {
  if (!room || !message) return;
  if (message.type === 'hello') {
    room.theirName = String(message.name ?? '').slice(0, 14);
    receiveState(message);
    render();
  } else if (message.type === 'state') receiveState(message);
  else if (message.type === 'ask' && room.role === 'host' && !busy && message.phase === state.phase) sharedAction();
}

function connect() {
  link = openLink({
    code: room.code,
    role: room.role,
    id: room.id,
    accept(id) {
      if (room.guestId && room.guestId !== id) return false;
      room.guestId = id;
      return true;
    },
    onOpen() {
      connected = true;
      room.joined = true;
      link.send({ type: 'hello', name: myName(), rev: room.rev, state });
      save();
      knock(0.6, 1.4);
      if ($('menu').open) enter();
      else render();
    },
    onClose() { connected = false; render(); },
    onMessage: receive,
    onProblem(kind) {
      if (kind === 'full') return leave('Bu odada zaten iki kişi var.');
      if (kind === 'peer-unavailable' && !room.joined) return leave('Bu kodla açık bir oda yok. Kodu kontrol et.');
      if (kind === 'unavailable-id' && !room.joined) {
        link.close();
        room.code = randomText(CODE_LENGTH);
        connect();
        return showWaiting();
      }
      if (kind === 'browser-incompatible') return leave('Bu tarayıcı online oyunu desteklemiyor.');
      if ($('menu').open) $('wait-note').textContent = kind ? 'Bağlanılamadı, yeniden deneniyor…' : 'Arkadaşın kodu girince oyun başlar.';
    },
  });
}

function startRoom(role, code) {
  room = { code, role, id: randomText(16), guestId: null, rev: role === 'host' ? 1 : 0, theirName: '', joined: false };
  state = newGame();
  history = [];
  connect();
  showWaiting();
}

function leave(note = '') {
  link?.close();
  link = null;
  room = null;
  connected = false;
  waiting = null;
  write(ROOM_KEY, null);
  openMenu(note);
}

// Oynarken ekran kararmasın.
let wakeLock = null;
async function keepAwake() {
  if (!playing || !room || document.visibilityState !== 'visible' || (wakeLock && !wakeLock.released)) return;
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* pil tasarrufu izin vermiyor */ }
}
document.addEventListener('visibilitychange', keepAwake);

// --- Menü ---

function openMenu(note = '') {
  playing = false;
  document.body.classList.remove('playing');
  $('home').hidden = false;
  $('waiting').hidden = true;
  $('menu-note').textContent = note;
  if (!$('menu').open) $('menu').showModal();
}

function showWaiting() {
  const host = room.role === 'host';
  $('home').hidden = true;
  $('waiting').hidden = false;
  $('wait-title').textContent = host ? 'Oda hazır' : 'Odaya giriliyor';
  $('wait-code').textContent = room.code;
  $('wait-note').textContent = host ? 'Arkadaşın kodu girince oyun başlar.' : 'Bağlanıyor…';
  $('share').hidden = !host;
  $('share').textContent = 'Daveti gönder';
}

function enter() {
  if ($('menu').open) $('menu').close();
  playing = true;
  document.body.classList.add('playing');
  view.face(me());
  settle();
  keepAwake();
}

function playLocal() {
  const saved = read(LOCAL_KEY);
  const usable = goodState(saved?.state) && Array.isArray(saved.history);
  state = usable ? saved.state : newGame();
  history = usable ? saved.history : [];
  enter();
}

async function share() {
  const url = `${location.origin}${location.pathname}#oda=${room.code}`;
  const text = `Tavla oynayalım mı? Oda kodu: ${room.code}`;
  try {
    if (navigator.share) return await navigator.share({ title: 'Tavla', text, url });
    await navigator.clipboard.writeText(`${text}\n${url}`);
    $('share').textContent = 'Kopyalandı';
  } catch (error) {
    if (error.name !== 'AbortError') $('wait-note').textContent = 'Gönderilemedi. Kodu elle yazıp gönderebilirsin.';
  }
}

function join() {
  const code = cleanCode($('code').value);
  if (code.length !== CODE_LENGTH) {
    $('menu-note').textContent = `Kod ${CODE_LENGTH} karakter olmalı.`;
    return $('code').focus();
  }
  startRoom('guest', code);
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

function messageText(moves) {
  const mine = room && myTurn();
  const name = nameOf(state.turn);
  if (state.phase === 'opening') return state.opening[0] ? 'Berabere, tekrar atın' : 'Büyük atan başlar';
  if (state.phase === 'roll') {
    if (isFresh()) return mine ? 'Sen başlıyorsun' : `${name} başlıyor`;
    return mine ? 'Sıra sende' : `Sıra: ${name}`;
  }
  if (state.phase === 'over') {
    const won = nameOf(state.winner);
    if (matchOver()) return `Maç bitti: ${won} kazandı!`;
    return state.mars ? `Mars! ${won}: 2 puan` : `${won} kazandı: 1 puan`;
  }
  const double = state.rolled[0] === state.rolled[1];
  const rolled = DICE_NAMES[[...state.rolled].sort((a, b) => b - a).join('')];
  if (moves.length) return double && state.dice.length < 4 ? `${rolled}: ${state.dice.length} oynayış kaldı` : `${rolled}!`;
  return state.dice.length < (double ? 4 : 2) ? 'Hamle tamam' : `${rolled}. Gele!`;
}

function renderPlayer(el, p) {
  el.className = `player ${p ? 'black' : 'white'}`;
  el.classList.toggle('active', state.turn === p && ['roll', 'move'].includes(state.phase));
  el.classList.toggle('away', Boolean(room) && p !== me() && !connected);
  // İsim karşı telefondan gelir; HTML olarak değil düz metin olarak yazılır.
  el.querySelector('b').textContent = nameOf(p);
  el.querySelector('span').textContent = room && p !== me() && !connected ? 'Bağlanıyor…' : `Kalan ${pipCount(state, p)}`;
  el.querySelector('strong').textContent = state.score[p];
}

function render() {
  if (!playing) return;
  const all = busy ? [] : legalMoves(state);
  const moves = myTurn() ? all : [];
  const sources = new Set(moves.map((m) => m.from));
  const targets = new Set(moves.filter((m) => m.from === selected).map((m) => m.to));
  view.show(state, { sources, targets, selected: busy ? null : selected });
  if (!busy) view.showDice(diceList());

  renderPlayer($('player-bottom'), me());
  renderPlayer($('player-top'), 1 - me());

  const shared = state.phase === 'opening' || state.phase === 'over';
  const blocked = busy || (room?.role === 'guest' && shared && !connected) || (!shared && !myTurn());
  $('message').textContent = busy ? '' : targets.has(OFF) ? 'Toplamak için tablaya dokun' : messageText(all);
  $('undo').disabled = blocked || state.phase !== 'move' || history.length === 0;
  $('main').disabled = blocked || (state.phase === 'move' && all.length > 0);
  $('main').textContent = !shared && !myTurn() ? `${nameOf(state.turn)} oynuyor`
    : { opening: 'Zar at', roll: 'Zar at', move: 'Sırayı ver' }[state.phase] ?? (matchOver() ? 'Yeni maç' : 'Sonraki oyun');
}

function renderSound() {
  $('sound').setAttribute('aria-label', soundOn() ? 'Sesi kapat' : 'Sesi aç');
  $('sound').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z${soundOn() ? 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'}"/></svg>`;
}

$('undo').addEventListener('click', () => { if (!busy && history.length) update(history.at(-1), history.slice(0, -1)); });
$('main').addEventListener('click', mainAction);
$('sound').addEventListener('click', () => { toggleSound(); renderSound(); });
$('options').addEventListener('click', () => {
  $('confirm').returnValue = '';
  $('confirm-text').textContent = room
    ? `Oda kodu: ${room.code}. Odadan çıkarsan bu maça dönemezsin.` : 'Ana menüye dönersen oyun burada kaldığı gibi bekler.';
  $('exit').textContent = room ? 'Odadan çık' : 'Ana menü';
  $('confirm').showModal();
});
$('confirm').addEventListener('close', () => {
  const choice = $('confirm').returnValue;
  if (choice === 'exit') return room ? leave() : openMenu();
  if (choice === 'reset' && !busy) update(newGame());
});

$('name').value = myName();
$('name').addEventListener('input', () => write(NAME_KEY, $('name').value.trim().slice(0, 14)));
$('code').addEventListener('input', () => { $('code').value = cleanCode($('code').value); });
$('create').addEventListener('click', () => startRoom('host', randomText(CODE_LENGTH)));
$('join').addEventListener('submit', (event) => { event.preventDefault(); join(); });
$('local').addEventListener('click', playLocal);
$('share').addEventListener('click', share);
$('cancel').addEventListener('click', () => leave());
$('menu').addEventListener('cancel', (event) => event.preventDefault());

function buildView() {
  try {
    return createView($('board'), {
      onTap: tap,
      insets: () => ({ top: $('top').offsetHeight, bottom: $('bottom').offsetHeight }),
    });
  } catch (error) {
    $('home').innerHTML = '<h2>Tahta açılamadı</h2><p>Bu tarayıcıda 3D grafik (WebGL) kapalı veya desteklenmiyor. Chrome ya da Safari’nin güncel sürümüyle dene.</p>';
    $('menu').showModal();
    throw error;
  }
}
export const view = buildView();
renderSound();

const invite = cleanCode(new URLSearchParams(location.hash.slice(1)).get('oda') ?? '');
if (location.hash) window.history.replaceState(null, '', location.pathname);

const saved = read(ROOM_KEY);
if (saved?.room?.joined && goodState(saved.state) && (!invite || invite === saved.room.code)) {
  ({ room, state } = saved);
  history = Array.isArray(saved.history) ? saved.history : [];
  enter();
  connect();
} else {
  openMenu(invite ? 'Davet geldi. Adını yazıp Katıl’a bas.' : '');
  $('code').value = invite;
}

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
