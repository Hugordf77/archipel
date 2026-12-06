// Mèches simulées (06/12/2026 ; demande : « une vraie physique de cheveux réelle style unreal engine mais en
// gardant cette coupe »). Pur (ni THREE ni DOM), sans allocation par image. Même principe que les cheveux
// d'Unreal (Groom) : une courbe guide par mèche, simulée, que les cheveux affichés suivent
// (cheveuxVivants.js). Chaque mèche est une chaîne de NOEUDS points, du pied à la pointe, dans le repère de
// la tête (pose de liaison, origine au pivot de la tête) :
//   - les TENUS premiers points sont plantés dans la calotte, les autres sont libres ;
//   - rappel vers la coiffure, raide au pied et souple à la pointe : au calme, la coupe est exactement celle du
//     modèle ; le pli se propage du pied vers la pointe (chaque segment veut garder son angle avec le précédent) ;
//   - longueur gardée : une mèche plie, elle ne s'étire pas ;
//   - inertie : la tête qui bouge laisse les mèches derrière elle (part `inertie` de son mouvement) ;
//   - poids : la coiffure est dessinée tête droite ; penchée ou renversée (roulade), les mèches tombent ;
//   - air : poussée du vent ressenti (vent du monde moins vitesse de la tête), qui croît avec sa vitesse, et onde
//     de battement qui court le long de la mèche ;
//   - voisines : deux mèches côte à côte s'entraînent (la chevelure bouge en masse, pas en 29 fils) ;
//   - collisions : ellipsoïdes de la tête (crâne, calotte, oreilles) et boules du corps (cou, épaules, dos). Un
//     point qui touche déjà un volume dans la coiffure garde sa distance de repos : la collision ne décoiffe pas.

export const NOEUDS = 7;
export const TENUS = 2;

export const SIM_MECHES = {
  pas: 1 / 240, // s
  maxPas: 24, // au-delà de 0,1 s d'image, le temps est perdu
  gravite: 9.8,
  pli: 260, // rappel vers l'angle de repos avec le segment précédent (1/s²)
  voisin: 45, // rappel vers l'écart moyen des voisines (1/s²)
  voisinV: 2.5, // et vers leur vitesse (1/s)
  ecartMax: 0.6, // écart à la coiffure, au plus, en part de la longueur libre de la mèche
  durcit: 3, // le rappel croît avec l'écart (facteur 1 + durcit à l'écart maximal) : jamais de butée sèche
  saut: 1.5, // m : une tête qui saute plus loin en une image (téléportation) recoiffe tout
  vMax: 9, // m/s : vitesse d'un point par rapport à la tête, au plus
};

// Réglages par groupe : k = [pied, pointe] rappel vers la coiffure (1/s²), zeta amortissement relatif, inertie
// (part du mouvement de la tête ressentie), poids (part du poids), vent (poussée), bat (part du vent qui bat),
// w (rad/s, battement)
export const REGLAGES = {
  frange: { k: [900, 260], zeta: 0.3, inertie: 0.5, poids: 0.6, vent: 0.95, bat: 0.4, w: 10 },
  cotes: { k: [950, 300], zeta: 0.32, inertie: 0.5, poids: 0.65, vent: 0.95, bat: 0.35, w: 8.7 },
  nuque: { k: [800, 220], zeta: 0.36, inertie: 0.6, poids: 0.8, vent: 0.75, bat: 0.3, w: 7 },
  dessus: { k: [1100, 330], zeta: 0.28, inertie: 0.5, poids: 0.5, vent: 1.15, bat: 0.4, w: 11 },
  epi: { k: [1000, 300], zeta: 0.25, inertie: 0.55, poids: 0.5, vent: 1.2, bat: 0.45, w: 11.5 },
};

