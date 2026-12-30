// CAPITALE CÉLESTE (24/12/2026, demande de l'utilisateur : « un biome immense voire paradisiaque dans les airs [...] des cités célestes
// impressionnantes », puis « Capitale visitable ») : sa place, son sol et ses murs. Module pur.
//
// Tout est calculé sur le dessin (scripts/modeles/ile-ciel/blender/exporter.py, puis murs.py) : une carte du sol au mètre
// (pré, terrasses, escaliers), une du dessous de l'île, et une des murs au demi-mètre (distance au mur, dessus du mur), comme
// au château (world/cite/murs.js). Le sol entre dans cielAt (ciel/relief.js, setIlesSculptees), les murs dans la navigation (setBati).
export const CAPITALE = { id: 'capitale-celeste', name: 'La Capitale céleste', x: 2248, z: -5568, alt: 1250 };
export const PRE = 11; // m au-dessus d'alt : le pré au pied des remparts
export const BOITE = [-325, -240, 355, 255]; // x0, z0, x1, z1 autour du centre
const DEBOUT = 0.5; // m : pieds au plus de tant sous le dessus d'un mur, on est dessus
const VIDE = 65535;

// en-tête (256 octets de JSON) puis les cartes
const entete = (t) => JSON.parse(new TextDecoder().decode(new Uint8Array(t, 0, 256)));
export function lireSol(t) {
  const e = entete(t);
  return { ...e, h_: new Uint16Array(t, 256, e.w * e.h), b_: new Uint16Array(t, 256 + 2 * e.w * e.h, e.w4 * e.h4) };
}
export function lireMurs(t) {
  const e = entete(t);
  const n = e.w * e.h;
  return { ...e, d: new Int8Array(t, 256, n), haut: new Uint16Array(t, 256 + n + (n % 2), n) };
}

export class SolCapitale {
  constructor(place = CAPITALE) {
    this.c = place;
    this.carte = null;
    this.murs = null;
    this.bloc = { x: 0, z: 0, r: 0 }; // obstacle rendu à la navigation : toujours le même objet
  }

  // --- sol (ciel/relief.js) ---
  // hauteur (m, absolue) du sol en (x, z), ou null hors de l'île ; au bord, le point le plus proche
  dessus(x, z) {
    const m = this.carte;
    if (!m) return null;
    const a = x - this.c.x - m.x0;
    const b = z - this.c.z - m.z0;
    const i = Math.floor(a);
    const j = Math.floor(b);
    if (i < 0 || j < 0 || i > m.w - 2 || j > m.h - 2) return null;
    const k = j * m.w + i;
    const [p, q, H] = [a - i, b - j, m.h_];
    const pres = H[k + (p > 0.5 ? 1 : 0) + (q > 0.5 ? m.w : 0)];
    if (pres === VIDE) return null;
    const v = (n) => (H[n] === VIDE ? pres : H[n]);
    return this.c.alt + m.base + m.unite * ((v(k) * (1 - p) + v(k + 1) * p) * (1 - q) + (v(k + m.w) * (1 - p) + v(k + m.w + 1) * p) * q);
  }

  dessous(x, z) {
    const m = this.carte;
    const i = Math.round((x - this.c.x - m.x0) / m.pas4);
    const j = Math.round((z - this.c.z - m.z0) / m.pas4);
    const v = i < 0 || j < 0 || i >= m.w4 || j >= m.h4 ? VIDE : m.b_[j * m.w4 + i];
    return v === VIDE ? this.c.alt - 30 : this.c.alt + m.base + m.unite * v;
  }

  // pour cielAt : { top, bottom, ile }, ou null. ref : hauteur de qui regarde. Sous l'île, ou dans une de ses arches, elle
  // n'est pas son sol ; dans la ville, un rempart plus haut que lui reste un mur, jamais un trou vers la mer
  essai(x, z, ref = Infinity) {
    const top = this.dessus(x, z);
    if (top === null) return null;
    const pre = this.c.alt + PRE;
    if (top - 4 >= ref && !(top > pre + 2.5 && ref > pre - 3)) return null;
    return { top, bottom: this.dessous(x, z), ile: this.c };
  }

  // --- murs (navigation.js, setBati) ---
  case(x, z) {
    const m = this.murs;
    if (!m) return -1;
    const i = Math.round((x - this.c.x - m.x0) / m.pas);
    const j = Math.round((z - this.c.z - m.z0) / m.pas);
    return i < 1 || j < 1 || i > m.w - 2 || j > m.h - 2 ? -1 : j * m.w + i;
  }
  hautMur(k) {
    return this.c.alt + this.murs.base + this.murs.unite * this.murs.haut[k];
  }
  distance(x, z) {
    const m = this.murs;
    const a = (x - this.c.x - m.x0) / m.pas;
    const b = (z - this.c.z - m.z0) / m.pas;
    const i = Math.floor(a);
    const j = Math.floor(b);
    if (i < 0 || j < 0 || i > m.w - 2 || j > m.h - 2) return 12;
    const [p, q, k, d] = [a - i, b - j, j * m.w + i, m.d];
    return ((d[k] * (1 - p) + d[k + 1] * p) * (1 - q) + (d[k + m.w] * (1 - p) + d[k + m.w + 1] * p) * q) / 10;
  }
  // dessus du bâtiment en (x, z), -Infinity là où il n'y en a pas (ou vu de trop bas : ref)
  toit(x, z, ref = Infinity) {
    const k = ref < this.c.alt + PRE - 6 ? -1 : this.case(x, z);
    return k < 0 || this.murs.d[k] > 0 ? -Infinity : this.hautMur(k);
  }
  // sol bâti pour qui a les pieds à ref : pavés et marches, ou le toit si l'on est dessus ; null ailleurs
  sol(x, z, ref) {
    if (ref < this.c.alt + PRE - 6) return null;
    const t = this.toit(x, z);
    const y = this.dessus(x, z);
    const pave = y !== null && y > this.c.alt + PRE + 2.5 ? y : null;
    return t > -Infinity && ref >= t - DEBOUT ? Math.max(t, pave ?? t) : pave;
  }
  mur(x, z, rayon, ref) {
    if (ref < this.c.alt + PRE - 6) return null;
    const k = this.case(x, z);
    if (k < 0) return null;
    const d = this.distance(x, z);
    if (d >= rayon || ref >= this.hautMur(k) - 0.1) return null;
    const e = this.murs.pas;
    const gx = this.distance(x + e, z) - this.distance(x - e, z);
    const gz = this.distance(x, z + e) - this.distance(x, z - e);
    const l = Math.hypot(gx, gz) || 1;
    const o = this.bloc;
    [o.x, o.z, o.d, o.gx, o.gz] = [x - (gx / l) * d, z - (gz / l) * d, d, gx / l, gz / l];
    return o;
  }
  pousser(pos, rayon, ref) {
    const o = this.mur(pos.x, pos.z, rayon, ref);
    if (!o) return;
    const s = Math.min(1, rayon - o.d);
    pos.x += o.gx * s;
    pos.z += o.gz * s;
  }
}
