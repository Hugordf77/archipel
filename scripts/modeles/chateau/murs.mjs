// Carte des murs du château-cité, calculée sur le dessin du jeu (src/world/cite/murs.js la lit).
//   node_modules/.bin/vite-node scripts/modeles/chateau/murs.mjs [dossier de cite.glb et cite.json] [sortie]
// Est un mur : ce qui passe entre 0,5 et 1,9 m au-dessus du sol où l'on marche, et tout ce qu'on ne peut pas atteindre à pied.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { CITE, ESCALIERS, PORTE, solCite, surEscalier } from '../../../src/world/cite/plan.js';
import { buildPlan } from '../../../src/world/islands/gen/plan.js';
import { bilinear } from '../../../src/world/islands/gen/grid.js';
import { ARCHIPEL } from '../../../src/world/archipel.js';

const [DE = 'public/modeles/cite', VERS = 'public/modeles/cite/murs.bin'] = process.argv.slice(2);
const FIN = 0.25; // m : maille du calcul ; la carte garde un point sur deux
const [U0, N0, U1, N1] = [-222, -136, 222, 168]; // u, et n = -v (vers le sud)
const W = Math.round((U1 - U0) / FIN) + 1;
const H = Math.round((N1 - N0) / FIN) + 1;
const SANS = /^(lierre|banniere|sols|arche|lanterne)/; // les ponts ont leurs propres obstacles

// ---------------------------------------------------------------- dessin
const glb = fs.readFileSync(`${DE}/cite.glb`);
const nj = glb.readUInt32LE(12);
const G = JSON.parse(glb.subarray(20, 20 + nj).toString());
const bin = glb.subarray(28 + nj);
const vue = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
const debut = (A) => (G.bufferViews[A.bufferView].byteOffset ?? 0) + (A.byteOffset ?? 0);
function indices(a) {
  const A = G.accessors[a];
  const [o, d] = [A.componentType === 5125 ? 4 : 2, debut(A)];
  return Uint32Array.from({ length: A.count }, (_, k) => (o === 4 ? vue.getUint32(d + 4 * k, true) : vue.getUint16(d + 2 * k, true)));
}
// positions sur 16 bits (KHR_mesh_quantization), remises en mètres par l'échelle et le décalage du nœud
function positions(a, { translation: T = [0, 0, 0], scale: S = [1, 1, 1] }) {
  const A = G.accessors[a];
  if (A.componentType !== 5122 || !A.normalized) throw new Error('positions : format inattendu');
  const pas = G.bufferViews[A.bufferView].byteStride ?? 6;
  return Float32Array.from({ length: A.count * 3 }, (_, k) => T[k % 3] + (S[k % 3] * vue.getInt16(debut(A) + Math.floor(k / 3) * pas + 2 * (k % 3), true)) / 32767);
}
const pieces = {};
for (const N of G.nodes) {
  const nom = N.name?.match(/^(.+)_0$/)?.[1];
  if (!nom || N.mesh === undefined) continue;
  if (N.rotation || N.matrix) throw new Error(`${N.name} : nœud tourné`);
  pieces[nom] = G.meshes[N.mesh].primitives.map((p) => ({ P: positions(p.attributes.POSITION, N), I: indices(p.indices) }));
}
const places = JSON.parse(fs.readFileSync(`${DE}/cite.json`, 'utf8'));

// ---------------------------------------------------------------- sols : cité, sinon relief
const ile = ARCHIPEL.islands.find((d) => d.poses?.some((p) => p.t === 'chateau_fondations'));
const plan = buildPlan(ile);
const sol = new Float32Array(W * H);
const ville = new Uint8Array(W * H);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const [u, n] = [U0 + i * FIN, N0 + j * FIN];
  const y = solCite(u, -n);
  ville[j * W + i] = y === null ? 0 : 1;
  sol[j * W + i] = y ?? bilinear(plan.H, plan.n, (CITE.x + u - ile.x + plan.ext) / plan.s, (CITE.z + n - ile.z + plan.ext) / plan.s);
}

// ---------------------------------------------------------------- triangles : pleins à hauteur d'homme, dessus
const plein = new Uint8Array(W * H);
const haut = new Float32Array(W * H).fill(-1);
function triangle(a, b, c) {
  const l = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]));
  const n = Math.max(1, Math.ceil(l / 0.17));
  for (let p = 0; p <= n; p++) for (let q = 0; q <= n - p; q++) {
    const [s, t] = [p / n, q / n];
    const r = 1 - s - t;
    const i = Math.round((a[0] * r + b[0] * s + c[0] * t - U0) / FIN);
    const j = Math.round((a[2] * r + b[2] * s + c[2] * t - N0) / FIN);
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    const y = a[1] * r + b[1] * s + c[1] * t;
    const k = j * W + i;
    if (y > haut[k]) haut[k] = y;
    if (y > sol[k] + 0.5 && y < sol[k] + 1.9) plein[k] = 1;
  }
}
for (const [nom, L] of Object.entries(places)) {
  if (SANS.test(nom)) continue;
  for (const [x, y, z, a, ex, ey, ez] of L) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (const { P, I } of pieces[nom]) {
      const M = [];
      for (let k = 0; k < P.length; k += 3) {
        const [px, pz] = [P[k] * ex, P[k + 2] * ez];
        M.push([x + px * c + pz * s, y + P[k + 1] * ey, z - px * s + pz * c]);
      }
      for (let k = 0; k < I.length; k += 3) triangle(M[I[k]], M[I[k + 1]], M[I[k + 2]]);
    }
  }
}

