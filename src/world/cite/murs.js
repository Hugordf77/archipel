// Murs du château-cité : une carte au demi-mètre, calculée sur le dessin (scripts/modeles/chateau/murs.mjs). En chaque point :
// distance au mur le plus proche (négative dedans) et hauteur du dessus de ce mur. On glisse le long des murs, on se tient sur
// ceux où l'on atterrit. Module pur ; branché sur la navigation par world/env/chateau.js.
import { versCite, solCite } from './plan.js';

const DEBOUT = 0.5; // m : pieds au plus de tant sous le dessus d'un mur, on est dessus

export function lireMurs(tampon) {
  const [w, h, u0, n0, pas] = new Int32Array(tampon, 0, 5);
  return { w, h, u0: u0 / 100, n0: n0 / 100, pas: pas / 100, d: new Int8Array(tampon, 20, w * h), haut: new Uint16Array(tampon.slice(20 + w * h, 20 + 3 * w * h)) };
}
export async function chargerMurs(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`murs de la cité : ${r.status}`);
  return lireMurs(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

export class Batisse {
  constructor() {
    this.murs = null;
    this.bloc = { x: 0, z: 0, r: 0 }; // obstacle rendu à la navigation : toujours le même objet
  }

  // indice de la case la plus proche, ou -1 hors de la carte
  case(u, v) {
    const m = this.murs;
    const i = Math.round((u - m.u0) / m.pas);
    const j = Math.round((-v - m.n0) / m.pas);
    return i < 1 || j < 1 || i > m.w - 2 || j > m.h - 2 ? -1 : j * m.w + i;
  }

  // distance au mur (m), interpolée
  distance(u, v) {
    const m = this.murs;
    const a = (u - m.u0) / m.pas;
    const b = (-v - m.n0) / m.pas;
    const i = Math.floor(a);
    const j = Math.floor(b);
    if (i < 0 || j < 0 || i > m.w - 2 || j > m.h - 2) return 12;
    const [p, q, k, d] = [a - i, b - j, j * m.w + i, m.d];
    return ((d[k] * (1 - p) + d[k + 1] * p) * (1 - q) + (d[k + m.w] * (1 - p) + d[k + m.w + 1] * p) * q) / 10;
  }

  // dessus du mur en (x, z) : -Infinity là où il n'y en a pas
  dessus(x, z) {
    if (!this.murs) return -Infinity;
    const [u, v] = versCite(x, z);
    const k = this.case(u, v);
    return k < 0 || this.murs.d[k] > 0 ? -Infinity : this.murs.haut[k] / 100;
  }

  // sol pour qui a les pieds à la hauteur ref, ou null
  sol(x, z, ref) {
    const [u, v] = versCite(x, z);
    const y = solCite(u, v);
    const t = this.dessus(x, z);
    return t > -Infinity && ref >= t - DEBOUT ? Math.max(t, y ?? t) : y;
  }

  // mur à moins de rayon de (x, z) pour qui a les pieds à ref, ou null
  mur(x, z, rayon, ref) {
    if (!this.murs) return null;
    const [u, v] = versCite(x, z);
    const k = this.case(u, v);
    if (k < 0 || ref >= this.murs.haut[k] / 100 - 0.1) return null;
    const d = this.distance(u, v);
    if (d >= rayon) return null;
    const [gx, gz] = this.pente(u, v);
    const o = this.bloc;
    [o.x, o.z, o.d, o.gx, o.gz] = [x - gx * d, z - gz * d, d, gx, gz];
    return o;
  }

  // direction (monde) qui s'éloigne du mur
  pente(u, v) {
    const e = this.murs.pas;
    const gu = this.distance(u + e, v) - this.distance(u - e, v);
    const gv = this.distance(u, v + e) - this.distance(u, v - e);
    const l = Math.hypot(gu, gv);
    return l < 1e-6 ? [0, 0] : [gu / l, -gv / l];
  }

  pousser(pos, rayon, ref) {
    const o = this.mur(pos.x, pos.z, rayon, ref);
    if (!o) return;
    const s = Math.min(1, rayon - o.d);
    pos.x += o.gx * s;
    pos.z += o.gz * s;
  }
}
