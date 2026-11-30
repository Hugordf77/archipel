// Polygones du plan (pur, sans THREE) : hachage reproductible, découpe d'un polygone par un polygone convexe,
// décalage d'un polygone convexe vers l'intérieur. Partagés par le kit de murs et les remparts (relief des
// blocs chanfreinés) et par les chemins au sol du mode Création (world/chemins/autotile.js, qui les reprend).

// hachage entier → [0, 1)
export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Sutherland–Hodgman : polygone quelconque découpé par un polygone convexe
export function decouper(sujet, clip) {
  let out = sujet;
  const n = clip.length;
  // aire signée du découpeur : le côté « dedans » en dépend
  let aire = 0;
  for (let k = 0; k < n; k++) {
    const a = clip[k];
    const b = clip[(k + 1) % n];
    aire += a[0] * b[1] - b[0] * a[1];
  }
  const sg = aire >= 0 ? 1 : -1;
  for (let k = 0; k < n && out.length; k++) {
    const a = clip[k];
    const b = clip[(k + 1) % n];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) continue;
    const dedans = (p) => sg * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= -1e-9;
    const inp = out;
    out = [];
    for (let m = 0; m < inp.length; m++) {
      const p = inp[m];
      const q = inp[(m + 1) % inp.length];
      const pin = dedans(p);
      const qin = dedans(q);
      if (pin) out.push(p);
      if (pin !== qin) {
        const dx = q[0] - p[0];
        const dz = q[1] - p[1];
        const ex = b[0] - a[0];
        const ez = b[1] - a[1];
        const den = dx * ez - dz * ex;
        if (Math.abs(den) > 1e-12) {
          const t = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / den;
          out.push([p[0] + dx * t, p[1] + dz * t]);
        }
      }
    }
  }
  return out;
}

// Polygone convexe décalé vers l'intérieur de d (chaque côté glisse le long de sa normale, côtés gardés
// parallèles : les facettes du chanfrein sont planes). null si le polygone est trop petit pour ce décalage.
export function decaler(poly, d) {
  const n = poly.length;
  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    cx += p[0] / n;
    cz += p[1] / n;
  }
  const lignes = [];
  for (let k = 0; k < n; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % n];
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const L = Math.hypot(ex, ez);
    if (L < 1e-7) return null;
    let nx = -ez / L;
    let nz = ex / L;
    if ((cx - a[0]) * nx + (cz - a[1]) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    // distance du centre au côté : le décalage doit rester en deçà
    if ((cx - a[0]) * nx + (cz - a[1]) * nz <= d * 1.05) return null;
    lignes.push({ p: [a[0] + nx * d, a[1] + nz * d], e: [ex, ez] });
  }
  const out = [];
  for (let k = 0; k < n; k++) {
    const A = lignes[(k + n - 1) % n];
    const C = lignes[k];
    const den = A.e[0] * C.e[1] - A.e[1] * C.e[0];
    if (Math.abs(den) < 1e-12) out.push(C.p);
    else {
      const t = ((C.p[0] - A.p[0]) * C.e[1] - (C.p[1] - A.p[1]) * C.e[0]) / den;
      out.push([A.p[0] + A.e[0] * t, A.p[1] + A.e[1] * t]);
    }
  }
  // un côté retourné (côté trop court pour ce décalage) : refusé
  for (let k = 0; k < n; k++) {
    const o0 = poly[k];
    const o1 = poly[(k + 1) % n];
    const i0 = out[k];
    const i1 = out[(k + 1) % n];
    if ((o1[0] - o0[0]) * (i1[0] - i0[0]) + (o1[1] - o0[1]) * (i1[1] - i0[1]) <= 0) return null;
  }
  return out;
}
