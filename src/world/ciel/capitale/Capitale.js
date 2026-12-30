// CAPITALE CÉLESTE : dessin de l'île-cité (sculptée et bâtie sous Blender : scripts/modeles/ile-ciel/blender). Une géométrie
// pour la roche, une pour la ville, chacune en deux versions (de près, de loin) ; matières du catalogue (render/builder.js,
// MATIERES) posées sans dépliage ; arbres : le moteur des chênes (world/chenes/Chenes.js), à la hauteur de l'île. Sol et murs : sol.js.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { toonMaterial } from '../../../render/shaders/materials.js';
import { U, ORIGIN } from '../../../core/globals.js';
import { addObstacles, setBati, getGroundRef } from '../../navigation.js';
import { Chenes, cartesFeuilles } from '../../chenes/Chenes.js';
import { OmbreCite, OMBRE_GLSL } from '../../cite/ombre.js';
import { setIlesSculptees } from '../relief.js';
import { chuteDeTerrasse, construireEaux } from './chutes.js';
import { Archipel } from './Archipel.js';
import { BOITE, CAPITALE, PRE, SolCapitale, lireMurs, lireSol } from './sol.js';

const PRES = 430; // m de l'île : version proche en deçà
const NET = 1000; // m autour d'elle sans flou du lointain
const BRUME = 0.38; // part du voile d'air gardée
const DOSSIER = `${import.meta.env?.BASE_URL ?? '/'}modeles/capitale/`;

