// Construit le terrain du fleuve et ses montagnes : npx vite-node scripts/monde/construire.mjs -- [--ecrire] [terrain de départ]
// Lit le terrain d'origine (sauvegarde du 22/12/2026 par défaut), sculpte les massifs, trace les sentiers, puis écrit
// src/world/terrain.json, src/world/sentiers.json et la hauteur des poses posées à la main (poses.json).
// Sans --ecrire : mesures seulement.
import fs from 'node:fs';
import { base } from './base.mjs';
import { sculpter } from './massifs.mjs';
import { tousLesSentiers, ouvrirCreux } from './tracer.mjs';
import { REGION, MASSIFS } from './fleuve.mjs';
import { lireCouche, versJSON, formaterCouche, poserCarreaux, CARREAU } from '../../src/world/edition/couche.js';
import { buildPlan, buildPlanMer } from '../../src/world/islands/gen/plan.js';
import { sectionsMer } from '../../src/world/islands/gen/mer.js';
import { bilinear } from '../../src/world/islands/gen/grid.js';
import { ARCHIPEL } from '../../src/world/archipel.js';

const R = new URL('../../', import.meta.url).pathname.replace(/%20/g, ' ');
const args = process.argv.slice(2);
const ecrire = args.includes('--ecrire');
const depart = args.find((a) => a.endsWith('.json')) || `${R}docs/atelier-monde/sauvegardes/2026-12-22-avant-montagnes/terrain.json`;
const origine = JSON.parse(fs.readFileSync(depart, 'utf8'));

const { c, B, M, w, h } = base(origine);
const { H } = sculpter({ B, M, w, h });
const sentiers = tousLesSentiers({ H, B, M, w, h });
console.log('creux comblés :', ouvrirCreux(H, w, h, sentiers), 'cases');

// relief : décalages de la couche (cases laissées au pinceau), au centimètre
const [x0, z0] = REGION;
const carreaux = new Map();
let haut = 0;
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
  const k = j * w + i;
  haut = Math.max(haut, H[k]);
  const v = M[k] === 255 ? Math.round((H[k] - B[k]) * 100) / 100 : 0;
  if (Math.abs(v) < 0.02) continue;
  const gi = x0 / 4 + i;
  const gj = z0 / 4 + j;
  const ti = Math.floor(gi / CARREAU);
  const tj = Math.floor(gj / CARREAU);
  const cle = `${ti},${tj}`;
  if (!carreaux.has(cle)) carreaux.set(cle, new Float32Array(CARREAU * CARREAU));
  carreaux.get(cle)[(gj - tj * CARREAU) * CARREAU + gi - ti * CARREAU] = Math.max(-300, Math.min(600, v));
}
poserCarreaux(c, carreaux);

// hauteur du sol en des points, pour une couche
function sols(couche, points) {
  const out = points.map(() => -Infinity);
  const lire = (p, cx, cz, demi) => points.forEach(({ x, z }, q) => {
    if (Math.abs(x - cx) > demi || Math.abs(z - cz) > demi) return;
    out[q] = Math.max(out[q], bilinear(p.H, p.n, (x - cx + p.ext) / p.s, (z - cz + p.ext) / p.s));
  });
  for (const d of ARCHIPEL.islands) if (points.some(({ x, z }) => Math.hypot(x - d.x, z - d.z) < d.r * 1.3)) {
    const p = buildPlan(d, couche);
    lire(p, d.x, d.z, p.ext - 4);
  }
  for (const d of sectionsMer(couche)) if (points.some(({ x, z }) => Math.abs(x - d.x) <= 256 && Math.abs(z - d.z) <= 256)) lire(buildPlanMer(d, couche), d.x, d.z, 256);
  return out;
}
const poses = JSON.parse(fs.readFileSync(`${R}src/world/poses.json`, 'utf8'));
const avant = sols(lireCouche(origine), poses.poses);
const apres = sols(c, poses.poses);
poses.poses.forEach((p, q) => {
  // sol inchangé, ou pose déjà au niveau du nouveau sol : rien à faire (un léger enfoncement voulu est gardé)
  if (!Number.isFinite(apres[q]) || apres[q] < 0 || Math.abs(apres[q] - avant[q]) < 0.05 || Math.abs(p.y - apres[q]) < 0.6) return;
  const y = Math.round(apres[q] * 100) / 100;
  console.log('pose', p.modele, Math.round(p.x), Math.round(p.z), p.y, '→', y);
  p.y = y;
});

const cm = (v) => Math.round(v * 100) / 100;
const fichier = {
  version: 1,
  sentiers: sentiers.map((s) => ({ id: s.id, nom: s.nom, vers: s.vers, l: s.l, belvederes: s.belvederes.map((b) => ({ nom: b.nom, x: cm(b.x), z: cm(b.z), y: cm(b.y) })), pts: s.pts.flat().map(cm) })),
  massifs: MASSIFS.map(({ id, nom, contour }) => ({ id, nom, contour })),
};
const ligne = (nom, l) => `  "${nom}": [\n${l.map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]`;
const texte = `{\n  "version": 1,\n${ligne('sentiers', fichier.sentiers)},\n${ligne('massifs', fichier.massifs)}\n}\n`;
console.log('sommet', Math.round(haut), 'm ;', carreaux.size, 'carreaux ;', sentiers.length, 'sentiers,', Math.round(sentiers.reduce((l, s) => l + s.pts.length * 4, 0)), 'm');
if (ecrire) {
  fs.writeFileSync(`${R}src/world/terrain.json`, formaterCouche(versJSON(c)));
  fs.writeFileSync(`${R}src/world/sentiers.json`, texte);
  fs.writeFileSync(`${R}src/world/poses.json`, `${JSON.stringify(poses, null, 2)}\n`);
  // serveur de jeu ouvert : il garde terrain.json en mémoire tant qu'on n'écrit pas par sa route (vite.config.js)
  try {
    const r = await fetch('http://localhost:5174/__terrain', { method: 'POST', body: formaterCouche(versJSON(c)) });
    console.log('écrit ; serveur de jeu :', r.ok ? 'à jour, recharger la page' : await r.text());
  } catch {
    console.log('écrit ; serveur de jeu fermé');
  }
}
