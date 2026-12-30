// Pose la Grande Chaîne resculptée (massif.mjs) dans le monde : relief, lac suspendu, deux chutes et sentiers (23/12/2026).
//
//   node_modules/.bin/vite-node scripts/monde/poser-massif.mjs            écrit terrain.json et sentiers.json (recharger la page)
//   ESSAI=1 …                                                             calcule et mesure sans rien écrire
//   ANNULER=1 …                                                           remet la montagne d'avant
//
// Tout part de la sauvegarde prise au premier passage. Si le relief a été retouché depuis à la main, le script s'arrête.
import fs from 'node:fs';
import { sculpter, pourtour, REGION, CIRQUE, LAC, LACS, CHUTE_NORD, CHUTE_SUD } from './massif.mjs';
import { ouvrirCreux } from './tracer.mjs';
import { tracer, adoucir, entailler } from '../../src/world/chemins/traceur.js';
import { CARREAU, PAS, cleDe, lireCouche, versJSON, formaterCouche, empreinte, poserCarreaux } from '../../src/world/edition/couche.js';
import { contexteMer, hauteurMer, hauteurMerPinceau } from '../../src/world/islands/gen/mer.js';
import { creerEau } from '../../src/world/edition/eauxDonnees.js';
import { eauSous, solEaux } from '../../src/world/edition/eaux.js';
import { buildPlan } from '../../src/world/islands/gen/plan.js';
import { bilinear } from '../../src/world/islands/gen/grid.js';
import { ARCHIPEL } from '../../src/world/archipel.js';

const TERRAIN = 'src/world/terrain.json';
const SENTIERS = 'src/world/sentiers.json';
const DOSSIER = 'docs/atelier-monde/sauvegardes/2026-12-23-avant-massif';
const TRACE = `${DOSSIER}/dernier-massif.txt`;
const lireTexte = (f) => fs.readFileSync(f, 'utf8');

async function prevenirServeur() {
  try {
    const r = await fetch('http://localhost:5174/__terrain', { method: 'POST', body: lireTexte(TERRAIN) });
    console.log('serveur du jeu :', await r.text());
  } catch {
    console.log('serveur du jeu éteint : rien à prévenir');
  }
}

if (!fs.existsSync(`${DOSSIER}/terrain.json`)) {
  fs.mkdirSync(DOSSIER, { recursive: true });
  fs.copyFileSync(TERRAIN, `${DOSSIER}/terrain.json`);
  fs.copyFileSync(SENTIERS, `${DOSSIER}/sentiers.json`);
  console.log('sauvegarde prise :', DOSSIER);
}
const actuel = empreinte(lireCouche(JSON.parse(lireTexte(TERRAIN))));
const depart = lireCouche(JSON.parse(lireTexte(`${DOSSIER}/terrain.json`)));
const connus = [empreinte(depart), fs.existsSync(TRACE) ? lireTexte(TRACE).trim() : ''];
if (!process.env.ESSAI && !connus.includes(actuel)) {
  console.error('Le relief a été retouché depuis la dernière pose : rien n’est écrit.');
  process.exit(1);
}
if (process.env.ANNULER) {
  fs.copyFileSync(`${DOSSIER}/terrain.json`, TERRAIN);
  fs.copyFileSync(`${DOSSIER}/sentiers.json`, SENTIERS);
  await prevenirServeur();
  console.log('montagne d’avant remise');
  process.exit(0);
}

