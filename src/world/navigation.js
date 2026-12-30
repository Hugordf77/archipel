import * as THREE from 'three';
import { U, ORIGIN } from '../core/globals.js';
import { cielAt } from './ciel/relief.js';

// Toutes les coordonnées de ce module sont absolues. Un « fournisseur » (le gestionnaire d'îles) donne le
// relief des îles générées, quand elles sont chargées. En pleine mer : le fond, très bas.
const SEA_FLOOR = -16;
let provider = null;
let waterProvider = null;
export function setGroundProvider(fn) {
  provider = fn;
}
// niveau de l'eau (lacs et rivières des îles générées) ; la mer est à 0
export function setWaterProvider(fn) {
  waterProvider = fn;
}
export function waterLevelAt(x, z) {
  return waterProvider ? waterProvider(x, z) : 0;
}
// Hauteur de référence (m) : celle du joueur, posée à chaque image (Player, AirRide). Au-dessus d'une
// île céleste, le sol est son dessus si l'on n'est pas passé dessous ; sinon le relief d'en bas.
let groundRef = 0;
export function setGroundRef(y) {
  groundRef = y;
}
export const getGroundRef = () => groundRef;
// île céleste portant ce point à la hauteur de référence (dessus à moins de 4 m sous elle), ou null
export function cielSous(x, z) {
  return cielAt(x, z, groundRef);
}
function terrainY(x, z) {
  const s = cielSous(x, z);
  if (s) return s.top;
  const h = provider ? provider(x, z) : null;
  return h ?? SEA_FLOOR;
}
// Le relief est-il connu en (x, z) ? Faux sur une île pas encore chargée (et en pleine mer) : un objet posé
// trop tôt tomberait au fond de la mer
export const solCharge = (x, z) => !provider || provider(x, z) != null;

