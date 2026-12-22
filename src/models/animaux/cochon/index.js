// Cochon (ANI-029) : espèce de la faune des îles, franchement cartoon (demande de l'utilisateur, 22/12/2026). Modèle léger du
// catalogue et des bêtes lointaines ; de près, le jeu montre la version sculptée sous Blender (entities/fauna/BetesModeles.js,
// scripts/modeles/animaux/blender/cochon.py), dont il reprend les volumes : corps en boule, grosse tête ronde, groin en bouton,
// joues rebondies, oreilles en triangle, pattes courtes, queue en tire-bouchon, collier bleu et cloche.
import * as THREE from 'three';
import { limb, surface, hull, leafGeo, patch, union, grille } from '../../kit/formes.js';
import { eye, collier, legs, HOOF, HOOF_SMOOTH } from '../../kit/accessoires.js';
import { G } from '../../../render/builder.js';
import { part } from '../../kit/pieces.js';
import { fiche, species } from '../../kit/fiches.js';

const ROSE = '#f4b9ab';
const VIF = '#ea9189';
const COU = 1.12; // inclinaison du cou vers l'avant (rad)
const PIVOT = [0, 0.4, 0.09];
const T = (x, y, z) => [x, y - PIVOT[1], z - PIVOT[2]];

const corps = union([
  { c: [0, 0.4, -0.06], rad: [0.248, 0.24, 0.325], n: 2.1 },
  { c: [0, 0.395, -0.215], rad: [0.225, 0.218, 0.18], n: 2.1, k: 0.1 },
  { c: [0, 0.42, 0.11], rad: [0.205, 0.205, 0.16], n: 2.1, k: 0.1 },
], { centre: [0, 0.4, -0.06], rad: [0.25, 0.24, 0.34] });
const tete = union([
  { c: T(0, 0.56, 0.335), rad: [0.2, 0.185, 0.172], n: 2.05 },
  { c: T(0, 0.505, 0.42), rad: [0.15, 0.115, 0.105], n: 2.1, k: 0.08 },
  { c: T(0.118, 0.478, 0.395), rad: [0.082, 0.076, 0.085], k: 0.055 },
  { c: T(-0.118, 0.478, 0.395), rad: [0.082, 0.076, 0.085], k: 0.055 },
], { centre: T(0, 0.54, 0.35), rad: [0.2, 0.19, 0.18] });
const versCorps = (x, y, z) => [x / 0.25, (y - 0.4) / 0.24, (z + 0.06) / 0.34];
const OREILLE = leafGeo(10, 6, 0.5);
const OREILLE_LITE = leafGeo(6, 3, 0.5);

function cochon(lite = false) {
  const body = part((b) => {
    grille(b, corps, lite ? 16 : 24, lite ? 10 : 16, { axe: [0, 0, 1], haut: [0, 1, 0], bandes: [[Infinity, ROSE, 0]] });
    // taches teintées par la robe
    for (const [p, s, g] of [[[-0.2, 0.56, -0.08], [0.42, 0.4], 1], [[0.2, 0.5, -0.21], [0.4, 0.38], 2], [[-0.23, 0.36, -0.22], [0.22, 0.2], 3], [[0.22, 0.42, 0.05], [0.2, 0.19], 4]]) {
      patch(b, corps, versCorps(...p), s, g, { lift: lite ? 0.012 : 0.006, seg: lite ? 10 : 22, couronnes: lite ? [1] : [0.5, 1] });
    }
  }, [0, 0, 0]);
  const head = part((b) => {
    hull(b, ROSE, surface([0, 0, 0], [0.17, 0.19, 0.17], 2.1), lite ? 10 : 16, lite ? 6 : 10, { p: [0, 0.05, 0.08], r: [COU, 0, 0], tint: 0 });
    grille(b, tete, lite ? 14 : 26, lite ? 10 : 18, { axe: [0, 0, 1], haut: [0, 1, 0], bandes: [[Infinity, ROSE, 0]] });
    collier(b, COU, 0.115, [0.182, 0.18], 0.018, { k: 0.9, lite });
    hull(b, VIF, surface([0, 0, 0], [0.084, 0.069, 0.05], 2.35), lite ? 10 : 18, lite ? 6 : 10, { p: T(0, 0.508, 0.522), r: [-0.12, 0, 0], tint: 0 });
    for (const s of [-1, 1]) {
      b.add(G.sphere(1, 8, 6), '#8a3f40', { p: T(s * 0.03, 0.51, 0.568), s: [0.0125, 0.02, 0.008], tint: 0 });
      eye(b, ...T(s * 0.112, 0.6, 0.478), 0.031, null, lite ? 0 : 2);
      const e = lite ? OREILLE_LITE : OREILLE;
      b.add(s > 0 ? e : e.clone().scale(-1, 1, 1), VIF, { p: T(s * 0.155, 0.765, 0.335), s: [0.1, 0.07, 0.03], r: [0.2, 0, s * 1.05], tint: 0 });
    }
    if (!lite) limb(b, '#b5605d', [-1, -0.5, 0, 0.5, 1].map((t) => T(t * 0.1, 0.434 + 0.03 * t * t, 0.505 - 0.03 * t * t)), [0.003, 0.004, 0.004, 0.004, 0.003], { sides: 5, rings: 6, end: 'round' });
  }, PIVOT, 'head');
  // tire-bouchon
  const tail = part((b) => {
    const n = lite ? 9 : 18;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = t * Math.PI * 3.2;
      const r = 0.044 * Math.min(1, t * 3.3) * (1 - 0.3 * t);
      pts.push([r * Math.sin(a), r * (1 - Math.cos(a)) * 0.9, 0.01 - 0.135 * t]);
    }
    limb(b, VIF, pts, pts.map((_, i) => 0.0205 - 0.012 * (i / n)), { sides: lite ? 5 : 8, rings: n, end: 'round' });
  }, [0, 0.49, -0.37], 'tail');
  return [body, head, ...legs({ x: 0.113, zf: 0.122, zb: -0.228, hip: 0.3, color: ROSE, hoof: '#4a3d3a', hoofH: 0.05, hoofRound: true, hoofGeo: lite ? HOOF : HOOF_SMOOTH,
    radii: [0.08, 0.066, 0.058, 0.054], sides: lite ? 6 : 12, rings: lite ? 3 : 5,
    front: [[0, 0, 0], [0, -0.12, 0.002], [0, -0.2, 0.003], [0, -0.262, 0.004]], back: [[0, 0, 0], [0, -0.12, -0.006], [0, -0.2, -0.006], [0, -0.262, 0]] }), tail];
}

export const espece = {
  speed: 0.5, scale: 1, shadow: true, graze: 0.62, muzzle: new THREE.Vector3(...T(0, 0.46, 0.57)).toArray(), top: 0.84,
  coats: [['Rose', '#d9695f'], ['Pie noire', '#4a4148'], ['Roux', '#9c4a2e']],
  parts: () => cochon(),
  // au-delà de 20 m du joueur, la version allégée (mêmes pièces)
  lod: () => cochon(true), lodDist: 20,
};

export default fiche('ANI-029', 'cochon', 'Cochon', species('cochon', espece), { budget: { triangles: 6000, lod: 2200 } });
