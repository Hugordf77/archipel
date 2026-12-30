// Matières de l'intérieur du bar (24/12/2026, demande de l'utilisateur : « mur et sol avec matière procédurale de planche ») :
// plancher, lambris, poutre et enduit, cuits dans Blender sans photo (scripts/matieres, interieur.py). Une image se répète tous les
// « tuile » mètres : en travers, puis le long du fil. /monde-blanc.html?blanc garde la structure blanche.
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';

export const TUILES = { plancher: [1.26, 3.6], lambris: [1.12, 2.4], poutre: [0.8, 3.2], enduit: [1.8, 1.8] };
export const LAMBRIS = 1.12; // hauteur du soubassement, depuis le plancher

// objet à images cuites (couleur, relief, occlusion + rugosité + métal) : la couleur telle que cuite. Le matériau du jeu éclaircit
// le bois mat des armes pour qu'il se lise de loin ; ici, cela ferait des taches
export const REPERE_BOIS = 'float boisC = (1.0 - masqueC.b) * smoothstep(0.56, 0.68, masqueC.g);';
const REPERE_RELIEF = 'texture(uCarteRelief, uv).xyz * 2.0 - 1.0;';
// force : relief de l'image, 1 tel que cuit
export function matiereCuite(couleur, relief, masques, plus = {}, force = 1) {
  const noir = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  noir.needsUpdate = true;
  for (const t of [couleur, relief, masques]) {
    t.colorSpace = THREE.NoColorSpace; // valeurs telles quelles, comme les armes du joueur
    t.anisotropy = 8;
  }
  const m = toonMaterial({ cartes: { couleur, relief, masques, lumiere: noir }, color: 0xffffff, outline: 0.2, rim: 0, pigment: 0, ...plus });
  if (!m.fragmentShader.includes(REPERE_BOIS)) throw new Error('bar : repère du bois introuvable dans le matériau du jeu');
  m.fragmentShader = m.fragmentShader.replace(REPERE_BOIS, 'float boisC = 0.0;');
  m.userData.cuite = true; // retrouvée par moteur.js
  if (force !== 1) {
    if (!m.fragmentShader.includes(REPERE_RELIEF)) throw new Error('bar : repère du relief introuvable dans le matériau du jeu');
    m.fragmentShader = m.fragmentShader.replace(REPERE_RELIEF, `(texture(uCarteRelief, uv).xyz * 2.0 - 1.0) * vec3(${force.toFixed(2)}, ${force.toFixed(2)}, 1.0);`);
  }
  return m;
}

// Plancher : l'image ne porte que quatorze lames. Chaque rang de la salle en prend un au hasard, glissé d'un nombre entier de lambourdes
// (les clous restent alignés), et chaque lame reçoit sa nuance : le dessin ne se répète plus. Nombre de rangs et décalage des abouts : ceux
// de scripts/matieres/catalogue/plancher.py (N, DECALE)
const LAMES = /* glsl */ `
vec2 lameUv, lameX, lameY;
vec3 lameTon;
float lameH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void melerLames(vec2 uv) {
  lameX = dFdx(uv);
  lameY = dFdy(uv);
  float k = floor(uv.x * 7.0);
  float s = mod(k * 3.0 + floor(lameH(vec2(floor(k / 7.0), 3.1)) * 7.0), 7.0); // deux rangs voisins ne sont jamais jumeaux
  lameUv = vec2((s + fract(uv.x * 7.0)) / 7.0, uv.y + floor(lameH(vec2(k, 8.7)) * 6.0) / 6.0);
  float piece = floor(2.0 * (lameUv.y + fract(s * 0.381 + 0.13)));
  lameTon = mix(0.84, 1.2, lameH(vec2(k, piece + 0.5))) * mix(vec3(1.07, 0.98, 0.86), vec3(0.96, 1.0, 1.09), lameH(vec2(k + 40.0, piece)));
}
void main() {
  melerLames(vUv);`;
export function melerLames(m) {
  const i = m.fragmentShader.lastIndexOf('void main() {');
  // les fonctions du matériau lisent le relief avant main : la déclaration passe devant
  const [tete, corps] = [LAMES.slice(0, LAMES.indexOf('void main() {')), LAMES.slice(LAMES.indexOf('void main() {'))];
  let f = m.fragmentShader.slice(0, i) + corps + m.fragmentShader.slice(i + 13);
  for (const [a, b] of [
    ['texture(uCarteMasques, vUv)', 'textureGrad(uCarteMasques, lameUv, lameX, lameY)'],
    ['albedo *= texture(uCarteCouleur, vUv).rgb * mix(mix(', 'albedo *= textureGrad(uCarteCouleur, lameUv, lameX, lameY).rgb * lameTon * mix(mix('],
    ['texture(uCarteRelief, uv)', 'textureGrad(uCarteRelief, lameUv, lameX, lameY)'],
  ]) {
    if (f.split(a).length !== 2) throw new Error(`bar : repère des lames introuvable dans le matériau du jeu (${a})`);
    f = f.replace(a, () => b);
  }
  const j = f.indexOf('uniform sampler2D uCarteCouleur;');
  m.fragmentShader = f.slice(0, j) + tete + f.slice(j);
  return m;
}

export function matieresInterieur(base = import.meta.env.BASE_URL) {
  const chargeur = new THREE.TextureLoader();
  return Object.fromEntries(Object.keys(TUILES).map((nom) => {
    const [c, r, m] = ['couleur', 'relief', 'masques'].map((k) => {
      const t = chargeur.load(`${base}textures/matieres/interieur/${nom}-${k}.jpg`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
    if (nom === 'plancher') return [nom, melerLames(matiereCuite(c, r, m))];
    // enduit : chaux plus blanche que son image, sinon la salle entière jaunit
    return [nom, nom === 'enduit' ? matiereCuite(c, r, m, { color: new THREE.Color(1.13, 1.15, 1.22) }, 0.45) : matiereCuite(c, r, m)];
  }));
}

// Coordonnées d'image d'une géométrie sans index : chaque face est dépliée à plat, le fil suivant l'axe donné (vecteur).
// graine : décale l'image, pour que deux poutres voisines ne soient pas jumelles
const [_n, _d, _u, _p] = [0, 1, 2, 3].map(() => new THREE.Vector3());
export function deplier(g, nom, fil, graine = 0) {
  const [l, h] = TUILES[nom];
  const { position: P, normal: N } = g.attributes;
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    _n.fromBufferAttribute(N, i);
    _d.copy(fil).addScaledVector(_n, -fil.dot(_n));
    if (_d.lengthSq() < 0.01) _d.set(Math.abs(_n.y) > 0.5 ? 1 : 0, Math.abs(_n.y) > 0.5 ? 0 : 1, 0); // bout de la pièce
    _d.normalize();
    _u.crossVectors(_d, _n);
    _p.fromBufferAttribute(P, i);
    uv[i * 2] = _p.dot(_u) / l + graine * 0.37;
    uv[i * 2 + 1] = _p.dot(_d) / h + graine * 0.61;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