// ---------------------------------------------------------------- sol d'avant, sans lacs ni rivières (posés après)
const c = lireCouche(JSON.parse(lireTexte(`${DOSSIER}/terrain.json`)));
const eaux = c.eaux;
c.eaux = [];
c.version++;
const cm = contexteMer(c);
// îlots pris dans la montagne : leur propre grille dépasse celle de la mer
const ilots = ARCHIPEL.islands.filter((d) => /^(banc-des-os|ilot-brumeux)/.test(d.id)).map((d) => [buildPlan(d, c), d]);
const surIlot = (x, z) => {
  let y = -Infinity;
  for (const [p, d] of ilots) if (Math.abs(x - d.x) < p.ext - 4 && Math.abs(z - d.z) < p.ext - 4) y = Math.max(y, bilinear(p.H, p.n, (x - d.x + p.ext) / p.s, (z - d.z + p.ext) / p.s));
  return y;
};
const sol = (x, z) => Math.max(hauteurMerPinceau(cm, x, z), surIlot(x, z));
// gardés tels quels : le bois de sapins, la passerelle et le bas du torrent ; les terres portées par une grande île
const garde = (x, z) => {
  const bois = 1 - Math.hypot(Math.max(0, -135 - x, x - 295), Math.max(0, z - 282)) / 60;
  return Math.max(0, Math.min(1, Math.max(bois, 1 - loinDesIles(x, z) / 70)));
};
const [x0, z0] = REGION;
// distance (m) à la terre d'une grande île, lue sur une maille de 8 m
const m8 = { w: (REGION[2] - x0) / 8 + 1, h: (REGION[3] - z0) / 8 + 1 };
const DI = new Float32Array(m8.w * m8.h).fill(1e6);
for (let k = 0; k < DI.length; k++) {
  const [x, z] = [x0 + (k % m8.w) * 8, z0 + Math.floor(k / m8.w) * 8];
  if (surIlot(x, z) === -Infinity && hauteurMer(cm, x, z).part < 0.999) DI[k] = 0;
}
for (const sens of [1, -1]) for (let q = 0; q < DI.length; q++) {
  const k = sens > 0 ? q : DI.length - 1 - q;
  const i = k % m8.w;
  const j = Math.floor(k / m8.w);
  for (const [a, b] of [[-1, 0], [0, -1], [-1, -1], [1, -1]]) {
    const [u, v] = [i + a * sens, j + b * sens];
    if (u >= 0 && v >= 0 && u < m8.w && v < m8.h) DI[k] = Math.min(DI[k], DI[v * m8.w + u] + 8 * Math.hypot(a, b));
  }
}
function loinDesIles(x, z) {
  return DI[Math.max(0, Math.min(m8.h - 1, Math.round((z - z0) / 8))) * m8.w + Math.max(0, Math.min(m8.w - 1, Math.round((x - x0) / 8)))];
}
// pourtour enrichi : ni en mer, ni au bord de l'eau douce, ni sur ce qui est gardé
const pres = (x, z) => (eauSous(eaux, x, z, 9) ? 0 : eauSous(eaux, x, z, 22) ? 0.4 : eauSous(eaux, x, z, 38) ? 0.75 : 1);
const solNeuf = (x, z) => {
  const y = sol(x, z);
  if (y < 1.6) return y;
  const p = Math.min(1, Math.max(0, (y - 1.6) / 6)) * (1 - garde(x, z));
  return p > 0 ? y + pourtour(x, z, y) * p * pres(x, z) : y;
};
const { H, w, h } = sculpter({ sol: solNeuf, garde });
const A = Float32Array.from(H, (_, k) => sol(x0 + (k % w) * PAS, z0 + Math.floor(k / w) * PAS));
const tenue = Uint8Array.from(H, (_, k) => (garde(x0 + (k % w) * PAS, z0 + Math.floor(k / w) * PAS) > 0.98 ? 1 : 0));
const lire = (x, z) => bilinear2((x - x0) / PAS, (z - z0) / PAS);
function bilinear2(fi, fj) {
  const i = Math.max(0, Math.min(w - 2, Math.floor(fi)));
  const j = Math.max(0, Math.min(h - 2, Math.floor(fj)));
  const u = Math.max(0, Math.min(1, fi - i));
  const v = Math.max(0, Math.min(1, fj - j));
  const k = j * w + i;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v;
}

