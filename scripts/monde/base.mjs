// Terrain de départ des montagnes : le continent de l'utilisateur (terres gagnées sur la mer) gardé, ses coups de
// pinceau et ses formes d'essai retirés, fleuve ouvert d'une rive à l'autre et rive sud d'un seul tenant.
import { lireCouche, versJSON, formaterCouche, cleDe } from '../../src/world/edition/couche.js';
import { CARREAU_T, PAS_T, LOIN, PROFOND, AUTO, natureDe } from '../../src/world/edition/terres.js';
import { buildPlan, buildPlanMer } from '../../src/world/islands/gen/plan.js';
import { sectionsMer } from '../../src/world/islands/gen/mer.js';
import { ARCHIPEL } from '../../src/world/archipel.js';
import { FLEUVE, ESTUAIRES, RIVE_SUD, REGION } from './fleuve.mjs';

const surSegment = (x, z, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1e-9)));
  return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
};
// distance signée (m) au bord d'un polygone, positive dedans
export function dansPolygone(P, x, z) {
  let d = Infinity;
  let dedans = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    d = Math.min(d, surSegment(x, z, P[j], P[i])[0]);
    if (P[i][1] > z !== P[j][1] > z && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) dedans = !dedans;
  }
  return dedans ? d : -d;
}
// distance (m) à la rive du fleuve, positive dehors
export function rive(x, z) {
  let d = Infinity;
  for (const axe of [FLEUVE, ...ESTUAIRES]) {
    for (let k = 1; k < axe.length; k++) {
      const [e, t] = surSegment(x, z, axe[k - 1], axe[k]);
      d = Math.min(d, e - (axe[k - 1][2] * (1 - t) + axe[k][2] * t));
    }
  }
  return d;
}

export function couchePropre(json) {
  const c = lireCouche({ ...json, relief: { carreaux: {} }, formes: [], eaux: [] });
  const [x0, z0, x1, z1] = REGION;
  for (let gj = Math.ceil(z0 / PAS_T); gj <= z1 / PAS_T; gj++) {
    for (let gi = Math.ceil(x0 / PAS_T); gi <= x1 / PAS_T; gi++) {
      const ti = Math.floor(gi / CARREAU_T);
      const tj = Math.floor(gj / CARREAU_T);
      let t = c.terres.get(cleDe(ti, tj));
      if (!t) c.terres.set(cleDe(ti, tj), (t = { d: new Int16Array(CARREAU_T * CARREAU_T).fill(LOIN * 10), n: new Uint8Array(CARREAU_T * CARREAU_T).fill(AUTO) }));
      const k = (gj - tj * CARREAU_T) * CARREAU_T + gi - ti * CARREAU_T;
      const x = gi * PAS_T;
      const z = gj * PAS_T;
      const avant = t.d[k] / 10;
      const sud = dansPolygone(RIVE_SUD, x, z);
      const d = Math.max(LOIN, Math.min(PROFOND, Math.min(Math.max(avant, sud), rive(x, z))));
      t.d[k] = Math.round(d * 10);
      if (d > LOIN && (t.n[k] === AUTO || sud > 0)) t.n[k] = natureDe(0, 5);
    }
  }
  c.version++;
  return c;
}

// relief sans montagnes sur la région (4 m) : B hauteur, M part laissée au pinceau (0 : rivières et lieux d'origine)
export function base(json) {
  const c = couchePropre(json);
  const [x0, z0, x1, z1] = REGION;
  const w = (x1 - x0) / 4 + 1;
  const h = (z1 - z0) / 4 + 1;
  const B = new Float32Array(w * h).fill(-16);
  const M = new Uint8Array(w * h).fill(255);
  const poser = (p, cx, cz, ile) => {
    for (let j = 0; j < p.n; j++) {
      const gj = Math.round((cz - p.ext + j * 4 - z0) / 4);
      if (gj < 0 || gj >= h) continue;
      for (let i = 0; i < p.n; i++) {
        const gi = Math.round((cx - p.ext + i * 4 - x0) / 4);
        if (gi < 0 || gi >= w) continue;
        const k = gj * w + gi;
        const q = j * p.n + i;
        if (p.H[q] > B[k]) B[k] = p.H[q];
        if (ile && p.M[q] < 255 && p.H[q] > -1) M[k] = Math.min(M[k], p.M[q]);
      }
    }
  };
  for (const d of ARCHIPEL.islands) if (d.x + d.r > x0 && d.x - d.r < x1 && d.z + d.r > z0 && d.z - d.r < z1) poser(buildPlan(d, c), d.x, d.z, true);
  for (const d of sectionsMer(c)) if (d.x + 256 > x0 && d.x - 256 < x1 && d.z + 256 > z0 && d.z - 256 < z1) poser(buildPlanMer(d, c), d.x, d.z, false);
  return { c, B, M, w, h, texte: formaterCouche(versJSON(c)) };
}
