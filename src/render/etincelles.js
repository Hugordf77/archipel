// Étincelles du fer. Chacune est un fil courbe : sept points de sa propre trajectoire, de l'endroit où elle était il y a un
// instant à celui où elle est. Elle part blanche, jaunit, rougit et s'éteint, retombe, rebondit deux fois ; certaines éclatent
// en vol en une petite étoile, comme l'acier contre la meule. Réserve fixe, tout le mouvement est une formule du temps :
// le processeur n'écrit qu'à la naissance. Dessiné après l'image et caché par le décor, comme feuCoup.js.
import * as THREE from 'three';
import { CURVE } from './shaders/chunks.js';
import { PROFONDEUR, ageAuSol, hauteurA, majCalque, uniformesCalque } from './particulesCoup.js';

const N = 1500;
const MAX = { low: 420, medium: 1100, high: 1500 };
const POINTS = 7; // le long du fil

const VERT = /* glsl */ `
${CURVE}
attribute vec2 aFil;     // 0 à la queue, 1 à la tête ; −1 ou 1 : le côté
attribute vec4 aDepart;  // place (rel. à uAncre), instant de naissance
attribute vec4 aVitesse; // m/s, durée de vie
attribute vec4 aPhys;    // poids, frottement, demi-largeur (m), pose (s) : longueur du fil dans le temps
attribute vec4 aStyle;   // graine, chaleur, hauteur du sol (rel.), âge du premier contact
uniform vec3 uAncre;
uniform float uT;
uniform vec2 uRes;
varying vec2 vFil;
varying vec3 vStyle; // graine, chaleur, part de vie
varying float vAge;
varying float vFin;  // moins d'un pixel de large : on la dit moins vive au lieu de la faire clignoter
vec3 place(float t) {
  float k = aPhys.y;
  vec3 vt = vec3(0.0, -aPhys.x / k, 0.0);
  float t1 = min(t, aStyle.w);
  float e = exp(-k * t1);
  vec3 p = aDepart.xyz + vt * t1 + (aVitesse.xyz - vt) * (1.0 - e) / k;
  float r = t - aStyle.w;
  if (r <= 0.0) return p;
  vec3 v = (vt + (aVitesse.xyz - vt) * e) * vec3(0.62, -0.42, 0.62);
  p.y = aStyle.z;
  for (int i = 0; i < 2; i++) {
    float d = 2.0 * v.y / aPhys.x;
    float s = min(r, d);
    p.xz += v.xz * s;
    p.y = aStyle.z + max(0.0, v.y * s - 0.5 * aPhys.x * s * s);
    r -= d;
    if (r <= 0.0) return p;
    v *= vec3(0.55, 0.45, 0.55);
  }
  p.xz += v.xz * (1.0 - exp(-7.0 * r)) / 7.0;
  return p;
}
vec4 vue(float t) { return projectionMatrix * viewMatrix * applyCurve(vec4(uAncre + place(t) + vec3(0.0, 0.015, 0.0), 1.0)); }
void main() {
  float age = uT - aDepart.w;
  float u = age / aVitesse.w;
  if (u < 0.0 || u >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vFil = aFil;
  vStyle = vec3(aStyle.xy, u);
  vAge = age;
  float pose = aPhys.w * (1.0 - 0.55 * u);
  float t = max(0.0, age - pose * (1.0 - aFil.x));
  vec4 c = vue(t);
  if (c.w < 0.05) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec4 a = vue(max(0.0, t - 0.004));
  vec4 b = vue(t + 0.004);
  vec2 d = (b.xy / b.w - a.xy / a.w) * uRes;
  float l = length(d);
  d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
  float px = aPhys.z / c.w * projectionMatrix[1][1] * 0.5 * uRes.y;
  vFin = clamp(px / 0.75, 0.3, 1.0);
  // cinq fois le trait : le reste est son halo ; la tête et la queue dépassent d'autant
  float e = max(px, 0.75) * 5.0;
  vec2 s = c.xy / c.w * uRes * 0.5 + vec2(-d.y, d.x) * e * aFil.y;
  if (aFil.x > 0.99) s += d * e * 0.5;
  gl_Position = vec4(s / (uRes * 0.5) * c.w, c.zw);
}
`;
const FRAG = /* glsl */ `
${PROFONDEUR}
uniform vec2 uRes;
varying vec2 vFil;
varying vec3 vStyle;
varying float vAge;
varying float vFin;
out vec4 fragColor;
// couleur de l'acier qui refroidit
vec3 acier(float t) {
  vec3 c = mix(vec3(0.82, 0.12, 0.015), vec3(1.0, 0.43, 0.06), smoothstep(0.05, 0.38, t));
  c = mix(c, vec3(1.0, 0.76, 0.3), smoothstep(0.35, 0.68, t));
  return mix(c, vec3(1.0, 0.97, 0.88), smoothstep(0.66, 0.95, t));
}
void main() {
  float u = vStyle.z;
  float r = abs(vFil.y) * 5.0;
  float coeur = smoothstep(1.35, 0.35, r);
  float halo = exp(-r * r * 0.32) * 0.3;
  float queue = vFil.x * vFil.x; // la queue s'efface
  // elle crépite : l'éclat saute, de plus en plus en s'éteignant
  float s = sin(vAge * (70.0 + 60.0 * vStyle.x) + vStyle.x * 90.0);
  float vif = mix(1.0, 0.45 + 0.55 * step(-0.2, s), smoothstep(0.35, 0.9, u)) * (1.0 - smoothstep(0.82, 1.0, u)) * vFin;
  float t = vStyle.y * (1.0 - 0.72 * pow(u, 0.8)) * (0.6 + 0.4 * vFil.x);
  float a = (coeur + halo) * queue * vif * devantDecor(gl_FragCoord.xy / uRes, 0.03);
  if (a < 0.006) discard;
  fragColor = vec4(mix(acier(t * 0.7), acier(t), coeur) * a, a * mix(0.25, 0.85, coeur));
}
`;