// ---------------------------------------------------------------- eaux : le lac et les deux chutes prolongent les rivières
const lac = creerEau({ id: 'lac-suspendu', t: 'lac', roche: true, ...LAC });
// la rivière d'avant garde son tracé et sa largeur (passerelle, bois, gués) : seul son haut descend au pied de la chute
const abaisser = (id, y) => {
  const e = eaux.find((q) => q.id === id);
  return creerEau({ ...e, pts: e.pts.map((p, k) => [p[0], p[1], Math.min(p[2], y - 0.35 * k)]) });
};
const tomber = (id, chute, l, vers) => creerEau({ id, t: 'cours', l, plein: true, roche: true, pts: [...chute, vers.pts[0]] });
const nord = abaisser('riv-24', CHUTE_NORD.at(-1)[2] - 1);
const sud = abaisser('riv-26', CHUTE_SUD.at(-1)[2] - 1);
const chuteNord = tomber('riv-24-chute', CHUTE_NORD, 9, nord);
const chuteSud = tomber('riv-26-chute', CHUTE_SUD, 8, sud);
const neuves = { 'riv-24': nord, 'riv-26': sud };
// bassins creusés par les chutes, et deux lacs sur les rivières de la plaine
const bassins = [[72, 382, CHUTE_NORD.at(-1)[2] - 1.2, 13], [343, 710, CHUTE_SUD.at(-1)[2] - 1.2, 12]].map(([x, z, y, r], k) => creerEau({ id: `lac-bassin-${k ? 'sud' : 'nord'}`, t: 'lac', roche: true, x, z, y, r, a: 1.2, rot: 1.4, p: 4, graine: 3 + k }));
const lacs = LACS.map((l) => creerEau({ t: 'lac', ...l }));
const toutes = [...eaux.map((e) => neuves[e.id] || e), chuteNord, chuteSud, lac, ...bassins, ...lacs];

// gorge : la rivière du sud sort de l'amphithéâtre entre deux parois, et la grande chute se voit d'en bas
{
  const P = [[343, 710, CHUTE_SUD.at(-1)[2]], ...sud.pts.filter((p) => p[1] < 840)];
  if (process.env.DETAIL) console.log('gorge', P.map((p) => p.map(Math.round).join(',')).join(' | '));
  for (let k = 0; k < H.length; k++) {
    const [x, z] = [x0 + (k % w) * PAS, z0 + Math.floor(k / w) * PAS];
    if (tenue[k] || Math.abs(x - 330) > 170 || z < 640 || z > 900) continue;
    let [d, y] = [1e9, 0];
    for (let q = 1; q < P.length; q++) {
      const [a, b] = [P[q - 1], P[q]];
      const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1)));
      const e = Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t);
      if (e < d) [d, y] = [e, a[2] + (b[2] - a[2]) * t];
    }
    // parois en marches irrégulières, jamais la falaise d'où tombe l'eau
    if (z < 722 && x > 350) continue;
    const r = d + 6 * Math.sin(x / 9 + z / 17) + 4 * Math.sin(z / 5.5 - x / 13);
    H[k] = Math.min(H[k], y + 2 + 0.12 * d + 2.1 * Math.max(0, r - 24) + 5 * Math.sin(Math.max(0, r - 24) / 5));
  }
}

