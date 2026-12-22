// Relief des massifs du fleuve (fleuve.mjs) sur la région, à partir du terrain propre (base.mjs) : soulèvement et
// érosion au pas de 8 m, puis de 4 m ; sommets amenés à leur hauteur ; terrains plats des bâtiments. Module pur.
import { makeNoise, fbm } from '../../src/core/noise.js';
import { soulever, ebouler } from './erosion.mjs';
import { dansPolygone, rive } from './base.mjs';
import { MASSIFS, REPLATS, REGION } from './fleuve.mjs';

const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const agrandir = (a, w, h, W, H) => {
  const out = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = Math.min(w - 1.001, i / 2);
    const y = Math.min(h - 1.001, j / 2);
    const u = x - Math.floor(x);
    const v = y - Math.floor(y);
    const k = Math.floor(y) * w + Math.floor(x);
    out[j * W + i] = (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + w] * (1 - u) + a[k + w + 1] * u) * v;
  }
  return out;
};

// distance (m) à la case tenue la plus proche (deux balayages)
function distances(fixe, w, h, s) {
  const d = Float32Array.from(fixe, (f) => (f ? 0 : 1e6));
  const D = s * Math.SQRT2;
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i;
    d[k] = Math.min(d[k], d[k - 1] + s, d[k - w] + s, d[k - w - 1] + D, d[k - w + 1] + D);
  }
  for (let j = h - 2; j > 0; j--) for (let i = w - 2; i > 0; i--) {
    const k = j * w + i;
    d[k] = Math.min(d[k], d[k + 1] + s, d[k + w] + s, d[k + w + 1] + D, d[k + w - 1] + D);
  }
  return d;
}

export function sculpter({ B, M, w, h }) {
  const [x0, z0] = REGION;
  const n1 = makeNoise(0x5e11);
  const n2 = makeNoise(0x5e12);
  // soulèvement : fort sous les sommets, fondu vers le bord du contour, contour bruité (pas de pied rectiligne)
  const Us = new Float32Array(w * h);
  const bord = new Float32Array(w * h).fill(-1e3);
  const socle = new Float32Array(w * h);
  const fondu = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i * 4;
    const z = z0 + j * 4;
    const k = j * w + i;
    const jx = x + 46 * fbm(n1, x / 150, z / 150, 3);
    const jz = z + 46 * fbm(n1, x / 150 + 40, z / 150 - 9, 3);
    for (const m of MASSIFS) {
      const d = dansPolygone(m.contour, jx, jz);
      if (d > bord[k]) bord[k] = d;
      if (d <= 0) continue;
      socle[k] = Math.max(socle[k], m.socle * doux(25, m.fondu, d));
      fondu[k] = m.fondu;
      let p = 0.2;
      for (const [sx, sz, sh, r] of m.sommets) p = Math.max(p, 0.2 + (sh / 600) * Math.exp(-((jx - sx) ** 2 + (jz - sz) ** 2) / (r * r)));
      Us[k] = Math.max(Us[k], p * (0.25 * doux(0, 40, d) + 0.75 * doux(20, m.pied, d)) * (0.8 + 0.4 * fbm(n2, x / 60, z / 60, 3)));
    }
  }
  const fixe = new Uint8Array(w * h);
  for (let k = 0; k < fixe.length; k++) fixe[k] = bord[k] <= 0 || M[k] < 255 || (B[k] < 1.2 && (bord[k] < 60 || rive(x0 + (k % w) * 4, z0 + Math.floor(k / w) * 4) < 8)) ? 1 : 0;
  // 8 m
  const w2 = (w + 1) >> 1;
  const h2 = (h + 1) >> 1;
  const H2 = new Float32Array(w2 * h2);
  const U2 = new Float32Array(w2 * h2);
  const f2 = new Uint8Array(w2 * h2);
  for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) {
    const k = Math.min(h - 1, j * 2) * w + Math.min(w - 1, i * 2);
    H2[j * w2 + i] = B[k] + Us[k] * 6 * (0.5 + n1(i / 3, j / 3));
    U2[j * w2 + i] = Us[k] * 12;
    f2[j * w2 + i] = fixe[k];
    if (f2[j * w2 + i]) H2[j * w2 + i] = B[k];
  }
  soulever(H2, U2, f2, w2, h2, 8, { pas: 130, K: 0.3, m: 0.4, diffusion: 0.03 });
  const H = agrandir(H2, w2, h2, w, h);
  for (let k = 0; k < H.length; k++) if (fixe[k]) H[k] = B[k];
  const U4 = Us.map((v) => v * 12);
  soulever(H, U4, fixe, w, h, 4, { pas: 36, K: 0.3, m: 0.4, diffusion: 0.05 });
  // hauteurs voulues : rapport au sommet le plus proche, fondu entre sommets
  const but = MASSIFS.flatMap((m) => m.sommets);
  const eu = but.map(([sx, sz, sh, r]) => {
    let mx = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (Math.hypot(x0 + i * 4 - sx, z0 + j * 4 - sz) < r * 0.8) mx = Math.max(mx, H[j * w + i]);
    return sh / mx;
  });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (fixe[k]) continue;
    let sw = 0;
    let q = 0;
    for (let a = 0; a < but.length; a++) {
      const p = 1 / (1 + (Math.hypot(x0 + i * 4 - but[a][0], z0 + j * 4 - but[a][1]) / but[a][3]) ** 4);
      sw += p;
      q += p * eu[a];
    }
    H[k] = B[k] + Math.max(0, H[k] - B[k]) * (q / sw);
  }
  // aiguillettes et bancs de roche sur les parois hautes, puis éboulis
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i;
    if (fixe[k]) continue;
    const x = x0 + i * 4;
    const z = z0 + j * 4;
    H[k] += 9 * doux(60, 260, H[k] - B[k]) * (1 - Math.abs(fbm(n2, x / 34, z / 34, 3)) * 2.4);
  }
  // pied doux (prés et bois), parois de plus en plus raides vers les cimes ; pente changeante d'un pan à l'autre
  const talus = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    talus[k] = 0.45 + 0.95 * doux(12, 130, H[k] - B[k]) + 0.3 * doux(150, 350, H[k] - B[k]) + 0.4 * fbm(n1, (x0 + i * 4) / 80, (z0 + j * 4) / 80, 2);
  }
  ebouler(H, fixe, w, h, 4, talus);
  // socle : tout le massif porté plus haut vers son cœur, vallées comprises (cols et cirques perchés)
  const df = distances(fixe, w, h, 4);
  for (let k = 0; k < H.length; k++) if (!fixe[k]) H[k] += socle[k] * doux(4, fondu[k] * 0.8, df[k]);
  for (const [cx, cz, r, l] of REPLATS) {
    let y = 0;
    let n = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (Math.hypot(x0 + i * 4 - cx, z0 + j * 4 - cz) < r) {
      y += H[j * w + i];
      n++;
    }
    y /= n;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const d = Math.hypot(x0 + i * 4 - cx, z0 + j * 4 - cz);
      if (d < r + l && M[k] === 255) H[k] += (y - H[k]) * (1 - doux(r, r + l, d));
    }
  }
  return { H, fixe, bord, eu };
}
