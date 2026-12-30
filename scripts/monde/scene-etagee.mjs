// Scène étagée de la baie sud (23/12/2026) : trois plateaux en escalier et des îles sur trois distances, d'après l'image cible
// captures/references-realisme/cible-vue-de-haut.webp. Terre neuve en mer : le relief dessiné par l'utilisateur ne change pas.
//
//   node_modules/.bin/vite-node scripts/monde/scene-etagee.mjs            écrit src/world/terrain.json (recharger la page ensuite)
//   ANNULER=1 node_modules/.bin/vite-node scripts/monde/scene-etagee.mjs  remet le relief d'avant
//
// Tout part de la sauvegarde d'avant la scène. Si le relief a été retouché depuis à la main, le script s'arrête sans rien écrire.
// Le relief se retouche ensuite dans l'Atelier (K, outil 6 · Monde : Monter, Creuser, Lisser, Aplanir).
import fs from 'node:fs';
import { makeNoise, fbm } from '../../src/core/noise.js';
import { CARREAU, PAS, cleDe, lireCouche, versJSON, formaterCouche, empreinte, poserCarreaux } from '../../src/world/edition/couche.js';
import { peindreTerre, finirTerres, natureDe, AUTO, LOIN } from '../../src/world/edition/terres.js';
import { unirBoites } from '../../src/world/edition/couche.js';
import { contexteMer, hauteurMer, hauteurMerPinceau } from '../../src/world/islands/gen/mer.js';

const FICHIER = 'src/world/terrain.json';
const DOSSIER = 'docs/atelier-monde/sauvegardes/2026-12-23-avant-scene-etagee';
const AVANT = `${DOSSIER}/terrain.json`;
const TRACE = `${DOSSIER}/derniere-scene.txt`; // empreinte de la dernière scène écrite

// Sculpture : des masses [x, z, demi-longueur, demi-largeur, sens (rad)] réunies par étage ; dessus (m), du plus bas au plus haut.
const ETAGES = [
  { h: 34, masses: [[1010, 1325, 215, 120, 0.12], [830, 1385, 130, 78, -0.3], [1130, 1270, 110, 80, 0.4]] },
  { h: 72, masses: [[560, 1285, 215, 112, -0.08], [400, 1355, 125, 82, 0.45], [690, 1235, 90, 62, 0]] },
  { h: 110, masses: [[80, 1265, 220, 108, 0.1], [-95, 1320, 130, 84, -0.4], [190, 1195, 110, 60, 0.2]] },
  // avant-plan, au sud-est
  { h: 44, masses: [[1130, 1800, 125, 66, 0.25], [1040, 1770, 60, 44, -0.5]] },
  // île boisée du milieu, et sa butte
  { h: 24, masses: [[330, 1680, 140, 70, 0.2], [240, 1650, 70, 52, 0.9]] },
  { h: 52, masses: [[292, 1662, 48, 32, 0.5]] },
  // îles du lointain
  { h: 40, masses: [[-330, 1650, 130, 66, -0.25]] }, { h: 68, masses: [[-375, 1655, 60, 38, 0.2]] },
  { h: 56, masses: [[-520, 1420, 84, 52, 0.5]] },
];
// rochers en mer : [x, z, hauteur, rayon] ; chacun a sa pointe, son allonge et sa pente
const ROCHERS = [
  [905, 1590, 46, 34], [945, 1618, 22, 22], [870, 1612, 14, 15], [760, 1660, 30, 24], [782, 1680, 12, 14], [600, 1570, 58, 36], [640, 1594, 27, 22], [572, 1602, 15, 16],
  [70, 1560, 40, 30], [96, 1582, 16, 16], [-130, 1710, 56, 38], [-172, 1680, 27, 24], [830, 1800, 24, 24], [500, 1790, 20, 20], [-20, 1470, 26, 24], [1290, 1590, 18, 20],
];
// rampes du futur chemin : [x, z, hauteur], de la crique au sommet ; pente douce, talus de chaque côté
const RAMPES = [
  [[716, 1476, 2], [770, 1440, 9], [835, 1400, 24], [890, 1350, 34], [930, 1310, 35]],
  [[930, 1310, 35], [860, 1262, 42], [780, 1236, 55], [690, 1236, 70], [600, 1262, 73]],
  [[600, 1262, 73], [470, 1290, 73], [370, 1262, 82], [280, 1222, 97], [190, 1215, 110], [90, 1255, 112]],
];
const DEMI_RAMPE = 7;
// criques de sable : [x, z, rayon] de terre basse hors des falaises
const CRIQUES = [[712, 1462, 74], [250, 1735, 44], [1190, 1450, 52]];
const PRAIRIE = natureDe(0, 3);