// ---------------------------------------------------------------- sentiers : la route monte au lac, la Corne en part
const chemins = JSON.parse(lireTexte(`${DOSSIER}/sentiers.json`));
const route = chemins.sentiers.find((s) => s.id === 'grande-chaine');
const corne = chemins.sentiers.find((s) => s.id === 'corne');
const triplets = (s) => Array.from({ length: s.pts.length / 3 }, (_, k) => s.pts.slice(k * 3, k * 3 + 3));
const debut = triplets(route);
// partie gardée : jusqu'à la sortie de la passerelle, dans le terrain qui ne bouge pas
let coupe = 0;
debut.forEach(([x, z], k) => { if (Math.hypot(x - 104, z - 283.5) < 6) coupe = k; });
const tenu = debut.slice(0, coupe + 1);
// le bois gardé ne se taille pas : la route en sort au plus court
const interdit = (x, z) => lire(x, z) < 0.6 || (garde(x, z) > 0.9 && Math.hypot(x - 104, z - 283.5) > 14) || !!eauSous(toutes, x, z, 9);
const boite = [-420, 200, 480, 1040];
const relier = (etapes) => {
  let L = [];
  for (let k = 1; k < etapes.length; k++) {
    const t = tracer(etapes[k - 1], etapes[k], { sol: lire, boite, interdit, pente: 0.18 });
    if (!t) throw new Error(`sans passage : ${etapes[k - 1]} → ${etapes[k]}`);
    L = L.concat(k > 1 ? t.slice(1) : t);
  }
  return L;
};
const grille = { w, h, s: PAS, x0, z0 };
const libre = (k) => !tenue[k];
const RIVE = [172, 470]; // belvédère du lac, rive est
const LACETS = [[238, 322], [150, 350], [254, 384], [150, 412], [246, 440]];
const suite = adoucir(relier([tenu.at(-1).slice(0, 2), ...LACETS, RIVE]), lire, { max: 0.34, voisins: tenu, depart: tenu.at(-1)[2] });
// au sortir de la passerelle, la berge creusée par la rivière passe sous la route : elle la suit
suite.slice(1, 14).forEach((p, k) => { p[2] = Math.min(p[2], solEaux(toutes, p[0], p[1], lire(p[0], p[1])) + 3.4, suite[k][2] + 1.36); });
const taille = (L) => Math.max(...L.map(([x, z, y]) => Math.abs(lire(x, z) - y))).toFixed(1);
console.log('route : plus grande entaille', taille(suite), 'm');
route.pts = [...tenu, ...suite.slice(1)];
entailler(H, grille, [suite], { libre });
const PROMONTOIRE = [30, 448];
const tour = adoucir(relier([RIVE, [158, 540], [90, 574], [28, 552], [20, 500], PROMONTOIRE]), lire, { max: 0.34, voisins: route.pts, depart: suite.at(-1)[2] });
console.log('Corne : plus grande entaille', taille(tour), 'm');
if (process.env.DETAIL) console.log(tour.filter((_, k) => k % 6 === 0).map(([x, z, y]) => `${x.toFixed(0)},${z.toFixed(0)} ${lire(x, z).toFixed(0)}→${y.toFixed(0)}`).join(' | '));
corne.pts = tour;
entailler(H, grille, [tour], { libre });
const terrasse = (nom, p) => {
  for (let k = 0; k < H.length; k++) {
    const d = Math.hypot(x0 + (k % w) * PAS - p[0], z0 + Math.floor(k / w) * PAS - p[1]);
    if (d < 22 && libre(k)) H[k] = Math.max(p[2] - 1.2 * Math.max(0, d - 9), Math.min(p[2] + 1.6 * Math.max(0, d - 9), H[k]));
  }
  return { nom, x: p[0], z: p[1], y: p[2] };
};
route.belvederes = [terrasse('Le Lac suspendu', suite.at(-1))];
corne.belvederes = [terrasse('La Corne blanche', tour.at(-1))];
route.vers = 'Le Lac suspendu';
// au sud : de la plage au pied de la grande chute, et le long des lacs
// la vallée que creuse l'eau en jeu est d'abord taillée ici : le sentier la suit au lieu de rester en l'air
for (let k = 0; k < H.length; k++) {
  const [x, z] = [x0 + (k % w) * PAS, z0 + Math.floor(k / w) * PAS];
  if (z > 760 && !tenue[k] && H[k] > 1 && !eauSous(toutes, x, z, 2)) H[k] = Math.min(H[k], solEaux(toutes, x, z, H[k]));
}
const PLAGE = [292, 968];
const montee = adoucir(relier([PLAGE, [262, 880], [282, 812]]), lire, { max: 0.34 });
entailler(H, grille, [montee], { libre });
const carrefour = montee.reduce((m, p) => (Math.abs(p[1] - 890) < Math.abs(m[1] - 890) ? p : m));
const piemont = adoucir(relier([carrefour.slice(0, 2), [90, 885], [-90, 860], [-196, 838]]), lire, { max: 0.34, voisins: montee, depart: carrefour[2] });
entailler(H, grille, [piemont], { libre });
console.log('sentiers du sud : entailles', taille(montee), taille(piemont));
const sud2 = [
  { id: 'grande-chute', nom: 'Sentier de la Grande Chute', vers: 'La Grande Chute', l: 2.2, belvederes: [terrasse('La Grande Chute', montee.at(-1))], pts: montee },
  { id: 'lacs', nom: 'Sentier des Lacs', vers: 'Le lac du Couchant', l: 2.2, belvederes: [], pts: piemont },
];
chemins.sentiers.push(...sud2);
entailler(H, grille, [suite, tour, montee, piemont], { libre });
// aucun creux sans issue pour qui descend à pied ; le lac et sa cuvette restent
const bords = [];
for (let z = CIRQUE[1] - 90; z <= CIRQUE[1] + 90; z += 4) for (let x = CIRQUE[0] - 90; x <= CIRQUE[0] + 90; x += 4) if (eauSous([lac], x, z, 12)) bords.push([x, z]);
console.log('creux comblés :', ouvrirCreux(H, w, h, [suite, tour, montee, piemont, bords].map((pts) => ({ pts })), [x0, z0]), 'cases');

