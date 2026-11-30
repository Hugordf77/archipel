// Tissu simulé, solveur commun des vêtements (chantier « cheveux et vêtements vivants », 28/11/2026). Pur (ni
// THREE ni DOM), déterministe (pas fixe), sans allocation par image. Grille de lignes × colonnes particules,
// en anneau fermé (jupe, robe) ou en ruban, intégrée par Verlet :
//   - contraintes de distance : le long, en travers, en diagonale (le tissu ne s'étire pas), à deux rangs (il
//     résiste un peu au pli) ;
//   - lignes épinglées à leur cible, portée par un os (la taille d'une jupe suit le bassin) ;
//   - rappel doux vers la forme de repos portée par le même os (rappel[ligne], part de l'écart reprise à chaque
//     pas) : le vêtement garde sa coupe (une jupe trapèze ne retombe pas en tube), suit le corps avec retard
//     (inertie à la course, au saut, au demi-tour) et revient au calme sans trembler ;
//   - gravité, vent (pression sur la face, entraînement le long d'elle, battement propre à chaque particule) ;
//   - collisions sur des capsules du corps (cuisses, tibias…) à chaque passe : jamais de tissu dans le corps ;
//   - compression mesurée par colonne sur les lignes du bas (plis dynamiques).
// Positions en m, repère du monde. repos : positions de repos (repère de liaison du personnage), ligne par
// ligne, [x, y, z] à la suite ; M : matrice 4 × 4 (colonnes, comme THREE.Matrix4.elements) de ce repère vers
// le monde.

export const SIM = {
  pas: 1 / 120, // s : même mouvement quelle que soit la cadence d'image
  maxPas: 8, // au plus par image (au-delà, le temps est perdu : pas de rattrapage en cascade)
  iter: 4, // passes de contraintes (et de collisions) par pas
  gravite: 9.8,
  amorti: 0.025, // part de la vitesse perdue par pas (l'air, le frottement)
  pression: 1.4, // poussée du vent sur la face (m/s² par m/s de vent perpendiculaire)
  frottement: 0.3, // entraînement le long de la face (m/s² par m/s)
  battement: 0.35, // part du vent qui bat (rafales courtes, propres à chaque particule)
  pli: 0.3, // raideur des contraintes à deux rangs (0 : chiffon, 1 : carton)
  marge: 0.006, // m : le tissu reste à cette distance des capsules
  saut: 1.0, // m : une épingle qui saute plus loin en une image (téléportation) replace le tissu au repos
};

