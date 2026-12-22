// Pose les cours d'eau et les lacs du monde : npx vite-node scripts/monde/construire-rivieres.mjs -- [--ecrire] [--cotes]
// Lit src/world/terrain.json tel qu'il est (relief, terres et eaux posées à la main gardés), remplace seulement ses
// propres eaux (riv-…, lac-…, exutoire-…), et écrit le fichier. Environ une minute.
//   --cotes : une seule fois, au premier passage (22/12/2026) : rives du grand fleuve rendues irrégulières, îlots.
// Avant : docs/atelier-monde/sauvegardes/2026-12-22-avant-rivieres/. Contrôles : tests/rivieres.test.js
import fs from 'node:fs';
import { tracerTout } from './rivieres.mjs';
import { gene, pluie, LACS } from './lieux-rivieres.mjs';
import { lireCouche, versJSON, formaterCouche } from '../../src/world/edition/couche.js';
import { CARREAU_T, PAS_T, LOIN, PROFOND, AUTO, natureDe } from '../../src/world/edition/terres.js';
import * as EAUX from '../../src/world/edition/eaux.js';
import { creerEau } from '../../src/world/edition/eauxDonnees.js';
import { buildPlan, buildPlanMer } from '../../src/world/islands/gen/plan.js';
import { sectionsMer } from '../../src/world/islands/gen/mer.js';
import { ARCHIPEL } from '../../src/world/archipel.js';
import { AXE } from '../../src/world/fleuve/navires.js';
import { PORT } from '../../src/world/depart.js';
import { makeNoise, fbm } from '../../src/core/noise.js';

const FICHIER = new URL('../../src/world/terrain.json', import.meta.url);
const ecrire = process.argv.includes('--ecrire');
export const BOITE = [-3200, -3500, 3300, 1500];
const [X0, Z0, X1, Z1] = BOITE;
const w = (X1 - X0) / 4 + 1;
const h = (Z1 - Z0) / 4 + 1;

const json = JSON.parse(fs.readFileSync(FICHIER, 'utf8'));
const aNous = (e) => /^(riv|lac|exutoire)-/.test(e.id);
const gardees = (json.eaux || []).filter((e) => !aNous(e));
const c = lireCouche({ ...json, eaux: gardees });

if (process.argv.includes('--cotes')) cotes();
const { H, lacs } = relief();
const sol = (x, z) => {
  const i = Math.max(0, Math.min(w - 1.001, (x - X0) / 4));
  const j = Math.max(0, Math.min(h - 1.001, (z - Z0) / 4));
  const a = Math.floor(i);
  const b = Math.floor(j);
  const u = i - a;
  const v = j - b;
  const k = b * w + a;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v;
};
const eauxLa = (x, z) => lacs.get(Math.round((z - Z0) / 4) * w + Math.round((x - X0) / 4)) || 0;
const { eaux, rapport } = tracerTout({ boite: BOITE, sol, gene, pluie, lacs: LACS, eauxLa }, { ...EAUX, creerEau });
const long = eaux.filter((e) => e.t === 'cours').reduce((s, e) => s + EAUX.traceCours(e).long, 0);
console.log(eaux.filter((e) => e.t === 'cours').length, 'cours d’eau,', (long / 1000).toFixed(1), 'km ;', LACS.length, 'lacs');
for (const r of rapport) if (r.gorge > 25) console.log('gorge profonde', JSON.stringify(r));