// ---------------------------------------------------------------- ce qu'on n'atteint pas à pied est plein
const vu = new Uint8Array(W * H);
const file = [];
const semer = (u, v) => file.push(Math.round((-v - N0) / FIN) * W + Math.round((u - U0) / FIN));
semer(PORTE.u - 4, PORTE.v);
for (let i = 0; i < W; i += 40) file.push(i, (H - 1) * W + i);
for (let j = 0; j < H; j += 40) file.push(j * W, j * W + W - 1);
while (file.length) {
  const k = file.pop();
  if (vu[k] || plein[k]) continue;
  vu[k] = 1;
  const i = k % W;
  for (const q of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) {
    // dans la cité, une marche de plus de 40 cm arrête
    if (q >= 0 && q < W * H && !vu[q] && ville[q] === ville[k] && (!ville[k] || Math.abs(sol[q] - sol[k]) < 0.4)) file.push(q);
  }
}
const mur = Uint8Array.from(vu, (x) => 1 - x);
const part = (y) => { let [a, n] = [0, 0]; for (let k = 0; k < W * H; k++) if (ville[k] && sol[k] === y) { n++; a += vu[k]; } return Math.round((100 * a) / n); };
console.log('part du sol où l\'on marche : ville', part(146), '%, palais', part(170), '%, donjon', part(194), '%');
for (const E of ESCALIERS) for (const s of [1, E.long / 2, E.long + 1]) {
  const [u, v] = surEscalier(E, s, 3.6);
  if (!vu[Math.round((-v - N0) / FIN) * W + Math.round((u - U0) / FIN)]) console.log('BLOQUÉ : escalier', E.nom, s);
}

// ---------------------------------------------------------------- distance signée (transformée exacte, colonnes puis lignes)
function distances(source) {
  const G2 = new Float32Array(W * H);
  const de = new Int32Array(W * H);
  for (let i = 0; i < W; i++) {
    let d = -1;
    for (let j = 0; j < H; j++) { if (source[j * W + i]) d = j; de[j * W + i] = d; }
    d = -1;
    for (let j = H - 1; j >= 0; j--) {
      if (source[j * W + i]) d = j;
      const e = de[j * W + i];
      if (d >= 0 && (e < 0 || d - j < j - e)) de[j * W + i] = d;
      G2[j * W + i] = de[j * W + i] < 0 ? 1e6 : (de[j * W + i] - j) ** 2;
    }
  }
  const D = new Float32Array(W * H);
  const pres = new Int32Array(W * H);
  const R = 56; // cases : au-delà de 14 m, la distance exacte ne sert plus
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let [m, q] = [R * R, -1];
    for (let e = 0; e * e < m; e++) for (const x of e ? [i - e, i + e] : [i]) {
      if (x < 0 || x >= W) continue;
      const v = G2[j * W + x] + e * e;
      if (v < m) [m, q] = [v, de[j * W + x] * W + x];
    }
    D[j * W + i] = Math.sqrt(m) * FIN;
    pres[j * W + i] = q;
  }
  return { D, pres };
}
const dehors = distances(mur);
const dans = distances(vu);
const w = (W + 1) >> 1;
const h = (H + 1) >> 1;
const d8 = new Int8Array(w * h);
const h16 = new Uint16Array(w * h);
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const k = 2 * j * W + 2 * i;
  const o = j * w + i;
  const e = mur[k] ? -(dans.D[k] - FIN / 2) : dehors.D[k] - FIN / 2;
  d8[o] = Math.max(-120, Math.min(120, Math.round(e * 10)));
  // dessus : au point même dans un mur, celui du mur le plus proche à côté
  const q = mur[k] ? k : dehors.pres[k];
  let y = 0;
  if (q >= 0) for (const p of [q, q - 1, q + 1, q - W, q + W]) y = Math.max(y, haut[p] ?? 0, sol[q]);
  h16[o] = Math.round(y * 100);
}
const tete = Int32Array.from([w, h, U0 * 100, N0 * 100, FIN * 200]);
const brut = Buffer.concat([Buffer.from(tete.buffer), Buffer.from(d8.buffer), Buffer.from(h16.buffer)]);
const gz = zlib.gzipSync(brut, { level: 9 });
fs.writeFileSync(VERS, gz);
console.log(`${w} × ${h} points, ${Math.round(gz.length / 1024)} Ko → ${VERS}`);
if (process.env.IMAGE) fs.writeFileSync(process.env.IMAGE, Buffer.concat([Buffer.from(Int32Array.from([W, H]).buffer), Buffer.from(vu), Buffer.from(Uint8Array.from(sol, (y, k) => (ville[k] ? y - 100 : 0)))]));
