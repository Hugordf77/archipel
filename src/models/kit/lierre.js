// LIERRE ET MOUSSE RÉALISTES (05/12/2026), pour tous les bâtiments (style réaliste, docs/DA.md §1 ;
// docs/direction/DETAILS-ENVIRONNEMENT.md, couche 7 « vie et temps »).
//
// lierre(b, mur, opts) : tiges qui partent du pied d'un mur et montent en serpentant, se ramifient, contournent
// les baies, et portent des feuilles de lierre à trois lobes (une à deux par nœud, plus grandes et plus
// serrées en bas, jeunes feuilles claires aux pointes, quelques feuilles d'automne). Le mur est un repère du
// modèle : o (pied du mur, au milieu), n (normale sortante, horizontale), largeur, hauteur ; eviter : baies
// [u0, v0, u1, v1] dans le repère du mur (u le long du mur, vers la droite vu de dehors ; v vers le haut, depuis o).
// mousseTouffes(b, points, opts) : coussins de mousse posés (dessus de murets, appuis, pieds de mur), matière
// « mousse » (photo CC0, render/builder.js MATIERES).
//
// Feuilles en bouquets (0 à 4 par nœud de 10 cm, calés pour durer jusqu'en haut de la tige), plaquées au mur,
// de 8 à 16 cm (× taille) : un tapis plus serré en bas.
// Coût : 8 triangles par feuille et environ 4 par nœud de tige (10 cm) ; feuilles ≤ opts.feuilles (300 par
// défaut) : un pan de 4 × 5 m couvert coûte environ 3 500 triangles.
import * as THREE from 'three';
import { mulberry32 } from '../../core/random.js';

// verts du lierre (feuilles adultes, sombres et un peu bleutées), jeunes feuilles, automne (rare)
export const VERTS_LIERRE = ['#2e5426', '#365f2b', '#3f6a30', '#2b4d27', '#476f35', '#3a5f33'];
const JEUNES = ['#6f9a45', '#7fa64f', '#5e8a3c'];
const AUTOMNE = ['#8f4326', '#a6582c', '#b8753a'];
const TIGE = '#5a4632';

// feuille de lierre (1 m de long, repère : x à droite, y vers la pointe, z vers dehors) : trois lobes et base
// en cœur, bords relevés vers l'avant ; éventail de 8 triangles autour du centre, non indexée, tournée vers +z
// (sens trigonométrique vu de dehors)
let _feuille = null;
function feuilleGeo() {
  if (_feuille) return _feuille;
  const contour = [
    [0, 1], [-0.22, 0.6], [-0.58, 0.52], [-0.36, 0.06], [0, 0.12], [0.36, 0.06], [0.58, 0.52], [0.22, 0.6],
  ];
  const c = [0, 0.4, 0.05];
  const pos = [];
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i];
    const d = contour[(i + 1) % contour.length];
    pos.push(...c, a[0], a[1], 0.04 * Math.abs(a[0]), d[0], d[1], 0.04 * Math.abs(d[0]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  _feuille = g;
  return g;
}

const _m = new THREE.Matrix4();
const _e = new THREE.Euler();

// pose une feuille : centre p (repère du modèle), normale du mur n, droite t, haut up ; taille s ; roulis
// aléatoire, et la pointe qui s'écarte du mur (les feuilles de lierre pendent un peu vers la lumière)
function poserFeuille(b, p, n, t, up, s, couleur, rnd) {
  const ax = t.clone();
  const ay = up.clone();
  const az = n.clone();
  const q = new THREE.Quaternion().setFromAxisAngle(az, (rnd() - 0.5) * 1.4);
  ax.applyQuaternion(q);
  ay.applyQuaternion(q);
  // plaquées au mur (un vrai lierre fait un tapis), la pointe à peine décollée
  const q2 = new THREE.Quaternion().setFromAxisAngle(ax, 0.15 + rnd() * 0.35);
  ay.applyQuaternion(q2);
  az.applyQuaternion(q2);
  _m.makeBasis(ax, ay, az);
  _e.setFromRotationMatrix(_m);
  b.add(feuilleGeo(), couleur, { p: [p.x, p.y, p.z], r: [_e.x, _e.y, _e.z], s, tint: 0, sway: 0.15 });
}

// tige : tube fin le long des points (4 côtés, assez pour 1 cm vu de près)
function poserTige(b, pts, r) {
  if (pts.length < 2) return;
  // un anneau tous les deux nœuds : la tige reste ronde de près pour un coût de 4 triangles par nœud
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(2, Math.ceil(pts.length / 2)), r, 4, false);
  b.add(g, TIGE, { tint: 0 });
}

const baieEn = (u, v, eviter, marge) => eviter.find(([u0, v0, u1, v1]) => u > u0 - marge && u < u1 + marge && v > v0 - marge && v < v1 + marge);

