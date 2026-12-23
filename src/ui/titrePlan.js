import { GABARIT } from '../models/personnage/gabarit.js';

// Écran-titre, logique pure (tests/adosse.test.js) : le plan de caméra. L'enfant adossé à son arbre, à droite de l'image,
// regarde vers la gauche, où s'ouvrent le paysage et le menu ; au départ de la partie, la caméra recule et tourne
// derrière lui jusqu'à celle du jeu, d'un seul mouvement.
//   az : angle de la caméra autour de lui, depuis la direction de son regard ; h : hauteur visée au-dessus de ses pieds ;
//   cote : visée décalée vers la gauche de l'image (part de la distance) ; champ : en degrés, en plus de celui du jeu
//   leve : regard relevé au-dessus de ce point ; à la fin, h et leve sont ceux de la caméra du jeu (Game : 0,3 m ; CameraRig :
//   lookOffset), qui prend le relais sans secousse
export const ASSIS = { az: 1.02, pitch: 0.075, dist: 4.2, h: 0.64, leve: 0, cote: 0.2, champ: -5 };
export const JEU = { az: 2.1, pitch: 0.24, dist: 9.5, h: 0.3, leve: GABARIT.visee, cote: 0, champ: 0 };
export const DUREE_PLAN = 3; // s

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// départ et arrivée sans à-coup (secousse minimale)
export const souple = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (10 + t * (6 * t - 15));
};

// u : 0 le titre → 1 le jeu ; t : temps du titre (s), pour un balancement à peine visible ; aspect : largeur / hauteur
export function planTitre(u, t = 0, aspect = 1.6) {
  const k = souple(u);
  const P = {};
  for (const c in ASSIS) P[c] = ASSIS[c] + (JEU[c] - ASSIS[c]) * k;
  P.az += Math.sin(t * 0.11) * 0.035 * (1 - k);
  P.pitch += Math.sin(t * 0.17 + 1) * 0.008 * (1 - k);
  P.dist += Math.sin(t * 0.13) * 0.09 * (1 - k);
  // image étroite : l'enfant revient vers le milieu, la caméra recule
  const etroit = clamp((1.6 - aspect) / 0.9, 0, 1) * (1 - k);
  P.cote *= 1 - etroit;
  P.dist *= 1 + 0.35 * etroit;
  return P;
}

// caméra et point visé (coordonnées absolues) pour une place { x, y, z, cap }
export function viser(place, P) {
  const yaw = place.cap + P.az;
  // gauche de l'image : l'opposé de (cos yaw, −sin yaw)
  const d = P.cote * P.dist;
  const vise = { x: place.x - Math.cos(yaw) * d, y: place.y + P.h, z: place.z + Math.sin(yaw) * d };
  const cp = Math.cos(P.pitch) * P.dist;
  return { yaw, vise, cam: { x: vise.x + Math.sin(yaw) * cp, y: vise.y + Math.sin(P.pitch) * P.dist, z: vise.z + Math.cos(yaw) * cp } };
}

/**
 * Note du cadrage : −Infinity si la caméra, à un moment du mouvement, entre dans le relief ou un tronc, ou si l'un d'eux
 * cache l'enfant ; sinon, d'autant plus haute que la vue s'ouvre devant l'objectif.
 * M : { sol(x, z), troncs : [{ x, z, r }] (obstacles proches), arbre : celui où il s'adosse }
 */
export function noterVue(place, M) {
  for (const u of [0, 0.35, 0.5, 0.65, 1]) {
    const { cam } = viser(place, planTitre(u));
    const vers = { x: place.x, y: place.y + 0.6, z: place.z };
    for (let i = 0; i <= 12; i++) {
      const s = i / 12;
      const x = cam.x + (vers.x - cam.x) * s;
      const z = cam.z + (vers.z - cam.z) * s;
      const y = cam.y + (vers.y - cam.y) * s;
      if (s < 0.92 && y < M.sol(x, z) + 0.12) return -Infinity;
      for (const o of M.troncs) {
        // son arbre est derrière lui : la caméra passe à côté
        if (o === M.arbre && s > 0.7) continue;
        if (Math.hypot(x - o.x, z - o.z) < o.r + (i ? 0.1 : 0.7)) return -Infinity;
      }
    }
  }
  // ouverture : pente du terrain dans le champ, devant la caméra et du côté où il regarde ; un tronc proche la ferme
  const { yaw, cam } = viser(place, planTitre(0));
  let note = 0;
  for (const a of [-0.5, -0.25, 0, 0.2]) {
    const dx = -Math.sin(yaw - a);
    const dz = -Math.cos(yaw - a);
    for (const d of [12, 30, 70]) note -= Math.max(-0.35, Math.min(0.35, (M.sol(cam.x + dx * d, cam.z + dz * d) - place.y) / d));
    for (const o of M.troncs) {
      if (o === M.arbre) continue;
      const le = (o.x - cam.x) * dx + (o.z - cam.z) * dz;
      if (le > 0 && le < 25 && Math.abs((o.x - cam.x) * dz - (o.z - cam.z) * dx) < o.r + 0.6) note -= 0.25 * (1 - le / 25);
    }
  }
  return note;
}