// repos : par mèche, NOEUDS points [x, y, z] à la suite ; groupes : nom du groupe de chaque mèche ;
// ellipsoides : [{ c, r }] fixes dans le repère de la tête ; boules : [{ c, r }] au repos (même repère), déplacées
// à chaque image par poserBoule
export function creerMeches(repos, groupes, { ellipsoides = [], boules = [], R = SIM_MECHES, reglages = REGLAGES } = {}) {
  const nb = groupes.length;
  const n = nb * NOEUDS;
  const s = {
    R, nb, n,
    repos: Float32Array.from(repos),
    p: Float32Array.from(repos),
    v: new Float32Array(n * 3), // vitesse absolue, au facteur `inertie` près (repère de la tête)
    avant: new Float32Array(n * 3),
    L: new Float32Array(n), // longueur du segment qui arrive au point
    k: new Float32Array(n),
    am: new Float32Array(n),
    max: new Float32Array(nb),
    g: groupes.map((x) => reglages[x]),
    phase: Float32Array.from(groupes, (_, i) => (i * 2.399963) % 6.283185),
    voisins: new Int16Array(nb * 3).fill(-1),
    ell: ellipsoides.map((e) => ({ c: [...e.c], r: [...e.r], min: new Float32Array(n) })),
    boules: boules.map((b) => ({ c: [...b.c], av: [...b.c], cib: [...b.c], r: b.r, min: new Float32Array(n) })),
    q: [0, 0, 0, 1],
    pret: false,
  };
  const P = s.repos;
  for (let m = 0; m < nb; m++) {
    const G = s.g[m];
    let libre = 0;
    for (let i = 0; i < NOEUDS; i++) {
      const a = m * NOEUDS + i;
      const o = a * 3;
      if (i) s.L[a] = Math.hypot(P[o] - P[o - 3], P[o + 1] - P[o - 2], P[o + 2] - P[o - 1]);
      if (i >= TENUS) libre += s.L[a];
      const u = Math.max(0, (i - TENUS) / (NOEUDS - 1 - TENUS));
      // raideur en progression géométrique du pied à la pointe
      s.k[a] = G.k[0] * (G.k[1] / G.k[0]) ** u;
      s.am[a] = 2 * G.zeta * Math.sqrt(s.k[a]);
      for (const e of s.ell) {
        const d = Math.hypot((P[o] - e.c[0]) / e.r[0], (P[o + 1] - e.c[1]) / e.r[1], (P[o + 2] - e.c[2]) / e.r[2]);
        e.min[a] = Math.min(1, d);
      }
      for (const b of s.boules) b.min[a] = Math.min(b.r, Math.hypot(P[o] - b.c[0], P[o + 1] - b.c[1], P[o + 2] - b.c[2]));
    }
    s.max[m] = libre * R.ecartMax;
    // trois mèches voisines : milieux les plus proches, à moins de 14 cm
    const mi = (m * NOEUDS + 4) * 3;
    const l = [];
    for (let j = 0; j < nb; j++) {
      if (j === m) continue;
      const o = (j * NOEUDS + 4) * 3;
      l.push([Math.hypot(P[o] - P[mi], P[o + 1] - P[mi + 1], P[o + 2] - P[mi + 2]), j]);
    }
    l.sort((a, b) => a[0] - b[0]);
    for (let j = 0; j < 3; j++) if (l[j] && l[j][0] < 0.14) s.voisins[m * 3 + j] = l[j][1];
  }
  return s;
}

// centre de la boule i du corps, repère de la tête, à la fin de l'image
export function poserBoule(s, i, x, y, z) {
  const c = s.boules[i].cib;
  c[0] = x;
  c[1] = y;
  c[2] = z;
}

// tout à la coiffure, sans vitesse
export function recoiffer(s) {
  s.p.set(s.repos);
  s.v.fill(0);
  for (const b of s.boules) for (let k = 0; k < 3; k++) b.c[k] = b.av[k] = b.cib[k];
  return s;
}

