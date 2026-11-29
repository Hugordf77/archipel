// Étal du primeur (BAT-026) : comptoir de planches sur plinthe, enseigne peinte d'une pomme et d'une poire,
// quatre cagettes inclinées vers les clients (pommes, oranges, poires, prunes), gradin arrière avec un panier
// de carottes, une salade et une balance de laiton ; quatre poteaux et un auvent rayé (huit bandes, creusé
// entre les poteaux) bordé de festons aux couleurs des bandes, devant et sur les côtés ; lanterne pendue
// (verre lumineux la nuit) et tresse d'ail sous la poutre avant ; cagettes de potirons et sac de pommes de
// terre de part et d'autre ; ardoise des prix sur chevalet. Couleur de l'auvent selon la variante (v).
// Repère : pied à l'origine, face des clients vers +Z ; cotes dans physique.js.
import * as THREE from 'three';
import { Builder, G } from '../../../render/builder.js';
import { WOOD, WOOD_L, WOOD_D, CREAM, seg, lire } from '../../kit/lieux.js';
import { fiche, part, v3 } from '../../kit/fiches.js';
import physique, { COMPTOIR, POTEAUX, AUVENT } from './physique.js';

// --- palette : douce et chaude, aucun noir ------------------------------------------------------------
const BANDES = ['#f19b86', '#86c6bb', '#c4a8e0']; // corail, menthe, lilas (variante v)
const ARDOISE = '#5f6f69';
const LAITON = '#d8b06a';
const OSIER = '#c9955e';
const TOILE_SAC = '#dcc49a';
const LUEUR = '#ffd88a'; // verre de la lanterne (lumineux)
const FRUITS = [['#e9786f', '#f08a80'], ['#f39c4a', '#f6ad60'], ['#c8dc8a', '#d5e49b'], ['#b49ad8', '#c3abe2']];
const POTIRON = '#f2a65a';
const CAROTTE = '#f0954a';
const FANE = '#8fbf74';
const SALADE = '#a6d98f';
const AIL = '#f4ead8';
const POMME_T = '#d9a86c';

