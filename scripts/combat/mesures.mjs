// Notes chiffrées de chaque mouvement de combat, sans image ni navigateur : le vrai personnage et le vrai buffle, os par os.
//   npx vite-node scripts/combat/mesures.mjs -- [joueur|buffle] [nom…] [--ecrire] [--json]
// --ecrire : garde ces notes comme point de comparaison (docs/combat/mesures.json) ; sinon l'écart avec elles est affiché.
//
//   à-coup   plus fort changement de vitesse de rotation d'un os entre deux images (rad/s), quel os et quand : ce qui « saute » à l'œil
//   nervosité moyenne de ces changements (rad/s) : un mouvement fluide reste bas même s'il est rapide
//   glisse   chemin des pieds posés sur le sol (cm)
//   pesanteur gravité que suit le corps en l'air (m/s²) : 9,8 en vrai ; au-delà de 25, il est tiré vers le bas
//   lame     vitesse la plus haute de la pointe (m/s)
//   jour     plus petit espace entre la lame et son corps (cm)
//   élan     temps avant le premier instant qui blesse (s) ; écart : ce que fait la pointe la plus rapide / la vitesse moyenne de l'élan
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const args = process.argv.slice(2).filter((a) => a !== '--');
const drapeau = (n) => args.includes(n);
const noms = args.filter((a) => !a.startsWith('--'));
const camp = noms.find((n) => n === 'joueur' || n === 'buffle');
const seuls = noms.filter((n) => n !== camp);
const veut = (n) => !seuls.length || seuls.includes(n);
const BASE = path.resolve('docs/combat/mesures.json');
// hors du navigateur, les modèles du joueur ne se chargent pas : le corps de secours a les mêmes os et la même lame
const dire = console.error;
const avertir = console.warn;
const utile = (f) => (...a) => String(a[0]).includes('modèle illisible') || f(...a);
console.error = utile(dire);
console.warn = utile(avertir);
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

// vitesses de rotation d'un jeu d'os, image par image
class Os {
  constructor(liste) {
    this.os = liste.map(([nom, lire]) => ({ nom, lire, q: new THREE.Quaternion(), w: new THREE.Vector3(), n: 0 }));
    this.pire = { v: 0, os: '', t: 0 };
    this.somme = this.n = 0;
  }

  image(t, dt) {
    const q = new THREE.Quaternion();
    const w = new THREE.Vector3();
    for (const o of this.os) {
      o.lire(q);
      if (o.n) {
        const d = q.clone().multiply(o.q.clone().invert());
        if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
        const a = 2 * Math.acos(Math.min(1, d.w));
        const s = Math.sqrt(Math.max(1e-12, 1 - d.w * d.w));
        w.set(d.x / s, d.y / s, d.z / s).multiplyScalar(a / dt);
        if (o.n > 1) {
          const saut = w.distanceTo(o.w);
          this.somme += saut;
          this.n++;
          if (saut > this.pire.v) this.pire = { v: saut, os: o.nom, t };
        }
        o.w.copy(w);
      }
      o.q.copy(q);
      o.n++;
    }
  }

  get notes() {
    return { acoup: r2(this.pire.v), os: this.pire.os, quand: r2(this.pire.t), nervosite: r2(this.somme / Math.max(1, this.n)) };
  }
}

async function joueur() {
  const { banc, jourLame, avantPied, SOL } = await import('../../tests/helpers/combat.js');
  const { B } = await import('../../src/models/personnage/index.js');
  const { LAME } = await import('../../src/entities/character/epeeEnMain.js');
  const { COTE, DOS, SAUTS } = await import('../../src/entities/locomotion/figures.js');
  const SCENES = [
    ['coup-1', 0.75, [[0, { att: 1 }]]],
    ['quatre-coups', 2.2, [0, 0.3, 0.6, 0.9].map((t) => [t, { att: 1 }])],
    ['coup-en-course', 1.6, [[0.8, { att: 1 }]], { dir: [0, 1] }],
    ['saut-vertical', 1.5, [[0.3, { att: 1, saut: 1 }]], { garde: 1 }],
    ['garde-de-cote', 1.5, [], { garde: 1, dir: [1, 0] }],
    ['garde-en-arriere', 1.5, [], { garde: 1, dir: [0, -1] }],
    ...COTE.map((F, n) => [F.nom, 1.7, [[0.3, { saut: 1, dir: [1, 0] }]], { garde: 1 }, ['figCote', n - 1]]),
    ...DOS.map((F, n) => [F.nom, 1.7, [[0.3, { saut: 1, dir: [0, -1] }]], { garde: 1 }, ['figDos', n - 1]]),
    ...SAUTS.map((F, n) => [F.nom, 1.8, [[0.3, { saut: 1, dir: [1, 0], menace: n + 1 }]], { garde: 1 }]),
    ['esquives-liees', 2.2, [[0.3, { saut: 1, dir: [1, 0] }], [0.9, { saut: 1, dir: [1, 0] }]], { garde: 1 }],
    ['esquive-puis-coup', 1.8, [[0.3, { saut: 1, dir: [1, 0] }], [0.86, { att: 1 }]], { garde: 1 }],
  ];
  const NOMS = { HIPS: 'bassin', TORSO: 'buste', HEAD: 'tête', ARM_L: 'bras G', FORE_L: 'avant-bras G', ARM_R: 'bras D', FORE_R: 'avant-bras D', THIGH_L: 'cuisse G', SHIN_L: 'tibia G', THIGH_R: 'cuisse D', SHIN_R: 'tibia D' };
  const out = {};
  for (const [nom, duree, appuis, tenu = {}, figure] of SCENES) {
    if (!veut(nom)) continue;
    const b = await banc();
    if (tenu.garde) b.jouer(0.5, { tenu });
    if (figure) b.p.motor[figure[0]] = figure[1];
    const O = new Os(Object.entries(NOMS).map(([k, n]) => [n, (q) => b.c.bones[B[k]].getWorldQuaternion(q)]));
    const pointe = new THREE.Vector3();
    const avant = new THREE.Vector3();
    const pieds = { 1: null, [-1]: null };
    let glisse = 0;
    let lame = 0;
    let jour = Infinity;
    let vol = 0;
    let haut = 0;
    let n = 0;
    const t0 = b.t;
    b.jouer(duree, {
      tenu, appuis,
      chaque: () => {
        const { c, p } = b;
        c.root.updateMatrixWorld(true);
        O.image(b.t - t0, b.dt);
        c.backSword.localToWorld(pointe.set(0, LAME.pointe, 0));
        if (n++ && c.epee.sortie) lame = Math.max(lame, pointe.distanceTo(avant) / b.dt);
        avant.copy(pointe);
        const j = jourLame(c);
        if (j) jour = Math.min(jour, j.tete, j.tronc, j.jambes, j.bras);
        const A = c.epee.appuis;
        for (const k of [1, -1]) {
          const q = A[k].sol && A.actif && A.poids > 0.98 ? avantPied(c, k).clone() : null;
          if (q && pieds[k]) glisse += Math.hypot(q.x - pieds[k].x, q.z - pieds[k].z);
          pieds[k] = q;
        }
        const h = p.pos.y - SOL;
        if ((p.loco.hop || 0) > 0.005 || !p.motor.grounded) vol += b.dt;
        haut = Math.max(haut, h);
      },
    });
    const vols = nom === 'esquives-liees' ? 2 : 1;
    out[nom] = { ...O.notes, glisse: r2(glisse * 100), pesanteur: haut > 0.15 ? r2((8 * haut) / (vol / vols) ** 2) : null, haut: r2(haut), lame: r2(lame), jour: r2(jour * 100) };
  }
  return out;
}