// ---------------------------------------------------------------- écriture dans la couche
const carreaux = new Map();
let haut = 0;
let change = 0;
for (let k = 0; k < H.length; k++) {
  if (tenue[k] || Math.abs(H[k] - A[k]) < 0.02) continue;
  const gi = x0 / PAS + (k % w);
  const gj = z0 / PAS + Math.floor(k / w);
  const ti = Math.floor(gi / CARREAU);
  const tj = Math.floor(gj / CARREAU);
  const cle = cleDe(ti, tj);
  if (!carreaux.has(cle)) carreaux.set(cle, (c.carreaux.get(cle) || new Float32Array(CARREAU * CARREAU)).slice());
  const q = (gj - tj * CARREAU) * CARREAU + gi - ti * CARREAU;
  const t = carreaux.get(cle);
  t[q] = Math.round((t[q] + H[k] - A[k]) * 100) / 100;
  haut = Math.max(haut, H[k]);
  change++;
}
poserCarreaux(c, [...carreaux]);
c.eaux = toutes;
c.version++;
const centi = (v) => Math.round(v * 100) / 100;
for (const s of [route, corne, ...sud2]) {
  s.pts = s.pts.flat().map(centi);
  s.belvederes = s.belvederes.map((b) => ({ nom: b.nom, x: centi(b.x), z: centi(b.z), y: centi(b.y) }));
}
console.log('sommet', haut.toFixed(0), 'm ;', change, 'nœuds changés ; route', route.pts.length / 3 * 4, 'm, jusqu’à', route.belvederes[0].y, 'm ; Corne', corne.pts.length / 3 * 4, 'm, jusqu’à', corne.belvederes[0].y, 'm');
if (process.env.RELIEF) fs.writeFileSync(process.env.RELIEF, Buffer.from(H.buffer));
if (!process.env.ESSAI) {
  const texte = formaterCouche(versJSON(c));
  lireCouche(JSON.parse(texte)); // relu : fichier valide, ou arrêt ici
  fs.writeFileSync(TERRAIN, texte);
  fs.writeFileSync(TRACE, `${empreinte(c)}\n`);
  const ligne = (nom, l) => `  "${nom}": [\n${l.map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]`;
  fs.writeFileSync(SENTIERS, `{\n  "version": 1,\n${ligne('sentiers', chemins.sentiers)},\n${ligne('massifs', chemins.massifs)}\n}\n`);
  await prevenirServeur();
  console.log('écrit', TERRAIN, 'et', SENTIERS);
}
