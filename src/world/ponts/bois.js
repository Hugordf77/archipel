// Dessin d'une passerelle de chêne (données : ponts.js) : deux poutres équarries qui suivent le dos d'âne, planches posées en
// travers, garde-corps à poteaux chevillés, deux chevalets dans l'eau et deux culées de pierre. Même contrat que pierre.js :
// une liste de pièces { u, faire(b, niv, hasard) }, niveaux 0 (près), 1, 2 (loin).
import * as THREE from 'three';
import { C, CHAINE, PIERRES, PIERRES_S, T0, nuance } from '../../models/kit/maison/matiere.js';
import { boisPlein, bloc } from '../../models/kit/maison/pieces.js';
import { repere } from './ponts.js';
import { atelier, assises, cadrer, milieu, pavage, rect, sensDe } from './pierre.js';

const HUMIDE = new THREE.Color('#3f3a2c');
const GRIS = new THREE.Color('#9a9080'); // chêne grisé par le soleil et la pluie

const PLANS = new WeakMap();
export function piecesBois(P) {
  let L = PLANS.get(P);
  if (!L) PLANS.set(P, (L = calculer(P, repere(P))));
  return L;
}

function calculer(P, R) {
  const A = atelier(P);
  const { rnd, out, add, tirer } = A;
  const D = P.larg / 2;
  const E = P.culees;
  // bas des bois : noircis et moussus près de l'eau
  const mouille = (c, x, y) => { if (y < P.eau + 0.7) c.lerp(HUMIDE, 0.6 * Math.min(1, (P.eau + 0.7 - y) / 0.6)); };
  const vert = (x, y) => Math.max(0, 0.7 * (1 - Math.abs(y - P.eau - 0.35) / 0.55));
  // pièce de bois d'un point à l'autre, w × e ; au loin, une boîte à six faces
  const bois = (u, a, b0, w, e, col, { loin = false, mousse = vert } = {}) => add(u, (b, niv, hasard) => {
    if (niv > 1 && !loin) return;
    const ey = new THREE.Vector3().subVectors(b0, a);
    const l = ey.length();
    ey.normalize();
    const ref = Math.abs(ey.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const ex = new THREE.Vector3().crossVectors(ey, ref).normalize();
    const ez = new THREE.Vector3().crossVectors(ex, ey);
    const g = niv > 1 ? new THREE.BoxGeometry(w, l, e).toNonIndexed() : boisPlein(w, l, e, hasard);
    b.add(cadrer(g, new THREE.Vector3().addVectors(a, b0).multiplyScalar(0.5).toArray(), ex.toArray(), ey.toArray(), ez.toArray()), col, { ...T0, colorFn: mouille, mousse });
  });
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const pt = (u, dy, v) => { const { n } = sensDe(R, u); return V3(u + n[0] * dy, R.y(u) + n[1] * dy, v); };
  const chene = (hex, gris = 0.25) => nuance(hex, rnd, 0.01, 0.05, 0.05).lerp(GRIS, gris * (0.5 + rnd()));

  // --- culées de pierre : murs, pavage ---------------------------------------------------------------------------------
  const Dc = D + 0.22;
  const Dv = Dc + 0.014; // jusqu'au mortier du mur voisin : aucun jour à l'angle
  for (const s of [-1, 1]) {
    const [u0, u1] = s < 0 ? [R.a, -E] : [E, R.b];
    const bas = Math.min(R.fond(u0), R.fond(u1)) - 0.7;
    const haut = Math.min(R.y(u0), R.y(u1)) - 0.06;
    for (const sg of [1, -1]) {
      const F = [[0, 0, sg * Dc], [sg, 0, 0], [0, 1, 0], [0, 0, sg]];
      const [x0, x1] = sg > 0 ? [u0, u1] : [-u1, -u0];
      for (const [q] of assises(x0, x1, bas, haut, P.bloc, rnd)) A.pierre(milieu(q)[0] * sg, q, F, tirer(milieu(q)[1] < P.eau + 0.5 ? PIERRES_S : PIERRES), 0.06);
      A.fond((u0 + u1) / 2, [[[x0, bas], [x1, bas], [x1, R.y(sg * x1) - 0.05], [x0, R.y(sg * x0) - 0.05]]], 0.012, F);
    }
    // face tournée vers le torrent
    const Ff = [[s * E, 0, 0], [0, 0, s], [0, 1, 0], [-s, 0, 0]];
    for (const [q] of assises(-Dc, Dc, bas, R.y(E * s) - 0.42, P.bloc, rnd)) A.pierre(s * (E + 0.05), q, Ff, tirer(milieu(q)[1] < P.eau + 0.5 ? PIERRES_S : CHAINE), 0.07);
    A.fond(s * (E + 0.05), [[[-Dv, bas], [Dv, bas], [Dv, R.y(E * s) - 0.05], [-Dv, R.y(E * s) - 0.05]]], 0.012, Ff);
    pavage(P, A, u0 + (s < 0 ? 0.05 : 0.02), u1 - (s < 0 ? 0.02 : 0.05), Dc);
    // bordure basse de part et d'autre, et une borne à chaque coin
    const n = Math.round((u1 - u0) / 0.55);
    for (const sg of [1, -1]) {
      for (let k = 0; k < n; k++) {
        const u = u0 + ((u1 - u0) * (k + 0.5)) / n;
        const { t, n: m, l } = sensDe(R, u);
        const col = nuance(CHAINE[k % 3], rnd);
        add(u, (b, niv) => { if (niv < 2) b.add(cadrer(bloc(rect(0.24, 0.3), ((u1 - u0) / n) * l - 0.02, 0.04), [u, R.y(u) + 0.03, sg * (Dc - 0.08)], [0, 0, 1], t, m), col, { ...T0, mousse: 0.4 }); });
      }
      const u = s < 0 ? R.a + 0.15 : R.b - 0.15;
      add(u, (b, niv) => { if (niv < 2) b.add(cadrer(bloc(rect(0.34, 0.34), 1.5, 0.07), [u, R.y(u) + 0.05, sg * (Dc - 0.05)], [0, 0, 1], [0, 1, 0], [-1, 0, 0]), CHAINE[1], { ...T0, mousse: (x, y) => Math.max(0.12, 0.7 - (y - R.y(u)) * 1.1) }); });
    }
  }

  // --- poutres, d'une culée à l'autre, par longueurs droites ------------------------------------------------------------
  const nP = 12;
  for (const v of [-D + 0.28, D - 0.28]) for (let k = 0; k < nP; k++) {
    const [a, b] = [-E - 0.35 + ((2 * E + 0.7) * k) / nP, -E - 0.35 + ((2 * E + 0.7) * (k + 1)) / nP];
    bois((a + b) / 2, pt(a - 0.03, -0.26, v), pt(b + 0.03, -0.26, v), 0.26, 0.34, C.POUTRE_F, { loin: true, mousse: 0.12 });
  }

  // --- planches : largeurs inégales, une fente entre elles, bouts jamais tout à fait alignés -------------------------------
  for (let u = -E - 0.12; u < E + 0.1;) {
    const w = 0.2 + rnd() * 0.09;
    const c = u + w / 2;
    const [g, d, dy] = [D + 0.06 + rnd() * 0.07, D + 0.06 + rnd() * 0.07, (rnd() - 0.5) * 0.012];
    const { t, n } = sensDe(R, c);
    const col = chene(rnd() < 0.5 ? C.PLANCHER : C.CAISSE, 0.4);
    const moisi = rnd() < 0.18 ? 0.35 : 0.06;
    add(c, (b, niv, hasard) => {
      if (niv > 1) return;
      // largeur le long du pont, fil en travers ; dessus à la hauteur du tablier
      b.add(cadrer(boisPlein(w - 0.014, g + d, 0.075, hasard), [c - n[0] * 0.0375, R.y(c) - 0.0375 + dy, (g - d) / 2], t, [0, 0, 1], [t[1], -t[0], 0]), col, { ...T0, mousse: (x, y, z) => moisi * Math.min(1, Math.abs(z) / D) });
    });
    u += w;
  }
  for (let k = 0; k < nP; k++) {
    const u = -E + (2 * E * (k + 0.5)) / nP;
    const { t, n, l } = sensDe(R, u);
    add(u, (b, niv) => { if (niv > 1) b.add(cadrer(new THREE.BoxGeometry(P.larg + 0.14, ((2 * E) / nP) * l + 0.02, 0.09).toNonIndexed(), [u, R.y(u) - 0.05, 0], [0, 0, 1], t, n), C.PLANCHER, T0); });
  }

  // --- garde-corps : poteaux contre les poutres, main courante, lisse -------------------------------------------------------
  const nT = 11;
  const pos = Array.from({ length: nT + 1 }, (_, i) => -E + 0.15 + ((2 * E - 0.3) * i) / nT);
  for (const sg of [1, -1]) {
    const v = sg * (D + 0.02);
    pos.forEach((u, i) => {
      bois(u, V3(u, R.y(u) - 0.48, v), V3(u, R.y(u) + 1.1, v), 0.13, 0.13, chene(C.POUTRE), { loin: true });
      // chapeau du poteau, cheville du pied
      bois(u, V3(u, R.y(u) + 1.1, v), V3(u, R.y(u) + 1.16, v), 0.17, 0.17, C.POUTRE_F);
      add(u, (b, niv) => { if (!niv) b.add(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 6).rotateX(Math.PI / 2).toNonIndexed(), C.RIVE, { ...T0, p: [u, R.y(u) - 0.24, v + sg * 0.08] }); });
      if (!i) return;
      const a = pos[i - 1];
      const m = (a + u) / 2;
      bois(m, V3(a, R.y(a) + 1.0, v), V3(u, R.y(u) + 1.0, v), 0.13, 0.09, chene(C.POUTRE, 0.45), { loin: true, mousse: 0.08 });
      bois(m, V3(a, R.y(a) + 0.52, v), V3(u, R.y(u) + 0.52, v), 0.07, 0.11, chene(C.POUTRE_F), { loin: true, mousse: 0.05 });
    });
  }

  // --- chevalets : pieux inclinés, chapeau et croix de Saint-André ----------------------------------------------------------
  for (const p of P.piles) {
    const y = R.y(p.u) - 0.43;
    const b0 = R.fond(p.u) - 0.7;
    const pieu = (sg, h, dx = 0) => V3(p.u + dx, h, sg * (D - 0.18 + (y - h) * 0.13));
    bois(p.u, V3(p.u, y - 0.14, -D - 0.22), V3(p.u, y - 0.14, D + 0.22), 0.28, 0.28, C.POUTRE_F, { loin: true });
    for (const sg of [1, -1]) {
      bois(p.u, pieu(sg, b0), pieu(sg, y - 0.26), 0.27, 0.27, C.POUTRE, { loin: true });
      bois(p.u, pieu(-sg, Math.max(P.eau + 0.12, b0 + 0.9), sg * 0.17), pieu(sg, y - 0.42, sg * 0.17), 0.13, 0.09, C.RIVE);
    }
  }
  return out;
}
