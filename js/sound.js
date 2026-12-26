// Sesler dosya yerine anında üretilir: kısa, filtrelenmiş gürültü tahta tıkırtısı gibi duyulur.
const KEY = 'tavla-ses';
let ctx = null;
let on = true;
try { on = localStorage.getItem(KEY) !== 'kapali'; } catch { /* varsayılan açık */ }

// Tarayıcılar ilk dokunuştan önce sese ve titreşime izin vermez.
const touched = () => navigator.userActivation?.hasBeenActive ?? true;

export const soundOn = () => on;
export function toggleSound() {
  on = !on;
  try { localStorage.setItem(KEY, on ? 'acik' : 'kapali'); } catch { /* kaydedilemedi */ }
  if (on) knock(0.5);
  return on;
}

export function knock(volume = 0.6, pitch = 1) {
  if (!on || !window.AudioContext || !touched()) return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') ctx.resume();
  const length = Math.floor(ctx.sampleRate * 0.07);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.14));
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 1150 * pitch, Q: 2.4 });
  source.connect(filter).connect(new GainNode(ctx, { gain: volume * 2 })).connect(ctx.destination);
  source.start();
}

export function buzz(ms) {
  if (on && touched()) navigator.vibrate?.(ms);
}
