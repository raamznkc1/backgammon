// Oda koduyla iki telefonu doğrudan bağlar (WebRTC). PeerJS sunucusu yalnızca tarafları buluşturur.
import { Peer } from './vendor/peerjs.min.js';

const PREFIX = 'raamznkc-tavla-';
const LETTERS = 'ABCDEFGHJKLMNPRSTUVYZ23456789'; // 0/O ve 1/I karışmasın
const RETRY = 3000, PING = 4000, SILENCE = 13000;

export const CODE_LENGTH = 5;
export const cleanCode = (text) => text.toUpperCase().replace(/İ/g, 'I').replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
export function randomText(length) {
  return Array.from(crypto.getRandomValues(new Uint32Array(length)), (n) => LETTERS[n % LETTERS.length]).join('');
}

/**
 * role: 'host' | 'guest'. Bağlantı koparsa close() çağrılana kadar kendiliğinden yeniden dener.
 * accept(id): kurucu tarafta, gelen oyuncu bu odaya girebilir mi?
 */
export function openLink({ code, role, id, accept, onOpen, onClose, onMessage, onProblem }) {
  let peer = null, conn = null, live = false, stopped = false, retry = 0, heard = 0;

  function lost() {
    if (!live) return;
    live = false;
    onClose();
  }
  function again() {
    clearTimeout(retry);
    if (!stopped) retry = setTimeout(start, RETRY);
  }

  function use(next) {
    const old = conn;
    conn = next;
    old?.close();
    next.on('open', () => {
      if (conn !== next) return;
      heard = Date.now();
      live = true;
      onOpen();
    });
    next.on('data', (data) => {
      if (conn !== next) return;
      heard = Date.now();
      if (data?.type === 'full') { close(); onProblem('full'); } else if (data?.type !== 'ping') onMessage(data);
    });
    next.on('close', () => {
      if (conn !== next) return;
      conn = null;
      lost();
      if (role === 'guest') again();
    });
  }

  function start() {
    clearTimeout(retry);
    if (stopped) return;
    peer?.destroy();
    const mine = peer = role === 'host' ? new Peer(PREFIX + code) : new Peer();
    const current = () => peer === mine && !stopped;

    mine.on('open', () => {
      if (!current()) return;
      if (role === 'host') return onProblem(null);
      heard = Date.now();
      use(mine.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { id } }));
    });
    mine.on('connection', (incoming) => {
      if (!current()) return incoming.close();
      if (accept(incoming.metadata?.id)) return use(incoming);
      incoming.on('open', () => { incoming.send({ type: 'full' }); setTimeout(() => incoming.close(), 1000); });
    });
    mine.on('disconnected', () => {
      // Buluşturma sunucusu koptu; açık oyun bağlantısı bundan etkilenmez.
      if (current()) setTimeout(() => { if (current() && mine.disconnected && !mine.destroyed) mine.reconnect(); }, RETRY);
    });
    mine.on('error', (error) => {
      if (!current()) return;
      onProblem(error.type);
      if (!live) again();
    });
  }

  function check() {
    if (stopped) return;
    if (live && conn?.open) conn.send({ type: 'ping' });
    if (conn && Date.now() - heard > SILENCE) {
      const dead = conn;
      conn = null;
      dead.close();
      lost();
      if (role === 'guest') start();
    }
  }
  const timer = setInterval(check, PING);
  const wake = () => { if (document.visibilityState === 'visible') check(); };
  document.addEventListener('visibilitychange', wake);

  function close() {
    stopped = true;
    live = false;
    clearInterval(timer);
    clearTimeout(retry);
    document.removeEventListener('visibilitychange', wake);
    peer?.destroy();
  }

  start();
  return { send: (data) => { if (live && conn?.open) conn.send(data); }, close };
}
