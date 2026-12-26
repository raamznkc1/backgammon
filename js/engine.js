// Tavla kuralları. Arayüzden bağımsızdır; durum düz JSON'dur, böylece ağdan gönderilebilir.
//
// board[i] > 0: beyaz (oyuncu 0) pul sayısı, < 0: siyah (oyuncu 1).
// Beyaz 23'ten 0'a, siyah 0'dan 23'e ilerler.

export const BAR = 'bar';
export const OFF = 'off';
export const TARGET_SCORE = 5;

const sign = (player) => (player === 0 ? 1 : -1);
const countAt = (state, player, point) => Math.max(0, state.board[point] * sign(player));

export function newGame(score = [0, 0]) {
  const board = Array(24).fill(0);
  board[23] = 2; board[12] = 5; board[7] = 3; board[5] = 5;
  board[0] = -2; board[11] = -5; board[16] = -3; board[18] = -5;
  return {
    board,
    bar: [0, 0],
    off: [0, 0],
    turn: 0,
    phase: 'opening', // opening | roll | move | over
    opening: [null, null],
    rolled: [],       // atılan iki zar
    dice: [],         // henüz oynanmamış zarlar
    score: [...score],
    winner: null,
    mars: false,
  };
}

export function rollDie() {
  // 252 ve üstünü atıyoruz ki 6'ya bölümde her yüz eşit olasılıklı olsun.
  const byte = new Uint8Array(1);
  do crypto.getRandomValues(byte); while (byte[0] >= 252);
  return (byte[0] % 6) + 1;
}

export function rollOpening(state, a = rollDie(), b = rollDie()) {
  if (state.phase !== 'opening') throw new Error('Açılış zarı şu an atılamaz');
  const next = { ...state, opening: [a, b] };
  return a === b ? next : { ...next, turn: a > b ? 0 : 1, phase: 'roll' };
}

export function roll(state, a = rollDie(), b = rollDie()) {
  if (state.phase !== 'roll') throw new Error('Şu an zar atılamaz');
  return { ...state, phase: 'move', rolled: [a, b], dice: a === b ? [a, a, a, a] : [a, b] };
}

// Pulun toplanmasına kalan hane sayısı (1-24).
const distance = (player, point) => (player === 0 ? point + 1 : 24 - point);
const pointAt = (player, dist) => (player === 0 ? dist - 1 : 24 - dist);

function farthest(state, player) {
  if (state.bar[player] > 0) return 25;
  for (let d = 24; d > 0; d--) if (countAt(state, player, pointAt(player, d))) return d;
  return 0;
}

// Tek bir zarla yapılabilecek hamleler; zar kullanma zorunluluğuna bakmaz.
function movesForDie(state, die) {
  const player = state.turn;
  const far = farthest(state, player);
  const starts = [];
  if (state.bar[player] > 0) starts.push(25);
  else for (let d = far; d > 0; d--) if (countAt(state, player, pointAt(player, d))) starts.push(d);

  const moves = [];
  for (const d of starts) {
    const from = d === 25 ? BAR : pointAt(player, d);
    const rest = d - die;
    if (rest > 0) {
      const to = pointAt(player, rest);
      if (countAt(state, 1 - player, to) < 2) moves.push({ from, to, die });
    } else if (far <= 6 && (rest === 0 || d === far)) {
      moves.push({ from, to: OFF, die });
    }
  }
  return moves;
}

function apply(state, { from, to, die }) {
  const player = state.turn;
  const s = sign(player);
  const next = { ...state, board: [...state.board], bar: [...state.bar], off: [...state.off], dice: [...state.dice] };
  if (from === BAR) next.bar[player]--;
  else next.board[from] -= s;
  if (to === OFF) next.off[player]++;
  else if (next.board[to] === -s) {
    next.board[to] = s;
    next.bar[1 - player]++;
  } else next.board[to] += s;
  next.dice.splice(next.dice.indexOf(die), 1);
  return next;
}

// Kalan zarlardan en çok kaç tanesi oynanabilir?
function maxPlayable(state) {
  let best = 0;
  for (const die of new Set(state.dice)) {
    for (const move of movesForDie(state, die)) {
      best = Math.max(best, 1 + maxPlayable(apply(state, move)));
      if (best === state.dice.length) return best;
    }
  }
  return best;
}

export function legalMoves(state) {
  if (state.phase !== 'move') return [];
  const all = [...new Set(state.dice)].flatMap((die) => movesForDie(state, die));
  const most = maxPlayable(state);
  const allowed = all.filter((move) => 1 + maxPlayable(apply(state, move)) === most);
  if (most === 1 && state.dice.length === 2 && state.dice[0] !== state.dice[1]) {
    const high = Math.max(...allowed.map((move) => move.die));
    return allowed.filter((move) => move.die === high);
  }
  return allowed;
}

export function playMove(state, move) {
  const legal = legalMoves(state).find((m) => m.from === move.from && m.to === move.to && m.die === move.die);
  if (!legal) throw new Error('Geçersiz hamle');
  const next = apply(state, legal);
  const player = state.turn;
  if (next.off[player] < 15) return next;
  const mars = next.off[1 - player] === 0;
  const score = [...next.score];
  score[player] += mars ? 2 : 1;
  return { ...next, phase: 'over', dice: [], winner: player, mars, score };
}

export function endTurn(state) {
  if (state.phase !== 'move') throw new Error('Bitecek bir sıra yok');
  if (legalMoves(state).length) throw new Error('Oynanacak zar var');
  return { ...state, turn: 1 - state.turn, phase: 'roll', rolled: [], dice: [] };
}

export function pipCount(state, player) {
  let total = state.bar[player] * 25;
  for (let i = 0; i < 24; i++) total += countAt(state, player, i) * distance(player, i);
  return total;
}