// (x, y, z) tourné par l'inverse du quaternion q
function tourneInv(q, x, y, z, out) {
  const qx = -q[0], qy = -q[1], qz = -q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  out[0] = x + qw * tx + qy * tz - qz * ty;
  out[1] = y + qw * ty + qz * tx - qx * tz;
  out[2] = z + qw * tz + qx * ty - qy * tx;
  return out;
}

const _dep = [0, 0, 0];
const _ven = [0, 0, 0];
const _gr = [0, 0, 0];

// Fait avancer les mèches de dt secondes. q : orientation de la tête dans le monde [x, y, z, w] à la fin de
// l'image ; dep : déplacement du pivot de la tête pendant l'image (m, monde) ; vent : vent du monde (m/s) ;
// temps : horloge (s, battement)
export function pasMeches(s, q, dep, vent, temps, dt) {
  const { R, nb, p, v, repos, k, am, avant } = s;
  if (!(dt > 0)) return s;
  if (!s.pret || Math.hypot(dep[0], dep[1], dep[2]) > R.saut || dt > 0.25) {
    s.pret = true;
    s.q = [...q];
    return recoiffer(s);
  }
  const n = Math.min(R.maxPas, Math.ceil(dt / R.pas - 1e-9));
  const h = Math.min(dt, R.pas * R.maxPas) / n;
  // rotation de la tête pendant l'image, dans son repère : vecteur rotation de q0⁻¹ q1
  const a = s.q;
  const sg = a[0] * q[0] + a[1] * q[1] + a[2] * q[2] + a[3] * q[3] < 0 ? -1 : 1;
  const bx = q[0] * sg, by = q[1] * sg, bz = q[2] * sg, bw = q[3] * sg;
  const rw = a[3] * bw + a[0] * bx + a[1] * by + a[2] * bz;
  const rx = a[3] * bx - a[0] * bw - a[1] * bz + a[2] * by;
  const ry = a[3] * by + a[0] * bz - a[1] * bw - a[2] * bx;
  const rz = a[3] * bz - a[0] * by + a[1] * bx - a[2] * bw;
  const sn = Math.hypot(rx, ry, rz);
  const f = sn > 1e-9 ? (2 * Math.atan2(sn, rw)) / sn / dt : 0;
  const ox = rx * f, oy = ry * f, oz = rz * f; // vitesse de rotation (rad/s, repère de la tête)
  tourneInv(q, dep[0] / dt, dep[1] / dt, dep[2] / dt, _dep); // vitesse du pivot, repère de la tête
  tourneInv(q, vent[0], vent[1], vent[2], _ven);
  tourneInv(q, 0, -R.gravite, 0, _gr);
  _gr[1] += R.gravite; // la coiffure est dessinée sous son poids, tête droite
  for (let c = 0; c < 4; c++) s.q[c] = q[c];
  // vent ressenti : vent du monde moins la vitesse de la tête
  const ax = _ven[0] - _dep[0], ay = _ven[1] - _dep[1], az = _ven[2] - _dep[2];
  const va = Math.sqrt(ax * ax + ay * ay + az * az);
  const pli = R.pli * h * h; // même raideur quel que soit le pas
  const trav = 0.45 * va / (va + 0.5);
  for (const b of s.boules) for (let c = 0; c < 3; c++) b.av[c] = b.c[c];
  for (let pas = 0; pas < n; pas++) {
    const u = (pas + 1) / n;
    const ts = temps - (n - 1 - pas) * h;
    for (const b of s.boules) for (let c = 0; c < 3; c++) b.c[c] = b.av[c] + (b.cib[c] - b.av[c]) * u;
    for (let m = 0; m < nb; m++) {
      const G = s.g[m];
      const gi = G.inertie;
      const ph = s.phase[m];
      const o0 = m * NOEUDS;
      for (let i = TENUS; i < NOEUDS; i++) {
        const j = o0 + i;
        const o = j * 3;
        avant[o] = p[o];
        avant[o + 1] = p[o + 1];
        avant[o + 2] = p[o + 2];
        // vitesse de la tête en ce point (solide), part ressentie ; v − t : vitesse par rapport à la tête
        const tx = (_dep[0] + oy * p[o + 2] - oz * p[o + 1]) * gi;
        const ty = (_dep[1] + oz * p[o] - ox * p[o + 2]) * gi;
        const tz = (_dep[2] + ox * p[o + 1] - oy * p[o]) * gi;
        const ex = p[o] - repos[o];
        const ey = p[o + 1] - repos[o + 1];
        const ez = p[o + 2] - repos[o + 2];
        const kr = k[j] * (1 + (R.durcit * (ex * ex + ey * ey + ez * ez)) / (s.max[m] * s.max[m]));
        // battement : le long du vent et en travers, une onde qui court vers la pointe
        const b1 = 1 + G.bat * Math.sin(ts * G.w + ph - i * 0.75);
        const b2 = G.bat * trav * Math.sin(ts * G.w * 0.63 + ph * 1.7 - i * 0.6 + 1.1);
        const ca = G.vent * (0.25 + va * 0.11) * ((i - TENUS + 1) / (NOEUDS - TENUS));
        let fx = ca * (ax * b1 + b2 * az) + _gr[0] * G.poids - kr * ex - am[j] * (v[o] - tx);
        let fy = ca * (ay * b1 + b2 * va * 0.6) + _gr[1] * G.poids - kr * ey - am[j] * (v[o + 1] - ty);
        let fz = ca * (az * b1 - b2 * ax) + _gr[2] * G.poids - kr * ez - am[j] * (v[o + 2] - tz);
        for (let c = 0; c < 3; c++) {
          const w = s.voisins[m * 3 + c];
          if (w < 0) break;
          const oj = (w * NOEUDS + i) * 3;
          fx += (R.voisin * (p[oj] - repos[oj] - ex) + R.voisinV * (v[oj] - v[o])) / 3;
          fy += (R.voisin * (p[oj + 1] - repos[oj + 1] - ey) + R.voisinV * (v[oj + 1] - v[o + 1])) / 3;
          fz += (R.voisin * (p[oj + 2] - repos[oj + 2] - ez) + R.voisinV * (v[oj + 2] - v[o + 2])) / 3;
        }
        // la vitesse absolue tourne à l'envers de la tête, dans le repère de la tête
        let dx = v[o] + (fx + v[o + 1] * oz - v[o + 2] * oy) * h - tx;
        let dy = v[o + 1] + (fy + v[o + 2] * ox - v[o] * oz) * h - ty;
        let dz = v[o + 2] + (fz + v[o] * oy - v[o + 1] * ox) * h - tz;
        const vr = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const c = vr > R.vMax ? R.vMax / vr : 1;
        p[o] += dx * c * h;
        p[o + 1] += dy * c * h;
        p[o + 2] += dz * c * h;
      }
      contraintes(s, m, o0, pli);
      // vitesse gardée : celle du chemin fait, contraintes comprises
      for (let i = TENUS; i < NOEUDS; i++) {
        const o = (o0 + i) * 3;
        v[o] = (p[o] - avant[o]) / h + (_dep[0] + oy * avant[o + 2] - oz * avant[o + 1]) * gi;
        v[o + 1] = (p[o + 1] - avant[o + 1]) / h + (_dep[1] + oz * avant[o] - ox * avant[o + 2]) * gi;
        v[o + 2] = (p[o + 2] - avant[o + 2]) / h + (_dep[2] + ox * avant[o + 1] - oy * avant[o]) * gi;
      }
    }
  }
  return s;
}