// Planchers posés (bâtiments visitables posés en mode Création, gameplay/poses.js ; ponton du port, PlaceDepart) : segments de largeur w,
// hauteurs y0, y1 aux deux bouts, en coordonnées absolues (format des decks des lieux) ; un plancher
// l'emporte sur le relief s'il n'est pas plus de 0,4 m dessous (comme IslandManager.heightAt).
// Pont (passage : true) : il ne compte que pour qui est à sa hauteur ; plus bas, on passe dessous. profil(t) donne alors sa
// hauteur de bout en bout, surface la matière des pas
const planchers = new Set();
// Grand ensemble bâti (château-cité, cite/murs.js) : ses sols, et ses murs lus dans une carte au lieu d'obstacles ronds.
// { sol(x, z, pieds), mur(x, z, rayon, pieds), pousser(pos, rayon, pieds) }
let bati = null;
// rang : 0 le château-cité, 1 la capitale céleste (ciel/capitale) ; ils ne se touchent pas : le premier qui répond l'emporte
const batis = [];
export function setBati(b, rang = 0) {
  batis[rang] = b;
  const l = batis.filter(Boolean);
  if (l.length < 2) bati = l[0] ?? null;
  else {
    const premier = (nom) => (...a) => {
      for (const x of l) {
        const y = x[nom](...a);
        if (y != null) return y;
      }
      return null;
    };
    bati = { sol: premier('sol'), mur: premier('mur'), pousser: (...a) => l.forEach((x) => x.pousser(...a)) };
  }
}
// Pans de toit marchables (plancher marqué toit : true) : seulement pour qui donne la hauteur de ses pieds à
// groundAt (le joueur) ; pour tous les autres appels (habitants, caméra, pose d'objets), ils n'existent pas
const toits = new Set();
const SOUS_PONT = [0.9, 1.2]; // m sous le tablier où l'on est encore dessus : depuis ses pieds, depuis la hauteur de référence
const MARCHE_TOIT = 0.4; // m : un pan jusqu'à cette hauteur au-dessus des pieds est atteignable (stepUp)
export function addPlanchers(list) {
  for (const d of list) {
    const m = d.w / 2;
    d._b = [Math.min(d.x0, d.x1) - m, Math.max(d.x0, d.x1) + m, Math.min(d.z0, d.z1) - m, Math.max(d.z0, d.z1) + m];
    (d.toit ? toits : planchers).add(d);
  }
}
export function removePlanchers(list) {
  for (const d of list) (d.toit ? toits : planchers).delete(d);
}
// hauteur du plancher d en (x, z), ou null à côté
function surPlancher(d, x, z) {
  const B = d._b;
  if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) return null;
  const dx = d.x1 - d.x0;
  const dz = d.z1 - d.z0;
  const t = ((x - d.x0) * dx + (z - d.z0) * dz) / (dx * dx + dz * dz || 1e-9);
  if (t < 0 || t > 1) return null;
  const ex = x - d.x0 - dx * t;
  const ez = z - d.z0 - dz * t;
  if (ex * ex + ez * ez > (d.w / 2) * (d.w / 2)) return null;
  if (d.profil) return d.profil(t);
  let y = d.y0 + (d.y1 - d.y0) * t - Math.sin(t * Math.PI) * (d.sag || 0);
  // toit retroussé : les bouts du faîtage se relèvent (models/kit/escalade.js)
  const C = d.courbe;
  if (C) y += C.k * (1 - t) * (((x - C.c[0]) * dz - (z - C.c[1]) * dx) ** 2 / ((dx * dx + dz * dz) * C.demi * C.demi));
  return y;
}
let _surface = 'wood'; // matière du plancher trouvé par plancherY
function plancherY(x, z, h, pieds) {
  let best = null;
  for (const d of planchers) {
    const y = surPlancher(d, x, z);
    if (y === null || y <= h - 0.4 || (best !== null && y <= best)) continue;
    if (d.passage && y > (pieds === undefined ? groundRef + SOUS_PONT[1] : pieds + SOUS_PONT[0])) continue;
    best = y;
    _surface = d.surface || 'wood';
  }
  return best;
}
// Un pan de toit traverse-t-il le corps en (x, z) : trop haut pour y monter depuis les pieds (pieds), plus
// bas que la tête (pieds + corps) ?
export function toitDevant(x, z, pieds, corps) {
  for (const d of toits) {
    const y = surPlancher(d, x, z);
    if (y !== null && y > pieds + MARCHE_TOIT && y < pieds + corps) return true;
  }
  return false;
}

// Hauteur du sol marchable et type de surface (pour les pas). Avec pieds (hauteur des pieds, m), les toits
// comptent : le sol est la plus haute surface atteignable depuis là (dans la maison, le plancher ; sur le
// toit, le toit, avec toit : true et sa pente gx, gz). Sans pieds, jamais de toit.
export function groundAt(x, z, pieds) {
  const g = solAt(x, z, pieds);
  if (pieds === undefined || !toits.size) return g;
  let best = g.y;
  let pan = null;
  for (const d of toits) {
    const y = surPlancher(d, x, z);
    if (y !== null && y > best && y <= pieds + MARCHE_TOIT) {
      best = y;
      pan = d;
    }
  }
  if (!pan) return g;
  const dx = pan.x1 - pan.x0;
  const dz = pan.z1 - pan.z0;
  const k = (pan.y1 - pan.y0) / (dx * dx + dz * dz || 1e-9);
  return { y: best, surface: 'wood', deck: true, toit: true, gx: dx * k, gz: dz * k };
}
function solAt(x, z, pieds) {
  const h = terrainY(x, z);
  const b = bati ? bati.sol(x, z, pieds ?? groundRef) : null;
  if (planchers.size) {
    const y = plancherY(x, z, b === null ? h : Math.max(h, b), pieds);
    if (y !== null) return { y: Math.max(y, h), surface: _surface, deck: true };
  }
  if (b !== null && b > h - 0.4) return { y: Math.max(b, h), surface: 'stone', deck: true };
  return { y: h, surface: h < 0.75 ? (h < -0.3 ? 'water' : 'sand') : 'grass', deck: false };
}