const n1 = makeNoise(0x5ce1);
const n2 = makeNoise(0x5ce2);
const n3 = makeNoise(0x5ce3);
const doux = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// distance (m, positive dedans) au bord d'une ellipse
function dansMasse([mx, mz, a, b, rot], x, z) {
  const dx = x - mx;
  const dz = z - mz;
  const u = (dx * Math.cos(rot) + dz * Math.sin(rot)) / a;
  const v = (dz * Math.cos(rot) - dx * Math.sin(rot)) / b;
  const k = Math.hypot(u, v);
  const g = Math.hypot(u / a, v / b);
  return k < 1e-6 ? b : (k * (1 - k)) / g;
}
// bord découpé : caps et criques de 150 m, entailles de 50 m, arêtes de 18 m
function tordre(x, z) {
  return [
    x + 46 * fbm(n1, x / 170, z / 170, 2) + 17 * n2(x / 52, z / 52) + 5 * n3(x / 19, z / 19),
    z + 46 * fbm(n1, x / 170 + 40, z / 170 - 23, 2) + 17 * n2(x / 52 - 9, z / 52 + 31) + 5 * n3(x / 19 + 7, z / 19),
  ];
}
// profil d'une falaise de hauteur h à D mètres dans le bord : éboulis, paroi, corniche plus ou moins large, paroi, dessus
function falaise(D, h, x, z) {
  if (D <= -22) return -Infinity;
  const pied = h * 0.14 * doux(-22, 2, D);
  const part = 0.42 + 0.22 * n1(x / 130 + 5, z / 130);
  const large = Math.max(0, 22 * n2(x / 85 - 3, z / 85 + 8) + 5);
  const w = 7 + h * 0.13;
  const bas = part * doux(0, w, D);
  const haut = (1 - part) * doux(w + large, w * 2 + large, D);
  return pied + (h - h * 0.14) * (bas + haut);
}
function sculpter(x, z) {
  const [tx, tz] = tordre(x, z);
  let H = -Infinity;
  for (const E of ETAGES) {
    let D = -Infinity;
    for (const m of E.masses) D = Math.max(D, dansMasse(m, tx, tz));
    if (D <= -22) continue;
    // dessus vallonné, un peu relevé vers le nord (les montagnes)
    const vague = 5 * fbm(n1, x / 120 + 11, z / 120, 3) + 1.2 * n2(x / 34, z / 34);
    const f = falaise(D, E.h, x, z);
    H = Math.max(H, f + vague * doux(10, 60, D) * Math.min(1, E.h / 40));
  }
  for (const [rx, rz, h, r] of ROCHERS) {
    if (Math.abs(x - rx) > r * 1.8 || Math.abs(z - rz) > r * 1.8) continue;
    const a = n1(rx, rz) * Math.PI;
    const ex = 1 + 0.35 * n2(rx / 7, rz / 7);
    const dx = x - rx + 5 * n2(x / 15, z / 15);
    const dz = z - rz + 5 * n2(x / 15 + 9, z / 15);
    const u = (dx * Math.cos(a) + dz * Math.sin(a)) / (r * ex);
    const v = ((dz * Math.cos(a) - dx * Math.sin(a)) / r) * ex;
    const k = Math.hypot(u, v);
    if (k >= 1.25) continue;
    // pointe décentrée, épaule plus basse d'un côté
    const pointe = 1 - 0.42 * doux(-0.35, 0.75, u) + 0.2 * n3(x / 11, z / 11);
    H = Math.max(H, h * pointe * (1 - doux(0.25, 1.05, k)) + 3 * (1 - k));
  }
  // rampes : le sol suit la hauteur de la ligne, puis rejoint la roche par un talus
  let d2 = Infinity;
  let y = 0;
  for (const L of RAMPES) {
    for (let k = 1; k < L.length; k++) {
      const [ax, az, ay] = L[k - 1];
      const [bx, bz, by] = L[k];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      const d = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
      if (d < d2) [d2, y] = [d, ay + (by - ay) * t];
    }
  }
  const e = Math.max(0, d2 - DEMI_RAMPE + 2.5 * n2(x / 21, z / 21));
  if (e < 90) H = Math.max(y - e * 1.15 - e * e * 0.012, Math.min(H, y + e * 1.3 + e * e * 0.02));
  return H;
}

