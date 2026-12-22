// Carte 3D (M) : caméra de la vue d'oiseau, module pur (ni Three.js ni DOM ; testé par tests/carte3d.test.js).
//
// État de la carte : { cx, cz } point visé au sol (coordonnées absolues, m), azimut (même convention que
// CameraRig : la caméra est en cible + (sin azimut, cos azimut) × recul), inclinaison (rad, 0 = horizon,
// π/2 = à la verticale) et altitude (m au-dessus du sol visé).
//
// Une « pose » de caméra est { pos: {x, y, z}, vise: {x, y, z} } en coordonnées absolues. La montée et la
// descente interpolent entre deux poses en coordonnées sphériques autour du point visé : visée, azimut,
// inclinaison et logarithme du recul. Le recul passe ainsi de 15 m à 1 km sans à-coup, et la caméra décrit un
// arc au lieu de traverser le relief en ligne droite.

export const CARTE = {
  montee: 1.6, // s : durée de la montée (et de la descente)
  altitude: 900, // m : altitude de départ de la vue d'oiseau
  altMin: 60,
  altMax: 5000,
  inclinaison: (55 * Math.PI) / 180,
  inclMin: (28 * Math.PI) / 180,
  inclMax: (88 * Math.PI) / 180,
  marge: 300, // m : la cible peut sortir de l'emprise de cette marge
  garde: 25, // m : la caméra reste au moins à cette hauteur au-dessus du sol sous elle
  vitesse: 0.9, // déplacement : part de l'altitude parcourue par seconde, touche tenue
  rotation: 1.6, // rad/s au clavier
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
export const angleCourt = (a) => a - TAU * Math.round(a / TAU);

// courbe douce (départ et arrivée sans vitesse)
export const doux = (t) => {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
};

export function etatInitial(cx, cz, azimut = 0) {
  return { cx, cz, azimut, inclinaison: CARTE.inclinaison, altitude: CARTE.altitude };
}

// recul (m) le long du regard pour une altitude donnée
export const recul = (e) => e.altitude / Math.sin(e.inclinaison);

// pose de la caméra pour un état ; sol(x, z) : hauteur du sol (m ; la mer compte pour 0), facultatif
export function poseCarte(e, sol = null) {
  const gy = sol ? Math.max(0, sol(e.cx, e.cz)) : 0;
  const d = recul(e);
  const cp = Math.cos(e.inclinaison);
  const pos = { x: e.cx + Math.sin(e.azimut) * cp * d, y: gy + Math.sin(e.inclinaison) * d, z: e.cz + Math.cos(e.azimut) * cp * d };
  if (sol) pos.y = Math.max(pos.y, Math.max(0, sol(pos.x, pos.z)) + CARTE.garde);
  return { pos, vise: { x: e.cx, y: gy, z: e.cz } };
}

// coordonnées sphériques d'une pose autour de son point visé
export function spherique(p) {
  const dx = p.pos.x - p.vise.x;
  const dy = p.pos.y - p.vise.y;
  const dz = p.pos.z - p.vise.z;
  const d = Math.max(1e-3, Math.hypot(dx, dy, dz));
  return { vise: p.vise, azimut: Math.atan2(dx, dz), inclinaison: Math.asin(clamp(dy / d, -1, 1)), d };
}

// pose entre a (t = 0) et b (t = 1) ; la visée prend un peu d'avance sur le recul
export function entre(a, b, t) {
  const k = doux(t);
  const kv = doux(Math.min(1, t * 1.25));
  const A = spherique(a);
  const B = spherique(b);
  const vise = {
    x: A.vise.x + (B.vise.x - A.vise.x) * kv,
    y: A.vise.y + (B.vise.y - A.vise.y) * kv,
    z: A.vise.z + (B.vise.z - A.vise.z) * kv,
  };
  const az = A.azimut + angleCourt(B.azimut - A.azimut) * k;
  const inc = A.inclinaison + (B.inclinaison - A.inclinaison) * k;
  const d = Math.exp(Math.log(A.d) + (Math.log(B.d) - Math.log(A.d)) * k);
  const cp = Math.cos(inc);
  return { pos: { x: vise.x + Math.sin(az) * cp * d, y: vise.y + Math.sin(inc) * d, z: vise.z + Math.cos(az) * cp * d }, vise };
}

// bornes : altitude, inclinaison, cible dans l'emprise (bounds : { minX, maxX, minZ, maxZ })
export function borner(e, bounds) {
  e.altitude = clamp(e.altitude, CARTE.altMin, CARTE.altMax);
  e.inclinaison = clamp(e.inclinaison, CARTE.inclMin, CARTE.inclMax);
  e.azimut = angleCourt(e.azimut);
  if (bounds) {
    e.cx = clamp(e.cx, bounds.minX - CARTE.marge, bounds.maxX + CARTE.marge);
    e.cz = clamp(e.cz, bounds.minZ - CARTE.marge, bounds.maxZ + CARTE.marge);
  }
  return e;
}

// déplacement dans le repère de l'écran : ax vers la droite, ay vers le haut de l'écran (−1 à 1, déjà
// multipliés par la durée) ; la vitesse suit l'altitude
export function deplacer(e, ax, ay) {
  const v = e.altitude * CARTE.vitesse;
  // avant à l'écran = de la caméra vers la cible, au sol ; droite à l'écran
  const fx = -Math.sin(e.azimut);
  const fz = -Math.cos(e.azimut);
  const rx = -fz;
  const rz = fx;
  e.cx += (fx * ay + rx * ax) * v;
  e.cz += (fz * ay + rz * ax) * v;
  return e;
}

// glisser à la souris : le sol suit le pointeur (dxPx, dyPx : déplacement du pointeur en pixels ; hauteur :
// hauteur de l'écran en pixels ; fov : champ vertical en degrés)
export function glisser(e, dxPx, dyPx, hauteur, fov) {
  const mParPx = (2 * recul(e) * Math.tan((fov * Math.PI) / 360)) / Math.max(1, hauteur);
  const v = e.altitude * CARTE.vitesse;
  const ay = (dyPx * mParPx) / Math.max(0.35, Math.sin(e.inclinaison)) / v;
  const ax = (-dxPx * mParPx) / v;
  return deplacer(e, ax, ay);
}

export function tourner(e, dAzimut, dInclinaison = 0) {
  e.azimut = angleCourt(e.azimut + dAzimut);
  e.inclinaison = clamp(e.inclinaison + dInclinaison, CARTE.inclMin, CARTE.inclMax);
  return e;
}

export function zoomer(e, facteur) {
  e.altitude = clamp(e.altitude * facteur, CARTE.altMin, CARTE.altMax);
  return e;
}