// Profondeur d'eau sous un point (0 si sec)
export function waterDepth(x, z) {
  if (cielSous(x, z)) return 0;
  return Math.max(0, waterLevelAt(x, z) - terrainY(x, z));
}

// Distance (m) à la mer la plus proche, au plus max : anneaux de 16 points (bruit des vagues)
export function distanceMer(x, z, max = 48) {
  const mer = (px, pz) => !cielSous(px, pz) && waterLevelAt(px, pz) <= 0.01 && terrainY(px, pz) < -0.1;
  if (mer(x, z)) return 0;
  for (let r = 4; r < max; r *= 1.5) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      if (mer(x + Math.cos(a) * r, z + Math.sin(a) * r)) return r;
    }
  }
  return max;
}

// Obstacles ronds { x, z, r } rangés dans une grille de 8 m (r ≤ 4 m). En option : haut (m, absolu), ignoré
// par qui donne la hauteur de ses pieds à pushOut ou obstacleAt et se tient au-dessus (murs sous un toit) ; bas
// (m, absolu), n'arrête que celui-là, au-dessus (souche de cheminée : rien au rez-de-chaussée) ;
// mur, repère partagé avec les pans grimpables du bâtiment (ignore peut le désigner : mur qu'on quitte)
const CELL = 8;
const grid = new Map();
const cellKey = (i, j) => i * 73856093 + j * 19349663;
let count = 0;
export function setObstacles(list) {
  grid.clear();
  count = 0;
  for (const o of list) addObstacle(o);
}
export function addObstacle(o) {
  const k = cellKey(Math.floor(o.x / CELL), Math.floor(o.z / CELL));
  let c = grid.get(k);
  if (!c) grid.set(k, (c = []));
  c.push(o);
  o._cell = k;
  count++;
  return o;
}
export function removeObstacle(o) {
  const c = grid.get(o._cell);
  if (!c) return;
  const i = c.indexOf(o);
  if (i >= 0) {
    c.splice(i, 1);
    count--;
  }
  if (!c.length) grid.delete(o._cell);
}
export function addObstacles(list) {
  for (const o of list) addObstacle(o);
}
export function removeObstacles(list) {
  for (const o of list) removeObstacle(o);
}
export function obstacleCount() {
  return count;
}
// parcourt les obstacles proches de (x, z)
function near(x, z, fn) {
  const i0 = Math.floor(x / CELL);
  const j0 = Math.floor(z / CELL);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const c = grid.get(cellKey(i, j));
      // obstacles des îles célestes (ymin) : seulement pour qui est dessus ; ymax : pas pour qui marche
      // sur une île posée plus haute
      if (c) for (const o of c) if ((o.ymin === undefined || groundRef > o.ymin) && (o.ymax === undefined || groundRef < o.ymax) && fn(o)) return true;
    }
  }
  return false;
}

// Tronc grimpable porté par un obstacle (o.grimpe = { kind, x, y, z, rot, sc, def }, def au format grimpe
// des physique.js : docs/modeles-arborescence.md) en coordonnées du monde : axe [x, y, z, r] du pied
// vers le haut, hauteur du sommet et pose. Même passage du modèle au monde que les instances d'îles
// (rotation rot autour de y, puis échelle sc, pied en (x, y, z)).
export function troncMonde(g) {
  const c = Math.cos(g.rot);
  const s = Math.sin(g.rot);
  const pts = g.def.tronc.map(([x, y, z, r]) => [g.x + (x * c + z * s) * g.sc, g.y + y * g.sc, g.z + (-x * s + z * c) * g.sc, r * g.sc]);
  return { kind: g.kind, pts, sommetY: g.y + g.def.sommet.y * g.sc, pose: g.def.sommet.pose };
}