// pli, écart maximal, collisions et longueur d'une mèche, du pied vers la pointe
function contraintes(s, m, o0, pli) {
  const { p, repos, L } = s;
  const max = s.max[m];
  for (let i = TENUS; i < NOEUDS; i++) {
    const j = o0 + i;
    const o = j * 3;
    // direction du segment précédent, au repos (a) et maintenant (b) ; rotation la plus courte de a vers b,
    // appliquée au segment de repos : l'angle que la mèche veut garder
    const l0 = L[j - 1] || 1e-6;
    const ax = (repos[o - 3] - repos[o - 6]) / l0;
    const ay = (repos[o - 2] - repos[o - 5]) / l0;
    const az = (repos[o - 1] - repos[o - 4]) / l0;
    const bx = (p[o - 3] - p[o - 6]) / l0;
    const by = (p[o - 2] - p[o - 5]) / l0;
    const bz = (p[o - 1] - p[o - 4]) / l0;
    const sx = repos[o] - repos[o - 3];
    const sy = repos[o + 1] - repos[o - 2];
    const sz = repos[o + 2] - repos[o - 1];
    const c = ax * bx + ay * by + az * bz;
    const wx = ay * bz - az * by;
    const wy = az * bx - ax * bz;
    const wz = ax * by - ay * bx;
    const d = c > -0.95 ? (wx * sx + wy * sy + wz * sz) / (1 + c) : 0;
    p[o] += (p[o - 3] + sx * c + (wy * sz - wz * sy) + wx * d - p[o]) * pli;
    p[o + 1] += (p[o - 2] + sy * c + (wz * sx - wx * sz) + wy * d - p[o + 1]) * pli;
    p[o + 2] += (p[o - 1] + sz * c + (wx * sy - wy * sx) + wz * d - p[o + 2]) * pli;
    const ex = p[o] - repos[o];
    const ey = p[o + 1] - repos[o + 1];
    const ez = p[o + 2] - repos[o + 2];
    const e = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (e > max) {
      p[o] = repos[o] + (ex * max) / e;
      p[o + 1] = repos[o + 1] + (ey * max) / e;
      p[o + 2] = repos[o + 2] + (ez * max) / e;
    }
    // longueur et collisions se disputent le point : trois passes, la collision a le dernier mot
    longueur(p, o, L[j]);
    for (let it = 0; it < 3 && heurter(s, j, o); it++) if (it < 2) longueur(p, o, L[j]);
  }
}

