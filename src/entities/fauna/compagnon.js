// Le cochon qui suit l'enfant (25/12/2026, demande de l'utilisateur : « mets le cochon réaliste qui me suit »). C'est une bête de la faune
// (modèle sculpté : BetesModeles.js) sans troupeau ni île : il trotte derrière l'enfant, galope s'il est distancé, broute quand on
// s'arrête. Trop loin, tombé ou coincé, il revient derrière lui.
import { groundAt, pushOut, waterDepth } from '../../world/navigation.js';

export const SUIVRE = { part: 2.6, arret: 1.7, allure: 9.5, perdu: 32, etage: 5, rayon: 0.3, marche: 0.65 }; // m, m/s
const ABRI = 15; // m d'un combat : là, il se croit en sûreté
const amorti = (k, dt) => 1 - Math.exp(-k * dt);
const ecart = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function creerCompagnon(def) {
  return {
    sp: 'cochon', def, suit: true, coat: 0, x: 0, y: 0, z: 0, heading: 0, home: null, state: 'idle', t: 0, target: null,
    phase: 0, speed: 0, petT: 0, hop: 0, bond: 0, seed: 0.62, bloque: 0, place: false,
  };
}

const sec = (x, z) => waterDepth(x, z) < 0.3;

// le pose derrière l'enfant, là où le sol est sec et à sa hauteur
export function rejoindre(an, P, cap) {
  for (const d of [3, 2, 1.2]) for (const da of [0, 0.6, -0.6, 1.2, -1.2, 2.2, -2.2]) {
    const x = P.x - Math.sin(cap + da) * d;
    const z = P.z - Math.cos(cap + da) * d;
    const p = { x, z };
    pushOut(p, SUIVRE.rayon, null, P.y);
    const { y } = groundAt(p.x, p.z, P.y);
    if (Math.abs(y - P.y) > 1.2 || !sec(p.x, p.z)) continue;
    Object.assign(an, { x: p.x, y, z: p.z, heading: cap, speed: 0, bloque: 0, place: true });
    return true;
  }
  return false;
}

// joueur : { pos, facing } ; auSol : l'enfant est à pied (ni en vol, ni à la barre, ni en l'air)
// danger { x, z } : un combat ; il court se mettre à l'abri et attend
export function suivre(an, dt, joueur, auSol, danger = null) {
  const P = joueur.pos;
  let dx = P.x - an.x;
  let dz = P.z - an.z;
  let d = Math.hypot(dx, dz);
  if (!an.place || d > SUIVRE.perdu || Math.abs(P.y - an.y) > SUIVRE.etage || an.bloque > 3) {
    if (auSol && rejoindre(an, P, joueur.facing)) return;
    if (!an.place) return;
  }
  if (danger) {
    dx = an.x - danger.x;
    dz = an.z - danger.z;
    d = Math.hypot(dx, dz) || 1;
    d = d < ABRI ? 99 : SUIVRE.arret * 0.9;
  }
  an.t = Math.max(0, an.t - dt);
  if (an.petT > 0) an.petT -= dt;
  // il part quand l'enfant s'éloigne et s'arrête tout près
  if (an.state === 'walk' ? d < SUIVRE.arret : d > SUIVRE.part) an.state = an.state === 'walk' ? 'idle' : 'walk';
  const libre = an.petT <= 0 && auSol;
  const veut = libre && an.state === 'walk' ? Math.min(SUIVRE.allure, 0.6 + (d - SUIVRE.arret) * 2.1) : 0;
  an.speed += (veut - an.speed) * amorti(veut > an.speed ? 4 : 8, dt);
  if (an.speed < 0.02) an.speed = 0;
  const p = { x: an.x, z: an.z };
  if (an.speed > 0) {
    an.heading += ecart(Math.atan2(dx, dz) - an.heading) * amorti(3 + an.speed, dt);
    const pas = Math.min(an.speed * dt, d);
    p.x += Math.sin(an.heading) * pas;
    p.z += Math.cos(an.heading) * pas;
  }
  // l'enfant lui marche dessus : il s'écarte
  if (d < 0.75 && auSol && an.petT <= 0) {
    if (d < 1e-3) [dx, dz, d] = [Math.sin(an.heading), Math.cos(an.heading), 1];
    p.x -= (dx / d) * (0.75 - Math.min(d, 0.75)) * amorti(10, dt);
    p.z -= (dz / d) * (0.75 - Math.min(d, 0.75)) * amorti(10, dt);
  }
  pushOut(p, SUIVRE.rayon, null, an.y);
  const { y } = groundAt(p.x, p.z, an.y);
  const avance = Math.hypot(p.x - an.x, p.z - an.z);
  if (y - an.y < SUIVRE.marche && sec(p.x, p.z)) {
    an.x = p.x;
    an.z = p.z;
    an.bloque = veut > 1 && avance < veut * dt * 0.15 ? an.bloque + dt : 0;
    an.y += (y - an.y) * amorti(14, dt);
  } else {
    an.bloque += dt;
    an.speed *= 1 - amorti(8, dt);
  }
  // galop : petits bonds au-delà du trot
  an.phase += dt;
  const galop = Math.min(1, Math.max(0, (an.speed - 2) / 3));
  an.bond = galop * 0.09 * Math.abs(Math.sin(an.phase * 10));
}
