// Pose l'éperon du château-cité (eperon.mjs) dans le relief, et le sentier qui monte à la falaise d'en face (23/12/2026).
//
//   node_modules/.bin/vite-node scripts/monde/poser-eperon.mjs            écrit terrain.json et sentiers.json (recharger la page)
//   ESSAI=1 …                                                             calcule et mesure sans rien écrire
//   ANNULER=1 …                                                           remet le relief d'avant (remettre aussi la pose du
//                                                                         château dans archipel.js : haut 50, chute 30, rampe)
//
// Tout part de la sauvegarde. Si le relief ou les sentiers ont été retouchés depuis, le script s'arrête sans rien écrire.
import fs from 'node:fs';
import { hauteur, REGION, CENTRE, PAS } from './eperon.mjs';
import { tracer, adoucir, entailler } from '../../src/world/chemins/traceur.js';
import { CARREAU, cleDe, lireCouche, versJSON, formaterCouche, empreinte, poserCarreaux } from '../../src/world/edition/couche.js';
import { eauSous, solEaux } from '../../src/world/edition/eaux.js';
import { buildPlan } from '../../src/world/islands/gen/plan.js';
import { bilinear } from '../../src/world/islands/gen/grid.js';
import { ARCHIPEL } from '../../src/world/archipel.js';

const TERRAIN = 'src/world/terrain.json';
const SENTIERS = 'src/world/sentiers.json';
const DOSSIER = 'docs/atelier-monde/sauvegardes/2026-12-23-avant-chateau-cite';
const TRACE = `${DOSSIER}/dernier-eperon.json`;
const lireTexte = (f) => fs.readFileSync(f, 'utf8');
const couche = (f) => lireCouche(JSON.parse(lireTexte(f)));

async function prevenirServeur() {
  try {
    const r = await fetch('http://localhost:5174/__terrain', { method: 'POST', body: lireTexte(TERRAIN) });
    console.log('serveur du jeu :', await r.text());
  } catch {
    console.log('serveur du jeu éteint : rien à prévenir');
  }
}

const c = couche(`${DOSSIER}/terrain.json`);
const trace = fs.existsSync(TRACE) ? JSON.parse(lireTexte(TRACE)) : {};
const intact = [empreinte(c), trace.relief].includes(empreinte(couche(TERRAIN))) && [lireTexte(`${DOSSIER}/sentiers.json`), trace.sentiers].includes(lireTexte(SENTIERS));
if (!process.env.ESSAI && !intact) {
  console.error('Relief ou sentiers retouchés depuis la dernière pose : rien n’est écrit.');
  process.exit(1);
}
if (process.env.ANNULER) {
  fs.copyFileSync(`${DOSSIER}/terrain.json`, TERRAIN);
  fs.copyFileSync(`${DOSSIER}/sentiers.json`, SENTIERS);
  await prevenirServeur();
  console.log('relief d’avant remis');
  process.exit(0);
}

// ---------------------------------------------------------------- sol d'avant : ni château, ni eaux (creusées ensuite par le jeu)
const { eaux } = c;
c.eaux = [];
const ile = ARCHIPEL.islands.find((d) => d.poses?.some((p) => p.t === 'chateau_fondations'));
const plan = buildPlan({ ...ile, poses: ile.poses.filter((p) => p.t !== 'chateau_fondations') }, c);
c.eaux = eaux;
const sol = (x, z) => bilinear(plan.H, plan.n, (x - ile.x + plan.ext) / plan.s, (z - ile.z + plan.ext) / plan.s);
const [x0, z0, x1, z1] = REGION;
const w = (x1 - x0) / PAS + 1;
const h = (z1 - z0) / PAS + 1;
const en = (k) => [x0 + (k % w) * PAS, z0 + Math.floor(k / w) * PAS];
const A = Float32Array.from({ length: w * h }, (_, k) => sol(...en(k)));
const rive = (x, z) => (eauSous(eaux, x, z, 5) ? 0 : eauSous(eaux, x, z, 9) ? 0.35 : eauSous(eaux, x, z, 14) ? 0.7 : 1);
const H = A.map((y, k) => {
  const [x, z] = en(k);
  const bord = Math.min(x - x0, x1 - x, z - z0, z1 - z);
  return y + (hauteur(x, z, y, rive(x, z)) - y) * Math.min(1, bord / 60);
});
const lire = (x, z) => {
  const [fi, fj] = [Math.max(0, Math.min(w - 1.001, (x - x0) / PAS)), Math.max(0, Math.min(h - 1.001, (z - z0) / PAS))];
  const [i, j] = [Math.floor(fi), Math.floor(fj)];
  const [u, v, k] = [fi - i, fj - j, j * w + i];
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v;
};

