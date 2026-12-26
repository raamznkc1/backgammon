// Bütün dokular kodla çizilir; indirilecek resim yok.
import { CanvasTexture, SRGBColorSpace, RepeatWrapping } from './vendor/three.module.min.js';

const PEARL = '#efe4cc', BRASS = '#c9973f';

function canvas(w, h, draw) {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  draw(el.getContext('2d'), w, h);
  const texture = new CanvasTexture(el);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function grain(g, w, h, base, dark, light, vertical = false) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const length = vertical ? h : w, across = vertical ? w : h;
  g.save();
  if (vertical) g.transform(0, 1, 1, 0, 0, 0);
  for (let i = 0; i < across * 0.9; i++) {
    const y = Math.random() * across, sway = 2 + Math.random() * 7, phase = Math.random() * 6;
    g.strokeStyle = Math.random() < 0.65 ? dark : light;
    g.globalAlpha = 0.04 + Math.random() * 0.13;
    g.lineWidth = 0.5 + Math.random() * 2;
    g.beginPath();
    for (let x = 0; x <= length; x += 24) g.lineTo(x, y + Math.sin(x / 190 + phase) * sway);
    g.stroke();
  }
  g.restore();
}

export const wood = (vertical) => canvas(512, 512, (g, w, h) => grain(g, w, h, '#54291a', '#1f0c06', '#9a5a36', vertical));

function poly(g, points, fill, stroke, width = 2) {
  g.beginPath();
  points.forEach(([x, y]) => g.lineTo(x, y));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); }
}
const diamond = (g, x, y, rx, ry, fill) => poly(g, [[x, y - ry], [x + rx, y], [x, y + ry], [x - rx, y]], fill);

// Sekiz kollu Selçuklu yıldızı.
function star(g, x, y, r, fill, stroke, width) {
  const points = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8, d = i % 2 ? r * 0.765 : r;
    points.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
  }
  poly(g, points, fill, stroke, width);
}

// Tahtanın bir yarısı: 6 hane genişliğinde.
export function field(depth, triangle, flip) {
  const U = 128;
  return canvas(6 * U, Math.round(depth * U), (g, w, h) => {
    grain(g, w, h, '#cf9f62', '#8a5426', '#f0cf98', true);
    for (let col = 0; col < 6; col++) {
      for (const top of [true, false]) {
        const x = col * U, base = top ? 0 : h, dir = top ? 1 : -1;
        const red = (col % 2 === 0) === (top !== flip);
        const tri = (inset, tip) => [[x + inset, base], [x + U - inset, base], [x + U / 2, base + dir * (triangle * U - tip)]];
        poly(g, tri(5, 0), red ? '#87251f' : '#12545a', BRASS, 5);
        poly(g, tri(25, 120), null, red ? '#c0634f' : '#4c9391', 2.5);
        diamond(g, x + U / 2, base + dir * (triangle * U + 17), 6, 13, PEARL);
      }
    }
    const cx = w / 2, cy = h / 2;
    star(g, cx, cy, 128, '#12545a', BRASS, 6);
    star(g, cx, cy, 98, '#cf9f62', BRASS, 3);
    star(g, cx, cy, 76, '#87251f', BRASS, 3);
    for (let i = 0; i < 8; i++) {
      g.save();
      g.translate(cx, cy);
      g.rotate((i * Math.PI) / 4);
      diamond(g, 0, -42, 9, 22, PEARL);
      g.restore();
    }
    star(g, cx, cy, 17, BRASS);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) diamond(g, cx + side * (165 + i * 48), cy, i % 2 ? 7 : 15, i % 2 ? 7 : 15, i % 2 ? BRASS : PEARL);
  });
}

// Çerçevedeki sedef kakma şeridi; uzunluğu boyunca tekrar eder.
export const inlay = () => canvas(128, 64, (g) => {
  g.fillStyle = '#2a110a'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = BRASS; g.fillRect(0, 0, 128, 4); g.fillRect(0, 60, 128, 4);
  diamond(g, 32, 32, 27, 21, PEARL); diamond(g, 32, 32, 12, 9, '#87251f');
  diamond(g, 96, 32, 27, 21, '#ddcfb0'); diamond(g, 96, 32, 12, 9, '#12545a');
});

export const kilim = () => canvas(512, 512, (g) => {
  g.fillStyle = '#4b1210'; g.fillRect(0, 0, 512, 512);
  const steps = (x, y, r, fill) => {
    g.fillStyle = fill;
    for (let i = 0; i < 8; i++) {
      const half = (r * (8 - i)) / 8, t = (r / 8) * i;
      g.fillRect(x - half, y - t - r / 8, half * 2, r / 4);
      g.fillRect(x - half, y + t - r / 8, half * 2, r / 4);
    }
  };
  for (const x of [0, 256, 512]) for (const y of [0, 256, 512]) {
    steps(x, y, 112, '#0c2f33'); steps(x, y, 78, '#a8803f'); steps(x, y, 60, '#4b1210'); steps(x, y, 26, '#b9a888');
  }
  for (const x of [128, 384]) for (const y of [128, 384]) { steps(x, y, 60, '#1c0a08'); steps(x, y, 34, '#8a5a2a'); }
  g.globalAlpha = 0.2; g.fillStyle = '#000';
  for (let y = 0; y < 512; y += 4) g.fillRect(0, y, 512, 1.6);
});

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export const dieFace = (value, dark) => canvas(128, 128, (g) => {
  g.fillStyle = dark ? '#231f22' : '#f4e9d2'; g.fillRect(0, 0, 128, 128);
  for (const p of PIPS[value]) {
    g.fillStyle = dark ? '#f4e9d2' : value === 1 ? '#a3261c' : '#1d1719';
    g.beginPath();
    g.arc(32 + (p % 3) * 32, 32 + Math.floor(p / 3) * 32, value === 1 ? 17 : 12.5, 0, 7);
    g.fill();
  }
});