// Tronc monde d'un obstacle grimpable, calculé une fois et gardé sur son objet grimpe (propriété non
// énumérable _monde) : même identité d'une image à l'autre tant que l'obstacle existe (il revient avec
// lui à la repousse). En plus de troncMonde : l'obstacle et son rayon (encombrement, m), dont le
// personnage sort en quittant le tronc.
function troncDe(o) {
  const g = o.grimpe;
  let t = g._monde;
  if (!t) {
    t = troncMonde(g);
    t.obstacle = o;
    t.encombrement = o.r;
    Object.defineProperty(g, '_monde', { value: t, configurable: true });
  }
  return t;
}

// Troncs grimpables des obstacles présents dont le pied est à moins de rayon (m, ≤ 8) de (x, z) :
// remplit out (vidé d'abord) avec leurs troncs monde (troncDe) et le renvoie. Un tronc disparaît avec son
// obstacle (île déchargée, arbre coupé).
export function troncsProches(x, z, rayon, out = []) {
  out.length = 0;
  const r2 = rayon * rayon;
  near(x, z, (o) => {
    if (o.grimpe) {
      const dx = o.x - x;
      const dz = o.z - z;
      if (dx * dx + dz * dz < r2) out.push(troncDe(o));
    }
    return false;
  });
  return out;
}

// Obstacles dont le bord passe à moins de rayon (m, ≤ 8) de (x, z) : remplit out (vidé d'abord) et le renvoie
export function obstaclesProches(x, z, rayon, out = []) {
  out.length = 0;
  near(x, z, (o) => {
    const dx = o.x - x;
    const dz = o.z - z;
    const r = rayon + o.r;
    if (dx * dx + dz * dz < r * r) out.push(o);
    return false;
  });
  return out;
}

// Pans de mur grimpables (gameplay/poses.js, physique.js des bâtiments : escalade.murs), en coordonnées
// absolues : segment a → b au nu du mur, normale n vers l'extérieur, bas, bord du toit à chaque bout (ya, yb),
// débord, pente du toit vers l'intérieur. Même objet d'une image à l'autre tant que le bâtiment est posé.
const pansMur = new Set();
export function addMurs(list) {
  for (const p of list) pansMur.add(p);
}
export function removeMurs(list) {
  for (const p of list) pansMur.delete(p);
}
// pans dont le segment passe à moins de rayon (m) de (x, z) : remplit out (vidé d'abord) et le renvoie
export function mursProches(x, z, rayon, out = []) {
  out.length = 0;
  for (const p of pansMur) {
    const dx = p.bx - p.ax;
    const dz = p.bz - p.az;
    const t = Math.min(1, Math.max(0, ((x - p.ax) * dx + (z - p.az) * dz) / (dx * dx + dz * dz)));
    const ex = x - p.ax - dx * t;
    const ez = z - p.az - dz * t;
    if (ex * ex + ez * ez < rayon * rayon) out.push(p);
  }
  return out;
}

// obstacle à ne pas compter : celui qu'on quitte (ou tout son mur), ou plus bas que les pieds
const passe = (o, ignore, pieds) => (ignore !== null && (o === ignore || o.mur === ignore)) || (pieds !== undefined && o.haut !== undefined && pieds >= o.haut) || (o.bas !== undefined && !(pieds >= o.bas));

// Peut-on se tenir en (x, z) en venant d'une hauteur fromY, après un pas de longueur dist ?
export function canStand(x, z, fromY, dist) {
  const g = groundAt(x, z);
  if (!g.deck && waterDepth(x, z) > 0.32) return false;
  const slope = (g.y - fromY) / Math.max(dist, 0.001);
  if (Math.abs(g.y - fromY) > 0.08 && Math.abs(slope) > 1.45) return false;
  return true;
}

// Repousse un cercle (joueur) hors des obstacles (sauf ignore : le tronc que le joueur vient de quitter)
export function pushOut(pos, radius = 0.32, ignore = null, pieds = undefined) {
  bati?.pousser(pos, radius, pieds ?? groundRef);
  near(pos.x, pos.z, (o) => {
    if (passe(o, ignore, pieds)) return false;
    const dx = pos.x - o.x;
    const dz = pos.z - o.z;
    const r = o.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r && d2 > 1e-8) {
      const d = Math.sqrt(d2);
      pos.x = o.x + (dx / d) * r;
      pos.z = o.z + (dz / d) * r;
    }
    return false;
  });
}