export function composer(c) {
  const avant = contexteMer(depart);
  const origine = new Map([...c.terres].map(([cle, t]) => [cle, { d: t.d.slice(), n: t.n.slice() }]));
  let boite = null;
  const peindre = (x, z, rayon) => (boite = unirBoites(boite, peindreTerre(c, { x, z, rayon, nature: PRAIRIE })));
  // la terre reste sous la roche : la falaise tombe dans l'eau, sauf aux criques
  for (const E of ETAGES) {
    for (const [x, z, a, b, rot] of E.masses) {
      const l = Math.max(0, a - b);
      const n = Math.max(1, Math.ceil(l / 45));
      for (let k = -n; k <= n; k++) peindre(x + (Math.cos(rot) * l * k) / n, z + (Math.sin(rot) * l * k) / n, Math.max(24, b * 0.78));
    }
  }
  for (const [x, z, r] of CRIQUES) peindre(x, z, r);
  finirTerres(c, boite);
  // la terre d'origine reste au décimètre près : finirTerres recalcule aussi les côtes voisines
  for (const [cle, t0] of origine) {
    const t = c.terres.get(cle);
    if (!t) {
      c.terres.set(cle, t0);
      continue;
    }
    for (let k = 0; k < t0.d.length; k++) {
      if (t0.d[k] <= LOIN * 10) continue;
      t.d[k] = t0.d[k] > 0 ? t0.d[k] : Math.max(t0.d[k], t.d[k]);
      if (t0.n[k] !== AUTO && t.d[k] === t0.d[k]) t.n[k] = t0.n[k];
    }
  }
  c.version++;
  // relief : décalage au pinceau, là où la sculpture dépasse le sol neuf ; jamais sur la terre d'avant
  const cm = contexteMer(c);
  const carreaux = new Map();
  for (let gj = Math.floor(1080 / PAS); gj <= 1900 / PAS; gj++) {
    for (let gi = Math.floor(-680 / PAS); gi <= 1380 / PAS; gi++) {
      const x = gi * PAS;
      const z = gj * PAS;
      const H = sculpter(x, z);
      if (H === -Infinity || hauteurMerPinceau(avant, x, z) > -0.2) continue;
      const h = hauteurMer(cm, x, z).h;
      if (H <= h) continue;
      const ti = Math.floor(gi / CARREAU);
      const tj = Math.floor(gj / CARREAU);
      const cle = cleDe(ti, tj);
      if (!carreaux.has(cle)) carreaux.set(cle, (c.carreaux.get(cle) || new Float32Array(CARREAU * CARREAU)).slice());
      carreaux.get(cle)[(gj - tj * CARREAU) * CARREAU + gi - ti * CARREAU] = Math.round((H - h) * 100) / 100;
    }
  }
  poserCarreaux(c, [...carreaux]);
  return c;
}

// le serveur du jeu garde terrain.json en mémoire : on repasse par sa route pour qu'il le relise au prochain rechargement
async function prevenirServeur() {
  try {
    const r = await fetch('http://localhost:5174/__terrain', { method: 'POST', body: fs.readFileSync(FICHIER) });
    console.log('serveur du jeu :', await r.text());
  } catch {
    console.log('serveur du jeu éteint : rien à prévenir');
  }
}
const lire = (f) => lireCouche(JSON.parse(fs.readFileSync(f, 'utf8')));
const depart = lire(AVANT);
const actuel = empreinte(lire(FICHIER));
const connues = [empreinte(depart), fs.existsSync(TRACE) ? fs.readFileSync(TRACE, 'utf8').trim() : null];
if (!connues.includes(actuel)) {
  console.error('Le relief a été retouché depuis la dernière scène : rien n’est écrit.');
  process.exit(1);
}
if (process.env.ANNULER) {
  fs.copyFileSync(AVANT, FICHIER);
  await prevenirServeur();
  console.log('relief d’avant remis');
  process.exit(0);
}
const c = composer(lire(AVANT));
// contrôle : le sol ne bouge que dans la baie
const [ca, cb] = [contexteMer(depart), contexteMer(c)];
let hors = 0;
let pire = 0;
const B = [Infinity, Infinity, -Infinity, -Infinity];
for (let z = 600; z <= 2300; z += 20) {
  for (let x = -1400; x <= 2000; x += 20) {
    const [a, b] = [hauteurMerPinceau(ca, x, z), hauteurMerPinceau(cb, x, z)];
    if (Math.abs(a - b) < 0.02) continue;
    if (a > 0) {
      hors++;
      pire = Math.max(pire, Math.abs(a - b));
      if (process.env.CARTE && hors < 12) console.log('changé', x, z, a.toFixed(2), b.toFixed(2));
    }
    B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], z); B[2] = Math.max(B[2], x); B[3] = Math.max(B[3], z);
  }
}
console.log('emprise de la scène', B, '; points de terre existante changés :', hors, ', écart le plus grand (m) :', pire.toFixed(2));
if (process.env.CARTE) {
  for (let z = 1050; z <= 1950; z += 30) {
    let l = String(z).padStart(5) + ' ';
    for (let x = -750; x <= 1500; x += 25) {
      const y = hauteurMerPinceau(cb, x, z);
      l += y < -8 ? '.' : y < 0 ? '~' : y < 20 ? '-' : y < 50 ? '1' : y < 100 ? '2' : '3';
    }
    console.log(l);
  }
}
if (!process.env.ESSAI) {
  fs.writeFileSync(FICHIER, formaterCouche(versJSON(c)));
  fs.writeFileSync(TRACE, `${empreinte(lire(FICHIER))}\n`);
  await prevenirServeur();
  console.log('écrit', FICHIER);
}