// ce que l'eau change sous les lieux et les sentiers
const lire = (f) => JSON.parse(fs.readFileSync(new URL(`../../src/world/${f}`, import.meta.url)));
for (const p of lire('poses.json').poses) {
  const d = EAUX.solEaux(eaux, p.x, p.z, sol(p.x, p.z)) - sol(p.x, p.z);
  if (Math.abs(d) > 0.1) console.log('sol changé sous', p.modele, Math.round(p.x), Math.round(p.z), d.toFixed(2));
}
for (const s of lire('sentiers.json').sentiers) {
  let dans = 0;
  for (let k = 0; k < s.pts.length; k += 3) {
    const n = EAUX.niveauEaux(eaux, s.pts[k], s.pts[k + 1]);
    if (n > 0 && !dans++) {
      // gué sur le cours traversé
      const q = eaux.indexOf(EAUX.eauSous(eaux, s.pts[k], s.pts[k + 1]));
      if (q >= 0 && eaux[q].t === 'cours') eaux[q] = creerEau({ ...eaux[q], gues: [...(eaux[q].gues || []), [s.pts[k], s.pts[k + 1]]] });
      console.log('sentier', s.id, 'traverse l’eau en', Math.round(s.pts[k]), Math.round(s.pts[k + 1]), 'sol du sentier', s.pts[k + 2], 'eau', n.toFixed(2));
    }
    if (!n) dans = 0;
  }
}

if (ecrire) {
  c.eaux = [...gardees, ...eaux];
  c.version++;
  const texte = formaterCouche(versJSON(c));
  lireCouche(JSON.parse(texte)); // relu : fichier valide, ou arrêt ici
  fs.writeFileSync(FICHIER, texte);
  console.log('écrit', Math.round(texte.length / 1024), 'Ko');
  // serveurs de jeu ouverts : chacun garde terrain.json en mémoire (vite.config.js)
  for (const port of [5174, 5176]) try {
    const r = await fetch(`http://localhost:${port}/__terrain`, { method: 'POST', body: texte });
    console.log(`serveur de jeu ${port} :`, r.ok ? 'à jour, recharger la page' : await r.text());
  } catch {
    console.log(`serveur de jeu ${port} fermé`);
  }
}

// relief du monde au pas de 4 m (le sol le plus haut gagne) et niveau des lacs d'origine des îles
function relief() {
  const H = new Float32Array(w * h).fill(-16);
  const lacs = new Map();
  const poser = (p, cx, cz) => {
    const i0 = Math.round((cx - p.ext - X0) / 4);
    const j0 = Math.round((cz - p.ext - Z0) / 4);
    for (let j = Math.max(0, -j0); j < p.n && j0 + j < h; j++) for (let i = Math.max(0, -i0); i < p.n && i0 + i < w; i++) {
      const k = (j0 + j) * w + i0 + i;
      H[k] = Math.max(H[k], p.H[j * p.n + i]);
    }
    for (const L of p.lakes || []) for (const q of L.cells) lacs.set((j0 + Math.floor(q / p.n)) * w + i0 + (q % p.n), L.level);
  };
  for (const d of ARCHIPEL.islands) poser(buildPlan(d, c), d.x, d.z);
  for (const d of sectionsMer(c)) if (d.x + 260 > X0 && d.x - 260 < X1 && d.z + 260 > Z0 && d.z - 260 < Z1) poser(buildPlanMer(d, c), d.x, d.z);
  return { H, lacs };
}