export async function lire(nom) {
  const r = await fetch(DOSSIER + nom);
  if (!r.ok) throw new Error(`${nom} : ${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
// tracés des ruisseaux et des chutes (scripts/modeles/ile-ciel/blender/eaux.py), lus une fois pour toutes les îles
let eauxLues = null;
export const lireEaux = () => (eauxLues ??= lire('eaux.bin').then((t) => JSON.parse(new TextDecoder().decode(t))));
// tout de suite, sans attendre : le joueur a sauvegardé là-haut et tomberait à la mer
function lireVite(nom) {
  const r = new XMLHttpRequest();
  r.open('GET', DOSSIER + nom, false);
  r.overrideMimeType('text/plain; charset=x-user-defined');
  r.send();
  if (r.status !== 200) throw new Error(`${nom} : ${r.status}`);
  return gunzipSync(Uint8Array.from(r.responseText, (c) => c.charCodeAt(0) & 255)).slice().buffer;
}

// capitale.bin : longueur de l'en-tête, en-tête JSON, puis les tableaux de chaque pièce, calés sur quatre octets
export function pieces(tampon) {
  const n = new Uint32Array(tampon, 0, 1)[0];
  const E = JSON.parse(new TextDecoder().decode(new Uint8Array(tampon, 4, n)));
  let o = 4 + n;
  const T = { u2: Uint16Array, i1: Int8Array, u1: Uint8Array, f4: Float32Array, u4: Uint32Array };
  const prendre = (type, l) => {
    const t = new T[type](tampon, o, l);
    o += Math.ceil(t.byteLength / 4) * 4;
    return t;
  };
  const geos = {};
  for (const p of E.pieces) {
    const g = new THREE.BufferGeometry();
    for (const [nom, k, type] of p.attributs) {
      const t = prendre(type, p.n * k);
      if (nom === 'position') {
        const f = new Float32Array(p.n * 3);
        for (let i = 0; i < f.length; i++) f[i] = p.min[i % 3] + (t[i] / 65535) * p.ecart[i % 3];
        g.setAttribute(nom, new THREE.BufferAttribute(f, 3));
      } else if (nom === 'normal') g.setAttribute(nom, new THREE.BufferAttribute(t, 3, true));
      else if (nom === 'color') {
        // quatrième canal de la roche : part de pierre nue (le reste est de l'herbe)
        const c = new Uint8Array(p.n * 3);
        for (let i = 0; i < p.n; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = t[i * k + j];
        g.setAttribute(nom, new THREE.BufferAttribute(c, 3, true));
        if (k === 4) g.setAttribute('aRoche', new THREE.BufferAttribute(Uint8Array.from({ length: p.n }, (_, i) => t[i * 4 + 3]), 1, true));
      } else g.setAttribute({ loc: 'aLoc', mat: 'aMat', tint: 'aTint' }[nom], new THREE.BufferAttribute(t, k));
    }
    g.setIndex(new THREE.BufferAttribute(prendre('u4', p.tri * 3), 1));
    g.computeBoundingSphere();
    geos[p.nom] = g;
  }
  return { ...E, geos };
}

const poser = (mat, quoi, a, b) => {
  if (!mat[quoi].includes(a)) throw new Error(`capitale : morceau de shader introuvable : ${a.slice(0, 50)}`);
  mat[quoi] = mat[quoi].replace(a, () => b);
};
// son ombre à elle, à toute distance (celles du jeu s'arrêtent à 170 m)
function ombrer(mat, ombre) {
  Object.assign(mat.uniforms, ombre.uniforms);
  poser(mat, 'fragmentShader', 'float sh = sampleShadow(vWorldPos, N);', 'float sh = sampleShadow(vWorldPos, N) * ombreCite(vWorldPos, normalize(vNormalW));');
  poser(mat, 'fragmentShader', 'void main() {', `${OMBRE_GLSL}void main() {`);
}

// roche : couleurs peintes aux sommets (strates, coulures, mousse) et l'image de falaise du jeu lue à quatre tailles
export function matiereRoche(ombre, brume = BRUME, clair = 1, ville = false) {
  const m = toonMaterial({ color: new THREE.Color(clair, clair, clair), vertexColors: true, outline: 0.3, rim: 0.4, pigment: 0.2, rough: 0.95, brume });
  poser(m, 'vertexShader', 'void main() {', 'attribute float aRoche;\nvarying float vRoche;\nvoid main() {\n  vRoche = aRoche;');
  poser(m, 'fragmentShader', 'vec3 albedo = uColor * vColor;', `vec3 albedo = uColor * vColor;
  {
    vec3 pR = vWorldPos + uWorldOffset;
    vec3 wR = pow(abs(N) + 1e-3, vec3(5.0));
    wR /= wR.x + wR.y + wR.z;
    float presR = 1.0 - smoothstep(30.0, 110.0, vViewDist);
    vec3 xR = vec3(0.0); vec3 yR = vec3(0.0); vec3 zR = vec3(0.0);
    lireRoche(pR.zy, presR, xR); lireRoche(pR.xz + 5.7, presR, yR); lireRoche(pR.xy + 11.3, presR, zR);
    float tonR = xR.z * wR.x + yR.z * wR.y + zR.z * wR.z;
    vec3 grR = vec3(0.0, xR.y, xR.x) * wR.x + vec3(yR.x, 0.0, yR.y) * wR.y + vec3(zR.x, zR.y, 0.0) * wR.z;
    float roR = smoothstep(0.25, 0.75, vRoche + tonR * 0.6);
    albedo *= mix(1.0, clamp(1.0 + tonR * 1.5, 0.45, 1.5), roR);
    N = normalize(N - (grR - dot(grR, N) * N) * 1.5 * roR);
    // pré : touffes plus claires et plus sombres, de près comme de loin
    float hR = vnoise(pR.xz * 0.21) * 0.5 + vnoise(pR.xz * 1.7) * 0.3 + vnoise(pR.xz * 7.0) * 0.2 * presR;
    albedo *= mix(0.78 + 0.5 * hR, 1.0, roR);
  }`);
  if (ville) poser(m, 'fragmentShader', 'col = mix(col, applyFog(col, vViewDist, vWorldPos)', 'if (vRoche > 0.6) col += lumiereStyle(vec3(1.0, 0.66, 0.3)) * uNight * 1.6;\n  col = mix(col, applyFog(col, vViewDist, vWorldPos)');
  // au bout de la vue, l'air reprend tout : une île lointaine s'efface au lieu d'être coupée
  poser(m, 'fragmentShader', 'applyFog(col, vViewDist, vWorldPos), uBrume)', 'applyFog(col, vViewDist, vWorldPos), mix(uBrume, 1.0, smoothstep(6200.0, 7400.0, vViewDist)))');
  poser(m, 'fragmentShader', 'void main() {', `uniform sampler2D uFalTex;
varying float vRoche;
void lireRoche(vec2 p, float pres, inout vec3 r) {
  vec3 a = texture(uFalTex, p / vec2(75.0, 110.0) + 0.13).rgb - 0.5;
  vec3 b = texture(uFalTex, p / vec2(21.0, 28.0)).rgb - 0.5;
  vec3 c = texture(uFalTex, p / 6.3 + 0.37).rgb - 0.5;
  r = a * vec3(0.5, 0.5, 0.8) + b * vec3(0.7, 0.7, 0.8) + c * vec3(0.5, 0.5, 0.5);
  if (pres > 0.0) r += (texture(uFalTex, p / 1.7 + 0.71).rgb - 0.5) * vec3(0.45, 0.45, 0.45) * pres;
}
void main() {`);
  if (ombre) ombrer(m, ombre);
  return m;
}

function matiereVille(ombre, loin) {
  const m = toonMaterial({ color: new THREE.Color(1.18, 1.18, 1.18), vertexColors: true, matieres: true, vitres: !loin, outline: 0.3, rim: 0.4, pigment: 0.1, brume: BRUME, side: THREE.FrontSide });
  if (loin) {
    // fenêtres vues de loin : sombres le jour, allumées la nuit
    poser(m, 'vertexShader', 'void main() {', 'attribute float aTint;\nvarying float vFen;\nvoid main() {\n  vFen = aTint;');
    poser(m, 'fragmentShader', 'void main() {', 'varying float vFen;\nvoid main() {');
    poser(m, 'fragmentShader', 'col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);', 'if (vFen < -1.5) col += lumiereStyle(vec3(1.0, 0.66, 0.3)) * uNight * 1.4;\n  col = mix(col, applyFog(col, vViewDist, vWorldPos), uBrume);');
  }
  ombrer(m, ombre);
  return m;
}

// arbres de l'île : le fichier et les matières des chênes du jeu ; leur hauteur vient du dessin, pas du relief
// Niveaux allégés (24/12/2026 : avec ceux des chênes, 1 380 arbres serrés sur une île faisaient 13 millions de triangles par image) :
// moins de feuilles, plus grandes, et passé 110 m un simple fût de six faces au lieu du tronc sculpté
const FUT = new THREE.CylinderGeometry(0.28, 0.5, 5, 6, 1, true).translate(0, 2.3, 0);
const NIVEAUX = [
  { nom: 'pres', part: 0.45, taille: 1.4, fin: 18, tronc: 'chene_tronc', rameaux: true },
  { nom: 'moyen', part: 0.13, taille: 2.6, fin: 45, tronc: 'chene_loin' },
  { nom: 'loin', part: 0.035, taille: 5, fin: 110, tronc: 'chene_loin' },
  { nom: 'horizon', part: 0.012, taille: 8.4, fin: 330, tronc: 'fut' },
  { nom: 'large', part: 0.005, taille: 13, fin: Infinity, tronc: null },
];
const allegee = (espece) => ({
  ...espece,
  niveaux: NIVEAUX,
  ombres: [{ part: 0.035, taille: 3.2, fin: 60 }],
  niveau: (n, geo, mats) => [
    ...(n.tronc ? [[n.tronc === 'fut' ? FUT : geo(n.tronc), mats.ecorce]] : []),
    ...(n.rameaux ? [[geo('chene_rameaux'), mats.rameaux]] : []),
    [cartesFeuilles(geo('chene_feuilles'), n), mats.feuilles],
  ],
});

class ArbresCelestes extends Chenes {
  constructor(o) {
    super(o);
    this.espece = allegee(this.espece);
  }

  poser(a) {
    a.pose = true;
    a.matrice = new THREE.Matrix4().compose(new THREE.Vector3(a.x, a.y, a.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.rot), new THREE.Vector3().setScalar(a.sc));
    const h = (k) => Math.abs(Math.sin(a.x * 12.9898 + a.z * 78.233 + k) * 43758.5453) % 1;
    const c = 0.88 + h(0) * 0.24;
    a.teinte = a.fleur ? [2.5 * c, 1.02 * c, 3.1 * c] : [c * (0.94 + h(1) * 0.16), c, c * (0.9 + h(2) * 0.12)];
    // ymin : le tronc n'arrête que les gens de l'île, pas le bateau qui passe dessous
    const o = { x: a.x, z: a.z, r: this.espece.mesures[0].tronc[2] * a.sc, ymin: a.y - 8 };
    a.obstacle = o;
    this.obstacles.push(o);
    addObstacles([o]);
    return true;
  }
}

export class Capitale {
  // root : racine du monde (coordonnées absolues) ; joueur : sa place au chargement
  constructor({ root, joueur = null }) {
    this.sol = new SolCapitale();
    this.oeil = new THREE.Vector3();
    setIlesSculptees([this.sol]);
    setBati(this.sol, 1);
    this.objet = new THREE.Group();
    this.objet.name = 'capitale-celeste';
    this.objet.position.set(CAPITALE.x, CAPITALE.alt, CAPITALE.z);
    root.add(this.objet);
    this.arbres = new ArbresCelestes({ root });
    this.archipel = new Archipel({ root }); // les autres îles, en décor
    const dessus = joueur && this.ecart(joueur.x, joueur.z) < 1 && joueur.y > CAPITALE.alt - 40;
    if (dessus) {
      try {
        this.sol.carte = lireSol(lireVite('sol.bin'));
        this.sol.murs = lireMurs(lireVite('murs.bin'));
      } catch (e) {
        console.warn('capitale :', e);
      }
    }
    this.pret = Promise.all([
      this.sol.carte || lire('sol.bin').then((t) => { this.sol.carte = lireSol(t); }),
      this.sol.murs || lire('murs.bin').then((t) => { this.sol.murs = lireMurs(t); }),
      Promise.all([lire('capitale.bin'), lireEaux()]).then(([t, eaux]) => this.installer(pieces(t), eaux.capitale)),
    ]).catch((e) => console.warn('capitale :', e));
  }

  // distance (m) à la boîte de l'île
  ecart(x, z, y = CAPITALE.alt) {
    const [x0, z0, x1, z1] = BOITE;
    const [dx, dz] = [x - CAPITALE.x, z - CAPITALE.z];
    return Math.hypot(Math.max(x0 - dx, 0, dx - x1), Math.max(z0 - dz, 0, dz - z1), Math.max(y - CAPITALE.alt - 380, 0, CAPITALE.alt - 420 - y));
  }

  installer(P, eaux) {
    // carte d'ombre du château (ombre.js), dans un repère où la ville est à la place de la sienne
    this.ombre = new OmbreCite();
    this.repere = new THREE.Object3D();
    this.repere.position.set(5, 190 - 225, -8);
    this.objet.add(this.repere);
    const versOmbre = new THREE.Matrix4().makeTranslation(-this.repere.position.x, -this.repere.position.y, -this.repere.position.z);
    for (const n of ['ville1', 'roche1']) this.ombre.ajouter(P.geos[n], [versOmbre]);
    const roche = matiereRoche(this.ombre);
    const maille = (g, m) => {
      const o = new THREE.Mesh(g, m);
      o.matrixAutoUpdate = false;
      this.objet.add(o);
      return o;
    };
    this.pres = [maille(P.geos.roche0, roche), maille(P.geos.ville0, matiereVille(this.ombre, false))];
    this.loin = [maille(P.geos.roche1, roche), maille(P.geos.ville1, matiereVille(this.ombre, true))];
    this.chutes = construireEaux(eaux.map((f) => ({ f })), 'capitale-eaux');
    this.chutesVille = construireEaux(P.chutesVille.map((q) => ({ f: chuteDeTerrasse(q) })), 'capitale-eaux-ville');
    this.objet.add(this.chutes, this.chutesVille);
    // pas d'arbre dans le lit d'un ruisseau
    const lits = eaux.flatMap((f) => f.r.filter((q) => q[5] < 0).map((q) => [q[2][0], q[2][2], f.l * 0.5 + 2.2]));
    this.places = P.arbres.filter(([x, , z]) => !lits.some(([a, b, l]) => Math.hypot(x - a, z - b) < l)).map(([x, y, z, h, t], i) => ({
      x: CAPITALE.x + x, y: CAPITALE.alt + y - 0.25, z: CAPITALE.z + z, rot: (i * 2.4) % 6.283, sc: Math.min(1.25, h / 11), fleur: t === 1 || (t === 2 && i % 3 === 0), serre: 0.5, pose: false, niveau: -1,
    }));
    this.arbres.arbres = this.arbres.fixes = this.places;
    this.charge = true;
    if (this.gltf) this.arbres.installer(this.gltf);
    this.gltf = null;
  }

  // héritier des chênes (Chenes.charger) : reçoit leur fichier, avant ou après le dessin de l'île
  installerArbres(gltf) {
    if (this.charge) this.arbres.installer(gltf);
    else this.gltf = gltf;
  }

  // dessus des bâtiments, pour la caméra : -Infinity si le joueur est en bas
  dessus(x, z) {
    return this.sol.toit(x, z, getGroundRef());
  }

  update(camera, renderer, joueur, dt) {
    U.uRepere2.value.set(CAPITALE.x - ORIGIN.x, CAPITALE.alt + PRE, CAPITALE.z - ORIGIN.z, NET);
    this.archipel.update(camera);
    if (!this.charge) return;
    const d = this.ecart(camera.position.x + ORIGIN.x, camera.position.z + ORIGIN.z, camera.position.y);
    this.proche = this.force ?? d < PRES + (this.proche ? 40 : 0);
    for (const o of this.pres) o.visible = this.proche;
    for (const o of this.loin) o.visible = !this.proche;
    this.chutesVille.visible = this.proche;
    this.repere.updateWorldMatrix(true, false);
    this.ombre.update(renderer, this.repere);
    // le moteur des chênes oublie les arbres à plus de 3 km du joueur : vus de plus loin, ils sont mesurés depuis 1,5 km
    const [jx, jz] = [joueur.x - CAPITALE.x, joueur.z - CAPITALE.z];
    const j = Math.hypot(jx, jz);
    if (j > 1500) joueur = this.oeil.set(CAPITALE.x + (jx / j) * 1500, joueur.y, CAPITALE.z + (jz / j) * 1500);
    this.arbres.update(joueur, dt, camera);
  }
}