// ---------------------------------------------------------------- sentier : du lac au bout du grand pont, face au château
const rel = (u, v) => [CENTRE[0] + u, CENTRE[1] - v];
const TETE = rel(334, 14);
const DEPART = [-200, -1300];
const loinVille = (x, z) => Math.max(Math.abs(x - CENTRE[0]) - 196, Math.abs(z - CENTRE[1]) - 140) > 0;
// hors du vallon que chaque rivière creuse en jeu, à 8 m près
const vallon = Uint8Array.from(H, (y, k) => (solEaux(eaux, ...en(k), y) < y - 0.3 ? 1 : 0));
const creuse = (x, z) => [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].some(([a, b]) => vallon[Math.round((z + b - z0) / PAS) * w + Math.round((x + a - x0) / PAS)]);
const interdit = (x, z) => lire(x, z) < 0.8 || !!eauSous(eaux, x, z, 10) || !loinVille(x, z) || creuse(x, z);
const ligne = tracer(DEPART, TETE, { sol: lire, boite: [x0 + 20, z0 + 20, x1 - 20, z1 - 20], interdit, pente: 0.18 });
if (!ligne) throw new Error('sentier : aucun passage');
const pts = adoucir(ligne, lire, { max: 0.34 });
const taille = Math.max(...pts.map(([x, z, y]) => Math.abs(lire(x, z) - y)));
const grille = { w, h, s: PAS, x0, z0 };
const libre = (k) => loinVille(...en(k));
entailler(H, grille, [pts], { libre });
const fin = pts.at(-1);
for (let k = 0; k < H.length; k++) {
  const [x, z] = en(k);
  const d = Math.hypot(x - fin[0], z - fin[1]);
  if (d < 22 && libre(k)) H[k] = Math.max(fin[2] - 1.2 * Math.max(0, d - 9), Math.min(fin[2] + 1.6 * Math.max(0, d - 9), H[k]));
}
entailler(H, grille, [pts], { libre });
const centi = (v) => Math.round(v * 100) / 100;
const sentier = { id: 'chateau', nom: 'Sentier du Château', vers: 'Le Belvédère du Château', l: 2.2, belvederes: [{ nom: 'Le Belvédère du Château', x: centi(fin[0]), z: centi(fin[1]), y: centi(fin[2]) }], pts: pts.flat().map(centi) };
const long = pts.slice(1).reduce((l, p, k) => l + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0);
console.log(`sentier : ${long.toFixed(0)} m, de ${pts[0][2].toFixed(0)} à ${fin[2].toFixed(0)} m d'altitude, plus grande entaille ${taille.toFixed(1)} m`);
console.log('  passe par', pts.filter((_, k) => k % Math.ceil(pts.length / 12) === 0).map(([x, z, y]) => `${x.toFixed(0)},${z.toFixed(0)} (${y.toFixed(0)})`).join(' '));

// ---------------------------------------------------------------- écriture dans la couche
const carreaux = new Map();
let [change, bas, haut] = [0, 0, 0];
for (let k = 0; k < H.length; k++) {
  const e = H[k] - A[k];
  if (Math.abs(e) < 0.02) continue;
  const [gi, gj] = [x0 / PAS + (k % w), z0 / PAS + Math.floor(k / w)];
  const [ti, tj] = [Math.floor(gi / CARREAU), Math.floor(gj / CARREAU)];
  const cle = cleDe(ti, tj);
  if (!carreaux.has(cle)) carreaux.set(cle, (c.carreaux.get(cle) || new Float32Array(CARREAU * CARREAU)).slice());
  const t = carreaux.get(cle);
  const q = (gj - tj * CARREAU) * CARREAU + gi - ti * CARREAU;
  t[q] = centi(t[q] + e);
  [bas, haut] = [Math.min(bas, e), Math.max(haut, e)];
  change++;
}
poserCarreaux(c, [...carreaux]);
c.version++;
console.log(`${change} nœuds changés, de ${bas.toFixed(0)} à +${haut.toFixed(0)} m`);

// relu tel que le jeu le verra : avec les eaux
let [pire, noyes] = [0, 0];
for (const e of eaux) for (const p of e.pts || []) {
  if (p[0] < x0 || p[0] > x1 || p[1] < z0 || p[1] > z1) continue;
  const y = solEaux(eaux, p[0], p[1], lire(p[0], p[1]));
  if (y > p[2]) noyes++;
  pire = Math.max(pire, lire(p[0], p[1]) - p[2]);
}
console.log(`rivières : plus grande hauteur de sol au-dessus de l'eau ${pire.toFixed(0)} m avant creusement, ${noyes} points à sec`);
if (process.env.RELIEF) fs.writeFileSync(process.env.RELIEF, Buffer.concat([Buffer.from(Float32Array.from([w, h]).buffer), Buffer.from(A.buffer), Buffer.from(Float32Array.from(H, (y, k) => solEaux(eaux, ...en(k), y)).buffer), Buffer.from(Float32Array.from([pts.length, ...pts.flat()]).buffer)]));
if (!process.env.ESSAI) {
  const texte = formaterCouche(versJSON(c));
  lireCouche(JSON.parse(texte)); // relu : fichier valide, ou arrêt ici
  const avant = lireTexte(`${DOSSIER}/sentiers.json`);
  const derniere = avant.lastIndexOf('}\n  ],\n  "massifs"');
  if (derniere < 0) throw new Error('sentiers.json : forme inattendue');
  const neuf = `${avant.slice(0, derniere + 1)},\n    ${JSON.stringify(sentier)}${avant.slice(derniere + 1)}`;
  if (JSON.parse(neuf).sentiers.length !== JSON.parse(avant).sentiers.length + 1) throw new Error('sentiers.json : ajout manqué');
  fs.writeFileSync(TERRAIN, texte);
  fs.writeFileSync(SENTIERS, neuf);
  fs.writeFileSync(TRACE, JSON.stringify({ relief: empreinte(c), sentiers: neuf }));
  await prevenirServeur();
  console.log('écrit', TERRAIN, 'et', SENTIERS);
}