// Premier obstacle qui chevauche le cercle (x, z, radius), ou null (ignore : obstacle à ne pas compter)
let found = null;
export function obstacleAt(x, z, radius = 0.32, ignore = null, pieds = undefined) {
  found = bati?.mur(x, z, radius, pieds ?? groundRef) ?? null;
  if (found) return found;
  near(x, z, (o) => {
    if (passe(o, ignore, pieds)) return false;
    const dx = x - o.x;
    const dz = z - o.z;
    const r = o.r + radius;
    if (dx * dx + dz * dz < r * r) {
      found = o;
      return true;
    }
    return false;
  });
  return found;
}

export function blockedByObstacle(x, z, radius = 0.32) {
  if (bati?.mur(x, z, radius, groundRef)) return true;
  return near(x, z, (o) => {
    if (o.bas !== undefined) return false;
    const dx = x - o.x;
    const dz = z - o.z;
    const r = o.r + radius;
    return dx * dx + dz * dz < r * r;
  });
}

// Rayon souris → sol, en tenant compte de la courbure du monde (marche le long du rayon)
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _co = new THREE.Vector3();
export function pickGround(raycaster) {
  // rayon en coordonnées locales (caméra) → absolues
  _o.copy(raycaster.ray.origin).add(ORIGIN);
  _d.copy(raycaster.ray.direction);
  const origin = _co.copy(U.uCurveOrigin.value).add(ORIGIN);
  const dir = U.uCurveDir.value;
  const k = U.uCurvature.value;
  const ks = U.uCurveSide.value;
  const curvedY = (x, z) => {
    const dx = x - origin.x;
    const dz = z - origin.z;
    const along = Math.max(dx * dir.x + dz * dir.y, 0);
    const side = dx * -dir.y + dz * dir.x;
    return groundAt(x, z).y - k * (along * along + ks * side * side);
  };
  let prevT = 0;
  for (let t = 0.5; t < 400; t += t < 40 ? 0.25 : t < 120 ? 1 : 3) {
    const x = _o.x + _d.x * t;
    const y = _o.y + _d.y * t;
    const z = _o.z + _d.z * t;
    if (y < curvedY(x, z)) {
      // affinage par dichotomie
      let a = prevT;
      let b = t;
      for (let i = 0; i < 12; i++) {
        const m = (a + b) / 2;
        const mx = _o.x + _d.x * m;
        const my = _o.y + _d.y * m;
        const mz = _o.z + _d.z * m;
        if (my < curvedY(mx, mz)) b = m;
        else a = m;
      }
      const x2 = _o.x + _d.x * b;
      const z2 = _o.z + _d.z * b;
      return new THREE.Vector3(x2, groundAt(x2, z2).y, z2);
    }
    prevT = t;
  }
  return null;
}

// Position écran (px) d'un point du monde, en appliquant la courbure
export function projectCurved(p, camera, width, height, out = new THREE.Vector3()) {
  const origin = U.uCurveOrigin.value;
  const dir = U.uCurveDir.value;
  const lx = p.x - ORIGIN.x;
  const lz = p.z - ORIGIN.z;
  const dx = lx - origin.x;
  const dz = lz - origin.z;
  const along = Math.max(dx * dir.x + dz * dir.y, 0);
  const side = dx * -dir.y + dz * dir.x;
  out.set(lx, p.y - U.uCurvature.value * (along * along + U.uCurveSide.value * side * side), lz);
  out.project(camera);
  const visible = out.z < 1 && out.z > -1;
  out.x = (out.x * 0.5 + 0.5) * width;
  out.y = (-out.y * 0.5 + 0.5) * height;
  out.visible = visible;
  return out;
}