// boîte aux arêtes chanfreinées (chanfreins le long de Z) : 28 triangles, dix fois moins qu'une boîte ronde
function cb(w, h, d, c = 0.025) {
  const [x, y] = [w / 2, h / 2];
  const k = Math.min(c, x * 0.45, y * 0.45);
  const s = new THREE.Shape([[-x + k, -y], [x - k, -y], [x, -y + k], [x, y - k], [x - k, y], [-x + k, y], [-x, y - k], [-x, -y + k]].map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}
// feston : demi-disque plat qui pend sous son centre, face vers +Z
const feston = (r) => new THREE.CylinderGeometry(r, r, 0.022, 6, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);

export function etalPrimeur(p = {}) {
  const b = new Builder();
  const g = new Builder();
  const v = (p.v || 0) % BANDES.length;
  const { L, P, z: zc, h } = COMPTOIR;
  const zf = zc + P / 2; // face avant du comptoir

  // --- comptoir : plinthe, caisson, couvre-joints, enseigne, plateau -----------------------------------
  b.add(cb(L + 0.06, 0.1, P + 0.06), WOOD_D, { p: [0, 0.05, zc] });
  b.add(cb(L, h - 0.16, P), WOOD_L, { p: [0, 0.1 + (h - 0.16) / 2, zc] });
  for (let k = 0; k < 7; k++) b.add(new THREE.BoxGeometry(0.06, h - 0.22, 0.025), WOOD, { p: [-1.08 + k * 0.36, 0.1 + (h - 0.16) / 2, zf + 0.01] });
  b.add(cb(0.98, 0.28, 0.035, 0.04), CREAM, { p: [0, 0.54, zf + 0.04] });
  b.add(G.sphere(0.075, 10, 6), FRUITS[0][0], { p: [-0.18, 0.53, zf + 0.06], s: [1, 0.95, 0.3] });
  b.add(G.sphere(0.07, 10, 6), FRUITS[2][0], { p: [0.16, 0.52, zf + 0.06], s: [0.85, 1.15, 0.3] });
  b.add(G.cone(0.03, 0.07, 8), FANE, { p: [-0.14, 0.62, zf + 0.06], r: [0, 0, -0.9] });
  b.add(cb(L + 0.12, 0.06, P + 0.12), WOOD_L, { p: [0, h - 0.03, zc] });

  // --- quatre cagettes inclinées vers les clients ---------------------------------------------------
  const zcg = zc + 0.12;
  FRUITS.forEach(([c1, c2], k) => {
    const x = -0.87 + k * 0.58;
    const r = [0.24, 0, 0];
    b.add(cb(0.52, 0.14, 0.4), WOOD, { p: [x, h + 0.09, zcg], r });
    b.add(G.sphere(0.21, 10, 6), c1, { p: [x, h + 0.15, zcg], r, s: [1.15, 0.32, 0.85] });
    b.add(G.sphere(0.08, 8, 5), c2, { p: [x + (k % 2 ? 0.08 : -0.08), h + 0.23, zcg] });
  });

  // --- gradin arrière : panier de carottes, salade, balance -----------------------------------------
  const zg = zc - P / 2 + 0.17;
  const hg = h + 0.26;
  b.add(cb(L - 0.1, 0.26, 0.3), WOOD, { p: [0, h + 0.13, zg] });
  b.add(G.lathe([[0, hg], [0.12, hg], [0.17, hg + 0.06], [0.19, hg + 0.15], [0, hg + 0.15]], 12), OSIER, { p: [-0.75, 0, zg] });
  for (let k = 0; k < 4; k++) {
    const a = k * 1.4;
    b.add(G.cone(0.035, 0.22, 8), CAROTTE, { p: [-0.75 + Math.cos(a) * 0.07, hg + 0.2, zg + Math.sin(a) * 0.06], r: [Math.PI + 0.5 * Math.sin(a), 0, 0.5 * Math.cos(a)] });
  }
  b.add(G.sphere(0.12, 8, 5), FANE, { p: [-0.75, hg + 0.33, zg], s: [1.2, 0.6, 1] });
  b.add(G.sphere(0.15, 10, 6), SALADE, { p: [-0.1, hg + 0.11, zg], s: [1, 0.8, 1] });
  // balance : socle, colonne, fléau, deux plateaux
  const xb = 0.62;
  b.add(G.cyl(0.08, 0.09, 0.04, 10), LAITON, { p: [xb, hg + 0.02, zg] });
  b.add(G.cyl(0.014, 0.016, 0.3, 8), LAITON, { p: [xb, hg + 0.17, zg] });
  b.add(new THREE.BoxGeometry(0.42, 0.022, 0.022), LAITON, { p: [xb, hg + 0.32, zg] });
  for (const sx of [-1, 1]) {
    seg(b, LAITON, xb + sx * 0.2, hg + 0.32, zg, xb + sx * 0.2, hg + 0.17, zg, 0.006, 0.006, 4);
    b.add(G.lathe([[0, hg + 0.12], [0.07, hg + 0.13], [0.1, hg + 0.16]], 10), LAITON, { p: [xb + sx * 0.2, 0, zg] });
  }

  // --- poteaux et poutres ---------------------------------------------------------------------------
  const { x: xp, zav, zar, hav, har } = POTEAUX;
  // deux étages de sommets : l'emprise des poteaux se lit à mi-hauteur (aide « Collisions », mesure)
  const poteau = (hp) => new THREE.CylinderGeometry(0.05, 0.06, hp, 8, 2);
  for (const sx of [-1, 1]) {
    b.add(poteau(hav), WOOD_D, { p: [sx * xp, hav / 2, zav] });
    b.add(poteau(har), WOOD_D, { p: [sx * xp, har / 2, zar] });
  }
  b.add(cb(2 * xp + 0.16, 0.08, 0.08), WOOD_D, { p: [0, hav - 0.02, zav] });
  b.add(cb(2 * xp + 0.16, 0.08, 0.08), WOOD_D, { p: [0, har - 0.02, zar] });
  seg(b, WOOD_D, -xp, (hav + har) / 2 - 0.02, zar, -xp, hav - 0.02, zav, 0.03, 0.03, 6);
  seg(b, WOOD_D, xp, (hav + har) / 2 - 0.02, zar, xp, hav - 0.02, zav, 0.03, 0.03, 6);

  // --- auvent rayé, creusé entre les poteaux, et ses festons ---------------------------------------
  const pente = (har - hav) / (zav - zar);
  const zb = zar - AUVENT.ar;
  const yb = har + 0.05 + AUVENT.ar * pente;
  const za = zav + AUVENT.av;
  const ya = hav + 0.05 - AUVENT.av * pente;
  const W = 2 * xp + 0.2;
  const n = AUVENT.bandes;
  const w = W / n;
  const couleur = (k) => (k % 2 ? CREAM : BANDES[v]);
  for (let k = 0; k < n; k++) {
    const xc = -W / 2 + w * (k + 0.5);
    const bande = new THREE.BoxGeometry(w + 0.004, 0.03, 1, 1, 1, 6);
    const pos = bande.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getZ(i) + 0.5;
      const creux = AUVENT.creux * Math.sin(Math.PI * t) * (1 - (2 * (xc + pos.getX(i)) / W) ** 2 * 0.5);
      pos.setXYZ(i, xc + pos.getX(i), pos.getY(i) + yb + t * (ya - yb) - creux, zb + t * (za - zb));
    }
    bande.computeVertexNormals();
    b.add(bande, couleur(k));
    b.add(feston(w / 2 - 0.004), couleur(k), { p: [xc, ya - 0.012, za + 0.012] });
  }
  // festons des côtés, le long de la pente
  const nc = 4;
  for (const sx of [-1, 1]) for (let k = 0; k < nc; k++) {
    const t = (k + 0.5) / nc;
    b.add(feston((za - zb) / nc / 2 - 0.01), couleur(k + 1), { p: [sx * (W / 2 + 0.012), yb + t * (ya - yb) - 0.012, zb + t * (za - zb)], r: [0, (sx * Math.PI) / 2, 0] });
  }

  // --- sous la poutre avant : lanterne (verre lumineux) et tresse d'ail ----------------------------
  const yl = hav - 0.42;
  seg(b, WOOD_D, 0.9, hav - 0.06, zav, 0.9, yl + 0.16, zav, 0.008, 0.008, 4);
  b.add(G.cone(0.1, 0.08, 8), WOOD_D, { p: [0.9, yl + 0.13, zav] });
  g.add(G.sphere(0.09, 10, 6), LUEUR, { p: [0.9, yl, zav], s: [1, 1.2, 1] });
  b.add(G.cyl(0.05, 0.06, 0.04, 8), WOOD_D, { p: [0.9, yl - 0.11, zav] });
  seg(b, CREAM, -0.62, hav - 0.06, zav, -0.62, hav - 0.5, zav, 0.012, 0.012, 4);
  for (let k = 0; k < 3; k++) b.add(G.sphere(0.06, 8, 5), AIL, { p: [-0.62 + (k % 2 ? 0.05 : -0.04), hav - 0.18 - k * 0.12, zav + 0.03], s: [1, 0.9, 1] });

  // --- abords : cagettes de potirons (gauche), sac de pommes de terre (droite), ardoise ------------
  const [xg, zgd] = [-1.62, 0.28];
  b.add(cb(0.56, 0.3, 0.44), WOOD, { p: [xg, 0.15, zgd] });
  b.add(cb(0.56, 0.3, 0.44), WOOD_L, { p: [xg + 0.03, 0.45, zgd - 0.02], r: [0, 0.12, 0] });
  for (const [dx, dz, r] of [[-0.11, 0.05, 0.15], [0.14, -0.06, 0.13]]) {
    b.add(G.sphere(r, 10, 6), POTIRON, { p: [xg + dx, 0.6 + r * 0.7, zgd + dz], s: [1, 0.72, 1] });
    b.add(G.cyl(0.015, 0.02, 0.06, 8), FANE, { p: [xg + dx, 0.6 + r * 1.42, zgd + dz] });
  }
  const [xs, zs] = [1.6, 0.42];
  b.add(G.sphere(0.27, 10, 6), TOILE_SAC, { p: [xs, 0.285, zs], s: [0.95, 1.05, 0.9] });
  b.add(G.torus(0.13, 0.03, 4, 12), '#c9a876', { p: [xs, 0.545, zs], r: [Math.PI / 2, 0, 0] });
  for (const [dx, dz] of [[-0.05, 0.03], [0.06, -0.02]]) b.add(G.sphere(0.07, 8, 5), POMME_T, { p: [xs + dx, 0.605, zs + dz], s: [1, 0.85, 1] });
  // ardoise sur chevalet : deux panneaux appuyés, lignes de craie
  const [xa, za2] = [0.98, 1.42];
  b.add(cb(0.46, 0.64, 0.035, 0.03), WOOD_L, { p: [xa, 0.325, za2 + 0.07], r: [-0.2, 0, 0] });
  b.add(cb(0.46, 0.64, 0.035, 0.03), WOOD_L, { p: [xa, 0.325, za2 - 0.07], r: [0.2, 0, 0] });
  b.add(new THREE.BoxGeometry(0.38, 0.52, 0.012), ARDOISE, { p: [xa, 0.32, za2 + 0.093], r: [-0.2, 0, 0] });
  for (let k = 0; k < 3; k++) b.add(new THREE.BoxGeometry(0.24 - k * 0.04, 0.025, 0.006), CREAM, { p: [xa - k * 0.02, 0.44 - k * 0.11, za2 + 0.1 + (0.44 - k * 0.11 - 0.32) * 0.2], r: [-0.2, 0, 0] });

  return { solid: b, glow: g, obstacles: lire(physique.obstacles, p) };
}

export default fiche('BAT-026', 'etal-primeur', 'Étal du primeur', part('etal_primeur', { v: 0 }), {
  variants: v3(['Corail', 'Menthe', 'Lilas']),
  params: { v: [0, 2] },
  tags: ['village', 'marché'],
});