function versMonde(M, x, y, z, out, o) {
  out[o] = M[0] * x + M[4] * y + M[8] * z + M[12];
  out[o + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
  out[o + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
}

// Tissu de lignes × colonnes particules. anneau : la dernière colonne rejoint la première ; epingles : lignes
// tenues (1 : la première) ; rappel : part de rappel par ligne (tableau, une valeur par ligne) ; capsules :
// nombre de capsules réservées (posées par poserCapsule) ; R : réglages (SIM par défaut)
export function creerTissu(repos, lignes, colonnes, { anneau = false, epingles = 1, rappel = null, capsules = 0, R = SIM } = {}) {
  const n = lignes * colonnes;
  const t = {
    R,
    lignes,
    colonnes,
    anneau,
    n,
    repos: Float32Array.from(repos),
    p: new Float32Array(n * 3),
    q: new Float32Array(n * 3),
    nrm: new Float32Array(n * 3),
    cible: new Float32Array(n * 3), // forme de repos portée par l'os, fin de l'image
    depart: new Float32Array(n * 3), // la même au début de l'image (interpolée pas à pas)
    tenu: new Uint8Array(n),
    rappel: new Float32Array(lignes),
    caps: new Float32Array(Math.max(1, capsules) * 7), // [ax, ay, az, bx, by, bz, r] par capsule
    nCaps: capsules,
    compression: new Float32Array(colonnes), // par colonne, lignes du bas : 0 au repos, > 0 tissu tassé
    reste: 0,
    pret: false,
  };
  for (let i = 0; i < epingles * colonnes; i++) t.tenu[i] = 1;
  for (let l = 0; l < lignes; l++) t.rappel[l] = rappel ? rappel[l] : 0;
  const id = (l, c) => l * colonnes + c;
  const C = (c) => (anneau ? (c + colonnes) % colonnes : c);
  const a = [];
  const lien = (i, j, k) => {
    const dx = repos[i * 3] - repos[j * 3];
    const dy = repos[i * 3 + 1] - repos[j * 3 + 1];
    const dz = repos[i * 3 + 2] - repos[j * 3 + 2];
    a.push(i, j, Math.hypot(dx, dy, dz), k);
  };
  const cmax = anneau ? colonnes : colonnes - 1;
  for (let l = 0; l < lignes; l++) {
    for (let c = 0; c < colonnes; c++) {
      if (c < cmax) lien(id(l, c), id(l, C(c + 1)), 1);
      if (l + 1 < lignes) lien(id(l, c), id(l + 1, c), 1);
      if (l + 1 < lignes && c < cmax) {
        lien(id(l, c), id(l + 1, C(c + 1)), 0.7);
        lien(id(l, C(c + 1)), id(l + 1, c), 0.7);
      }
      if (l + 2 < lignes) lien(id(l, c), id(l + 2, c), R.pli);
      if (anneau ? colonnes > 4 : c + 2 < colonnes) lien(id(l, c), id(l, C(c + 2)), R.pli);
    }
  }
  const nc = a.length / 4;
  t.ca = new Int32Array(nc);
  t.cb = new Int32Array(nc);
  t.cL = new Float32Array(nc);
  t.ck = new Float32Array(nc);
  for (let i = 0; i < nc; i++) {
    t.ca[i] = a[i * 4];
    t.cb[i] = a[i * 4 + 1];
    t.cL[i] = a[i * 4 + 2];
    t.ck[i] = a[i * 4 + 3];
  }
  return t;
}

// capsule i : segment [a, b] (monde), rayon r
export function poserCapsule(t, i, ax, ay, az, bx, by, bz, r) {
  const o = i * 7;
  const c = t.caps;
  c[o] = ax;
  c[o + 1] = ay;
  c[o + 2] = az;
  c[o + 3] = bx;
  c[o + 4] = by;
  c[o + 5] = bz;
  c[o + 6] = r;
}

// Replace tout le tissu à sa forme de repos, portée par M (et sans vitesse)
export function placer(t, M) {
  for (let i = 0; i < t.n; i++) {
    const o = i * 3;
    versMonde(M, t.repos[o], t.repos[o + 1], t.repos[o + 2], t.p, o);
    t.q[o] = t.depart[o] = t.cible[o] = t.p[o];
    t.q[o + 1] = t.depart[o + 1] = t.cible[o + 1] = t.p[o + 1];
    t.q[o + 2] = t.depart[o + 2] = t.cible[o + 2] = t.p[o + 2];
  }
  t.reste = 0;
  t.pret = true;
}

// normales des particules (pression du vent) : produit des écarts aux voisines (anneau : vers l'extérieur
// si les colonnes tournent dans le sens direct vu d'en haut et les lignes descendent)
export function normalesTissu(t, out = t.nrm) {
  const { lignes, colonnes, p, anneau } = t;
  for (let l = 0; l < lignes; l++) {
    for (let c = 0; c < colonnes; c++) {
      const i = l * colonnes + c;
      const cg = anneau ? (c - 1 + colonnes) % colonnes : Math.max(c - 1, 0);
      const cd = anneau ? (c + 1) % colonnes : Math.min(c + 1, colonnes - 1);
      const g = l * colonnes + cg;
      const d = l * colonnes + cd;
      const h = Math.max(l - 1, 0) * colonnes + c;
      const b = Math.min(l + 1, lignes - 1) * colonnes + c;
      const ux = p[d * 3] - p[g * 3];
      const uy = p[d * 3 + 1] - p[g * 3 + 1];
      const uz = p[d * 3 + 2] - p[g * 3 + 2];
      const vx = p[b * 3] - p[h * 3];
      const vy = p[b * 3 + 1] - p[h * 3 + 1];
      const vz = p[b * 3 + 2] - p[h * 3 + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz) || 1;
      out[i * 3] = nx / L;
      out[i * 3 + 1] = ny / L;
      out[i * 3 + 2] = nz / L;
    }
  }
  return out;
}

// pousse les particules libres hors des capsules (rayon + marge)
function collisions(t) {
  const { p, tenu, n, caps, nCaps } = t;
  const marge = t.R.marge;
  for (let k = 0; k < nCaps; k++) {
    const o = k * 7;
    const ax = caps[o];
    const ay = caps[o + 1];
    const az = caps[o + 2];
    const ex = caps[o + 3] - ax;
    const ey = caps[o + 4] - ay;
    const ez = caps[o + 5] - az;
    const ee = ex * ex + ey * ey + ez * ez || 1e-9;
    const rr = caps[o + 6] + marge;
    for (let i = 0; i < n; i++) {
      if (tenu[i]) continue;
      const j = i * 3;
      const s = Math.min(1, Math.max(0, ((p[j] - ax) * ex + (p[j + 1] - ay) * ey + (p[j + 2] - az) * ez) / ee));
      const dx = p[j] - (ax + ex * s);
      const dy = p[j + 1] - (ay + ey * s);
      const dz = p[j + 2] - (az + ez * s);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= rr * rr) continue;
      const d = Math.sqrt(d2) || 1e-6;
      const f = rr / d;
      p[j] = ax + ex * s + dx * f;
      p[j + 1] = ay + ey * s + dy * f;
      p[j + 2] = az + ez * s + dz * f;
    }
  }
}

// Fait avancer le tissu de dt secondes. M : repère des épingles et de la forme de repos ; vent : [x, y, z]
// (m/s, monde) ; temps : horloge (s, battement). Les capsules sont celles de la fin de l'image.
export function pasTissuSim(t, M, vent, temps, dt) {
  const R = t.R;
  const { p, q, tenu, repos, n, cible, depart } = t;
  if (!t.pret) placer(t, M);
  // forme de repos portée par l'os : début (fin de l'image d'avant) et fin de cette image ; un saut
  // (téléportation, recentrage du monde) replace tout
  let saut = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    depart[o] = cible[o];
    depart[o + 1] = cible[o + 1];
    depart[o + 2] = cible[o + 2];
    versMonde(M, repos[o], repos[o + 1], repos[o + 2], cible, o);
    if (tenu[i]) saut = Math.max(saut, Math.abs(cible[o] - p[o]) + Math.abs(cible[o + 1] - p[o + 1]) + Math.abs(cible[o + 2] - p[o + 2]));
  }
  if (saut > R.saut) {
    placer(t, M);
    return t;
  }
  t.reste = Math.min(t.reste + Math.max(dt, 0), R.pas * R.maxPas);
  const nPas = Math.floor(t.reste / R.pas + 1e-9);
  const h = R.pas;
  const garde = 1 - R.amorti;
  const vh = Math.hypot(vent[0], vent[2]);
  const { ca, cb, cL, ck } = t;
  const nc = ca.length;
  for (let s = 0; s < nPas; s++) {
    const u = (s + 1) / nPas;
    const ts = temps - (nPas - 1 - s) * h;
    normalesTissu(t);
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const rx = depart[o] + (cible[o] - depart[o]) * u;
      const ry = depart[o + 1] + (cible[o + 1] - depart[o + 1]) * u;
      const rz = depart[o + 2] + (cible[o + 2] - depart[o + 2]) * u;
      if (tenu[i]) {
        q[o] = p[o];
        q[o + 1] = p[o + 1];
        q[o + 2] = p[o + 2];
        p[o] = rx;
        p[o + 1] = ry;
        p[o + 2] = rz;
        continue;
      }
      const vx = (p[o] - q[o]) / h;
      const vy = (p[o + 1] - q[o + 1]) / h;
      const vz = (p[o + 2] - q[o + 2]) / h;
      // vent propre à la particule : rafales courtes, décalées d'une particule à l'autre (le tissu bat)
      const b = 1 + R.battement * (Math.sin(ts * 8.3 + i * 1.7) * 0.6 + Math.sin(ts * 13.1 + i * 2.9) * 0.4);
      const wx = vent[0] * b - vx;
      const wy = vent[1] * b - vy + R.battement * 0.4 * Math.sin(ts * 10.7 + i * 0.9) * vh;
      const wz = vent[2] * b - vz;
      const nx = t.nrm[o];
      const ny = t.nrm[o + 1];
      const nz = t.nrm[o + 2];
      const wn = wx * nx + wy * ny + wz * nz;
      const ax = R.pression * wn * nx + R.frottement * wx;
      const ay = R.pression * wn * ny + R.frottement * wy - R.gravite;
      const az = R.pression * wn * nz + R.frottement * wz;
      const px = p[o];
      const py = p[o + 1];
      const pz = p[o + 2];
      let nxp = px + (px - q[o]) * garde + ax * h * h;
      let nyp = py + (py - q[o + 1]) * garde + ay * h * h;
      let nzp = pz + (pz - q[o + 2]) * garde + az * h * h;
      // rappel vers la forme de repos (la coupe du vêtement)
      const k = t.rappel[(i / t.colonnes) | 0];
      nxp += (rx - nxp) * k;
      nyp += (ry - nyp) * k;
      nzp += (rz - nzp) * k;
      q[o] = px;
      q[o + 1] = py;
      q[o + 2] = pz;
      p[o] = nxp;
      p[o + 1] = nyp;
      p[o + 2] = nzp;
    }
    for (let it = 0; it < R.iter; it++) {
      for (let c = 0; c < nc; c++) {
        const a = ca[c] * 3;
        const b = cb[c] * 3;
        const dx = p[b] - p[a];
        const dy = p[b + 1] - p[a + 1];
        const dz = p[b + 2] - p[a + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const ta = tenu[ca[c]] ? 0 : 1;
        const tb = tenu[cb[c]] ? 0 : 1;
        const w = ta + tb;
        if (!w) continue;
        const f = (((d - cL[c]) / d) * ck[c]) / w;
        p[a] += dx * f * ta;
        p[a + 1] += dy * f * ta;
        p[a + 2] += dz * f * ta;
        p[b] -= dx * f * tb;
        p[b + 1] -= dy * f * tb;
        p[b + 2] -= dz * f * tb;
      }
      collisions(t);
    }
  }
  t.reste -= nPas * h;
  normalesTissu(t);
  mesurerCompression(t);
  return t;
}

// compression par colonne : écart relatif des liens en travers des deux dernières lignes (tassé > 0)
function mesurerCompression(t) {
  const { lignes, colonnes, p, repos, anneau } = t;
  const l0 = Math.max(0, lignes - 2);
  for (let c = 0; c < colonnes; c++) {
    const cd = anneau ? (c + 1) % colonnes : Math.min(c + 1, colonnes - 1);
    let somme = 0;
    let nb = 0;
    for (let l = l0; l < lignes; l++) {
      const i = (l * colonnes + c) * 3;
      const j = (l * colonnes + cd) * 3;
      if (i === j) continue;
      const d = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]);
      const d0 = Math.hypot(repos[j] - repos[i], repos[j + 1] - repos[i + 1], repos[j + 2] - repos[i + 2]);
      somme += 1 - d / (d0 || 1e-6);
      nb++;
    }
    t.compression[c] = nb ? somme / nb : 0;
  }
}