// Rives des terres gagnées sur la mer (edition/terres.js) : anses et pointes au lieu de lignes de canal, et quelques îlots
// allongés dans les bras larges, hors de la route des navires et du port
function cotes() {
  const nz = makeNoise(0xc07e);
  const N = [];
  for (const [cle, t] of c.terres) {
    const [ti, tj] = cle.split(',').map(Number);
    for (let k = 0; k < t.d.length; k++) N.push([t, k, (ti * CARREAU_T + (k % CARREAU_T)) * PAS_T, (tj * CARREAU_T + Math.floor(k / CARREAU_T)) * PAS_T]);
  }
  const route = (x, z) => {
    let d = Infinity;
    for (let k = 1; k < AXE.length; k++) {
      const [a, b] = [AXE[k - 1], AXE[k]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
    }
    return d;
  };
  for (const [t, k, x, z] of N) {
    const d = t.d[k] / 10;
    if (d <= LOIN || Math.abs(d) > 130 || gene(x, z) > 0.5) continue;
    let v = 52 * fbm(nz, x / 260, z / 260, 2) + 22 * fbm(nz, x / 95 + 9, z / 95, 2);
    if (route(x, z) < 150) v = Math.min(v, 6);
    t.d[k] = Math.round(10 * Math.max(LOIN, Math.min(PROFOND, d + Math.max(-34, Math.min(34, v)) * (1 - (Math.abs(d) / 130) ** 2))));
  }
  // îlots : au milieu d'un bras, un peu de côté
  const { H } = relief();
  const vaste = (x, z) => {
    let r = 0;
    for (; r < 200; r += 8) for (let a = 0; a < 16; a++) {
      const i = Math.round((x + r * Math.cos(a * 0.3927) - X0) / 4);
      const j = Math.round((z + r * Math.sin(a * 0.3927) - Z0) / 4);
      if (i < 0 || j < 0 || i >= w || j >= h || H[j * w + i] > -1.2) return r;
    }
    return r;
  };
  const poses = [];
  for (let z = Z0 + 200; z < 1150; z += 48) for (let x = -2950; x < 3150; x += 48) {
    const r = vaste(x, z);
    if (r < 72 || r > 128 || route(x, z) < 190 || Math.hypot(x - PORT.x, z - PORT.z) < 320) continue;
    if (nz(x / 40, z / 40) < 0.62 || poses.some(([a, b]) => Math.hypot(a - x, b - z) < 420)) continue;
    // sens du bras : la direction où l'eau va le plus loin
    let cap = 0;
    let loin = 0;
    for (let a = 0; a < 16; a++) {
      let u = 0;
      while (u < 400 && [1, -1].every((s) => (H[Math.round((z + s * u * Math.sin(a * 0.19635) - Z0) / 4) * w + Math.round((x + s * u * Math.cos(a * 0.19635) - X0) / 4)] ?? 0) < -1)) u += 12;
      if (u > loin) [loin, cap] = [u, a * 0.19635];
    }
    poses.push([x, z, cap, r]);
  }
  for (const [x, z, cap, r] of poses) {
    const [cs, sn] = [Math.cos(cap), Math.sin(cap)];
    const large = 17 + r * 0.12;
    const [ox, oz] = [x - sn * r * 0.22, z + cs * r * 0.22];
    const lon = 2.3;
    for (let gj = Math.floor((oz - 260) / PAS_T); gj <= (oz + 260) / PAS_T; gj++) for (let gi = Math.floor((ox - 260) / PAS_T); gi <= (ox + 260) / PAS_T; gi++) {
      const px = gi * PAS_T - ox;
      const pz = gj * PAS_T - oz;
      const u = (px * cs + pz * sn) / lon;
      const v = pz * cs - px * sn + 7 * Math.sin((px * cs + pz * sn) / 34);
      const d = large - Math.hypot(u, v);
      if (d <= -70) continue;
      const [ti, tj] = [Math.floor(gi / CARREAU_T), Math.floor(gj / CARREAU_T)];
      const cle = `${ti},${tj}`;
      if (!c.terres.has(cle)) c.terres.set(cle, { d: new Int16Array(CARREAU_T * CARREAU_T).fill(LOIN * 10), n: new Uint8Array(CARREAU_T * CARREAU_T).fill(AUTO) });
      const t = c.terres.get(cle);
      const k = (gj - tj * CARREAU_T) * CARREAU_T + gi - ti * CARREAU_T;
      if (d * 10 <= t.d[k]) continue;
      t.d[k] = Math.round(d * 10);
      if (t.n[k] === AUTO) t.n[k] = natureDe(0, 3);
    }
  }
  c.version++;
  console.log(poses.length, 'îlots :', poses.map(([x, z]) => `${x},${z}`).join(' '));
}