export class Etincelles {
  constructor() {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(POINTS * 6), 3));
    const fil = [];
    const idx = [];
    for (let i = 0; i < POINTS; i++) {
      const x = i / (POINTS - 1);
      fil.push(x, -1, x, 1);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    geo.setAttribute('aFil', new THREE.Float32BufferAttribute(fil, 2));
    geo.setIndex(idx);
    this.a = {};
    for (const n of ['aDepart', 'aVitesse', 'aPhys', 'aStyle']) {
      this.a[n] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, this.a[n]);
    }
    this.a.aDepart.array.fill(-1e3);
    this.a.aVitesse.array.fill(1);
    geo.instanceCount = 1;
    this.uniforms = { ...uniformesCalque(), uAncre: { value: new THREE.Vector3() }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      name: 'etincelles', glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'étincelles du fer';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.chauffe = 4;
    this.ancre = new THREE.Vector3();
    this.t = this.fin = this.suivante = this.haut = 0;
    this.max = N;
    this.sale = false;
  }

  /**
   * Coordonnées absolues ; chaleur : 0 (rouge) à 1 (blanche) ; sol : hauteur absolue où elle rebondit ; pose : longueur du fil,
   * en secondes de trajet ; eclat : chance qu'elle éclate en vol. Aucun objet créé.
   */
  naitre(x, y, z, vx, vy, vz, vie, chaleur = 1, sol = -1e6, { large = 0.006, pose = 0.045, eclat = 0, poids = 13, frottement = 1.3, attend = 0 } = DEFAUT) {
    if (this.t >= this.fin) {
      this.t = this.fin = this.suivante = this.haut = 0;
      this.a.aDepart.array.fill(-1e3);
      this.ancre.set(x, y, z);
    }
    const i = this.suivante * 4;
    this.suivante = (this.suivante + 1) % this.max;
    this.haut = Math.min(this.max, Math.max(this.haut, this.suivante || this.max));
    const { aDepart: { array: D }, aVitesse: { array: V }, aPhys: { array: P }, aStyle: { array: S } } = this.a;
    const contact = sol > -1e5 ? ageAuSol(vy, poids, frottement, Math.min(0, sol - y), vie) : 1e6;
    D[i] = x - this.ancre.x; D[i + 1] = y - this.ancre.y; D[i + 2] = z - this.ancre.z; D[i + 3] = this.t + attend;
    V[i] = vx; V[i + 1] = vy; V[i + 2] = vz; V[i + 3] = vie;
    P[i] = poids; P[i + 1] = frottement; P[i + 2] = large; P[i + 3] = pose;
    S[i] = Math.random(); S[i + 1] = chaleur; S[i + 2] = sol - this.ancre.y; S[i + 3] = Math.min(contact, 1e6);
    this.fin = Math.max(this.fin, this.t + attend + vie);
    this.sale = true;
    if (Math.random() >= eclat) return;
    // elle éclate : l'instant et l'endroit sont déjà connus, les éclats naissent d'avance et attendent leur heure
    const t = vie * (0.25 + 0.4 * Math.random());
    if (t > contact) return;
    const e = (1 - Math.exp(-frottement * t)) / frottement;
    const px = x + vx * e;
    const py = y + hauteurA(t, vy, poids, frottement);
    const pz = z + vz * e;
    for (let n = 4 + Math.floor(Math.random() * 4); n > 0; n--) {
      const a = Math.random() * Math.PI * 2;
      const h = Math.random() * 2 - 1;
      const v = 1.5 + 3.5 * Math.random();
      const r = Math.sqrt(1 - h * h) * v;
      ECLAT.attend = attend + t;
      this.naitre(px, py, pz, vx * 0.35 + Math.cos(a) * r, vy * 0.2 + h * v, vz * 0.35 + Math.sin(a) * r, 0.1 + 0.2 * Math.random(), chaleur, sol, ECLAT);
    }
  }

  update(dt, pipeline, camera, origine) {
    this.t += dt;
    const m = this.mesh;
    m.visible = (this.t < this.fin || this.chauffe > 0) && !!pipeline?.sceneRT;
    if (!m.visible) return;
    if (this.chauffe > 0) this.chauffe--;
    this.max = MAX[pipeline.settings.quality] ?? N;
    if (this.suivante >= this.max) this.suivante = 0;
    if (this.sale) {
      for (const n in this.a) this.a[n].needsUpdate = true;
      this.sale = false;
    }
    m.geometry.instanceCount = Math.max(1, this.haut);
    majCalque(this.uniforms, pipeline, camera);
    this.uniforms.uT.value = this.t;
    this.uniforms.uAncre.value.set(this.ancre.x - origine.x, this.ancre.y - origine.y, this.ancre.z - origine.z);
  }
}
const DEFAUT = {};
const ECLAT = { large: 0.0045, pose: 0.03, poids: 9, frottement: 3, attend: 0 };