async function buffle() {
  const { modele, nouveauBuffle, Duel, DT } = await import('../../tests/aides/duel.js');
  const { TECHNIQUES } = await import('../../src/entities/buffle/gestes.js');
  const b = nouveauBuffle(await modele());
  const os = ['bassin', 'torse', 'poitrine', 'tete', 'bras_D', 'avantbras_D', 'bras_G', 'avantbras_G', 'cuisse_D', 'tibia_D', 'cuisse_G', 'tibia_G', 'arme'];
  const out = {};
  for (const [nom, T] of Object.entries(TECHNIQUES)) {
    if (!veut(nom)) continue;
    const D = new Duel(b, 7).epreuve(nom, Math.min(6, T.portee ? (T.portee[0] + T.portee[1]) / 2 : 3));
    const O = new Os(os.map((n) => [n, (q) => q.copy(b.Q[n])]));
    const p = new THREE.Vector3();
    const avant = new THREE.Vector3();
    const actif = b.cerveau.geste.actif;
    let elan = 0;
    let nElan = 0;
    let lame = 0;
    for (let i = 0; i < 300 && b.cerveau.geste?.nom === nom; i++) {
      D.m.x = 0; // personne à toucher : le mouvement entier
      D.m.invincible = true;
      b.update({ x: D.m.x, y: 0, z: D.m.z }, DT, false, null, 'libre');
      b.evenements.length = 0;
      const t = b.cerveau.geste?.nom === nom ? b.cerveau.geste.t : Infinity;
      if (!Number.isFinite(t)) break;
      O.image(t, DT);
      p.copy(b.bout).applyQuaternion(b.Q.arme).add(b.P.arme);
      if (i) {
        const v = p.distanceTo(avant) / DT;
        lame = Math.max(lame, v);
        if (actif && t < actif[0]) (elan += v), nElan++;
      }
      avant.copy(p);
    }
    out[nom] = { ...O.notes, elan: actif ? r2(actif[0]) : null, lame: r2(lame), ecart: nElan ? r2(lame / (elan / nElan)) : null };
  }
  return out;
}

const notes = {};
if (camp !== 'buffle') notes.joueur = await joueur();
if (camp !== 'joueur') notes.buffle = await buffle();

const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : {};
if (drapeau('--json')) console.log(JSON.stringify(notes, null, 1));
else {
  for (const [qui, liste] of Object.entries(notes)) {
    const cles = qui === 'joueur' ? ['acoup', 'nervosite', 'glisse', 'pesanteur', 'haut', 'lame', 'jour'] : ['acoup', 'nervosite', 'elan', 'lame', 'ecart'];
    console.log(`\n${qui.toUpperCase()}  (entre parenthèses : la note gardée)`);
    console.log(['mouvement'.padEnd(18), ...cles.map((c) => c.padStart(16)), '  pire os'].join(''));
    const lignes = Object.entries(liste).sort((a, b) => b[1].acoup - a[1].acoup);
    for (const [nom, N] of lignes) {
      const V = base[qui]?.[nom];
      const ecrit = (c) => `${N[c] ?? '–'}${V && V[c] !== N[c] ? ` (${V[c] ?? '–'})` : ''}`;
      console.log([nom.padEnd(18), ...cles.map((c) => ecrit(c).padStart(16)), `  ${N.os} à ${N.quand} s`].join(''));
    }
  }
}
if (drapeau('--ecrire')) {
  for (const q of Object.keys(notes)) base[q] = { ...base[q], ...notes[q] };
  fs.mkdirSync(path.dirname(BASE), { recursive: true });
  fs.writeFileSync(BASE, JSON.stringify(base, null, 1) + '\n');
  console.log(`\nnotes gardées : ${path.relative('.', BASE)}`);
}
process.exit(0);