// ramène le point o à la distance l du précédent
function longueur(p, o, l) {
  const dx = p[o] - p[o - 3];
  const dy = p[o + 1] - p[o - 2];
  const dz = p[o + 2] - p[o - 1];
  const f = l / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6);
  p[o] = p[o - 3] + dx * f;
  p[o + 1] = p[o - 2] + dy * f;
  p[o + 2] = p[o - 1] + dz * f;
}

// pousse le point j hors des volumes ; vrai s'il a bougé
function heurter(s, j, o) {
  const p = s.p;
  let touche = false;
  for (const e of s.ell) {
    const x = (p[o] - e.c[0]) / e.r[0];
    const y = (p[o + 1] - e.c[1]) / e.r[1];
    const z = (p[o + 2] - e.c[2]) / e.r[2];
    const d = Math.sqrt(x * x + y * y + z * z);
    const min = e.min[j];
    if (d >= min - 1e-6 || d < 1e-6) continue;
    const f = min / d;
    p[o] = e.c[0] + x * f * e.r[0];
    p[o + 1] = e.c[1] + y * f * e.r[1];
    p[o + 2] = e.c[2] + z * f * e.r[2];
    touche = true;
  }
  for (const b of s.boules) {
    const x = p[o] - b.c[0];
    const y = p[o + 1] - b.c[1];
    const z = p[o + 2] - b.c[2];
    const d = Math.sqrt(x * x + y * y + z * z);
    const min = b.min[j];
    if (d >= min - 1e-6 || d < 1e-6) continue;
    const f = min / d;
    p[o] = b.c[0] + x * f;
    p[o + 1] = b.c[1] + y * f;
    p[o + 2] = b.c[2] + z * f;
    touche = true;
  }
  return touche;
}