export function lierre(b, mur, opts = {}) {
  const { o, n: n0, largeur, hauteur, eviter = [] } = mur;
  const { seed = 1, tiges = Math.max(2, Math.round(largeur * 1.6)), feuilles = 300, densite = 1, automne = 0.05, taille = 1 } = opts;
  const rnd = mulberry32(seed);
  const n = new THREE.Vector3(...n0).setY(0).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const t = new THREE.Vector3().crossVectors(up, n).normalize();
  const O = new THREE.Vector3(...o);
  const surMur = (u, v, d) => O.clone().addScaledVector(t, u).addScaledVector(up, v).addScaledVector(n, d);
  let reste = 0;
  const pas = 0.1;
  // cible : feuilles par nœud, calée sur la part de la tige et sa longueur (branches comprises, environ
  // un quart de nœuds en plus) pour que les feuilles durent jusqu'en haut ; densite la module
  let cible = 1;
  const pousser = (u, v, dir, longueur, rayon, profondeur) => {
    const pts = [surMur(u, v, 0.012)];
    let du = dir;
    const nPas = Math.floor(longueur / pas);
    for (let k = 0; k < nPas && reste > 0; k++) {
      // monte en serpentant ; une baie au-dessus : on la contourne par le côté le plus proche
      du = (du + (rnd() - 0.5) * 0.5) * 0.85;
      let nu = u + du * pas;
      const nv = v + pas * (0.75 + rnd() * 0.25);
      const baie = baieEn(nu, nv, eviter, 0.08);
      if (baie) {
        nu = u + (nu > (baie[0] + baie[2]) / 2 ? 1 : -1) * pas;
        if (baieEn(nu, nv, eviter, 0.08)) break;
      }
      if (Math.abs(nu) > largeur / 2 || nv > hauteur) break;
      u = nu;
      v = nv;
      pts.push(surMur(u, v, 0.012 + rnd() * 0.01));
      // feuilles : plus grandes et plus serrées en bas, jeunes et claires au bout de la tige
      const bas = 1 - v / Math.max(hauteur, 0.1);
      // bouquets : 1 à 4 feuilles par nœud, plus fournis en bas (densite les multiplie)
      const nb = Math.min(4, Math.floor(rnd() + cible * (0.5 + bas) * densite));
      for (let f = 0; f < nb && reste > 0; f++, reste--) {
        const bout = k > nPas - 3;
        const r = rnd();
        const couleur = r < automne ? AUTOMNE[Math.floor(rnd() * AUTOMNE.length)]
          : bout || r > 0.93 ? JEUNES[Math.floor(rnd() * JEUNES.length)]
          : VERTS_LIERRE[Math.floor(rnd() * VERTS_LIERRE.length)];
        // feuilles adultes de 8 à 16 cm (les plus grandes en bas), jeunes de 5 cm au bout des tiges
        const s = bout ? 0.05 + 0.02 * rnd() : (0.075 + 0.05 * bas + 0.035 * rnd()) * taille;
        poserFeuille(b, surMur(u + (rnd() - 0.5) * 0.34, v + (rnd() - 0.5) * 0.12, 0.02 + rnd() * 0.045), n, t, up, s, couleur, rnd);
      }
      // ramification
      if (profondeur < 2 && rnd() < 0.24) {
        pousser(u, v, (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd()), longueur * (0.35 + rnd() * 0.3), rayon * 0.7, profondeur + 1);
      }
    }
    poserTige(b, pts, rayon);
  };
  // chaque tige (et ses branches) reçoit sa part des feuilles : sans quoi les premières prennent tout et les
  // suivantes montent nues ; pieds répartis sur la largeur (une tige par tranche, placée au hasard dedans)
  let posees = 0;
  for (let i = 0; i < tiges; i++) {
    const u0 = ((i + 0.15 + rnd() * 0.7) / tiges - 0.5) * largeur * 0.92;
    if (baieEn(u0, 0.05, eviter, 0.05)) continue;
    reste = Math.round((feuilles * (i + 1)) / tiges) - posees;
    const avant = reste;
    const longueur = hauteur * (0.6 + rnd() * 0.4);
    cible = reste / Math.max(1, (longueur / (pas * 0.875)) * 1.25);
    pousser(u0, 0, (rnd() - 0.5) * 0.6, longueur, 0.011 + rnd() * 0.006, 0);
    posees += avant - reste;
  }
  return posees;
}

// coussins de mousse : points [x, y, z, rayon] (repère du modèle), posés sur une surface horizontale ;
// trois demi-sphères aplaties par coussin, matière « mousse »
export function mousseTouffes(b, points, { seed = 1, couleur = '#5b7536' } = {}) {
  const rnd = mulberry32(seed);
  const dome = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const [x, y, z, r] of points) {
    for (let k = 0; k < 3; k++) {
      const rr = r * (0.5 + rnd() * 0.5);
      b.add(dome, couleur, {
        p: [x + (rnd() - 0.5) * r, y - rr * 0.05, z + (rnd() - 0.5) * r],
        r: [0, rnd() * 6.28, 0], s: [rr, rr * (0.25 + rnd() * 0.2), rr * (0.8 + rnd() * 0.4)],
        mat: 'mousse', mousse: 1, tint: 0,
      });
    }
  }
}
