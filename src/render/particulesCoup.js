// Particules des coups d'épée : réserve fixe, tout le mouvement est une formule du temps calculée par la carte
// graphique (frottement, poids, vent, un rebond au sol) ; le processeur n'écrit qu'à la naissance. Dessinées
// par-dessus l'image finie, comme la poussière d'ambiance (world/env/particules.js) : nettes dans les deux styles,
// cachées par le décor grâce à la profondeur de la scène, en fondu doux contre lui. Aucune allocation en jeu.
import * as THREE from 'three';
import { U, ORIGIN } from '../core/globals.js';
import { CURVE, NOISE, SHADOW, STYLE } from './shaders/chunks.js';

export const MAX = { low: 240, medium: 600, high: 600 };
const N = 600;
// formes : voile (bouffée qui s'ouvre et se déchire), grain (poussière fine, quelques pixels), éclat (lumière au
// point touché : cœur, rayons fins et halo, ajoutés à l'image)
export const FORME = { voile: 0, grain: 1, eclat: 2 };

/** Hauteur à l'âge t d'une particule partie à v (m/s), de poids g (m/s²) et de frottement k (1/s). */
export function hauteurA(t, v, g, k) {
  const vt = -g / k;
  return vt * t + ((v - vt) * (1 - Math.exp(-k * t))) / k;
}

/** Âge où elle retombe à la hauteur h (≤ 0) sous son départ, ou Infinity avant la fin de sa vie. */
export function ageAuSol(v, g, k, h, vie) {
  if (g <= 0 || hauteurA(vie, v, g, k) > h) return Infinity;
  let a = v > 0 ? Math.min(vie, Math.log(1 + (v * k) / g) / k) : 0; // sommet de la courbe
  let b = vie;
  for (let i = 0; i < 18; i++) {
    const m = (a + b) / 2;
    if (hauteurA(m, v, g, k) > h) a = m;
    else b = m;
  }
  return b;
}

const VERT = /* glsl */ `
${CURVE}
${SHADOW}
attribute vec2 aCoin;
attribute vec4 aDepart;   // place (rel. à uAncre), instant de naissance
attribute vec4 aVitesse;  // m/s, durée de vie (s)
attribute vec4 aPhys;     // poids (m/s²), frottement (1/s), taille (m), taille gagnée en une vie (m)
attribute vec4 aStyle;    // forme, graine, vent (m/s, x et z)
attribute vec4 aCouleur;  // couleur affichée, opacité
attribute vec4 aSol;      // hauteur du sol (rel.), âge du premier contact, rebond (0 à 1), tour (rad/s)
uniform vec3 uAncre;
uniform float uT;
uniform vec2 uRes;
varying vec2 vCoin;
varying vec4 vCoul;
varying vec3 vPos;
varying vec3 vStyle;      // forme, graine, part de vie
varying float vOmbre;
varying float vTaille;
vec3 chemin(vec3 v, vec3 vt, float k, float t) { return vt * t + (v - vt) * (1.0 - exp(-k * t)) / k; }
void main() {
  float age = uT - aDepart.w;
  float u = age / aVitesse.w;
  if (u < 0.0 || u >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float k = aPhys.y;
  vec3 vt = vec3(aStyle.z, -aPhys.x / k, aStyle.w);
  float t1 = min(age, aSol.y);
  vec3 p = aDepart.xyz + chemin(aVitesse.xyz, vt, k, t1);
  if (age > aSol.y) {
    // au sol : la part gardée de la vitesse, puis elle glisse et s'arrête
    vec3 v = (vt + (aVitesse.xyz - vt) * exp(-k * t1));
    v = vec3(v.x * 0.55, -v.y * aSol.z, v.z * 0.55);
    float t2 = age - t1;
    vec3 d = chemin(v, vec3(0.0, vt.y, 0.0), k, t2);
    float saut = 2.0 * v.y / max(aPhys.x, 0.1);
    d.xz = t2 < saut ? d.xz : v.xz * (saut + (1.0 - exp(-9.0 * (t2 - saut))) / 9.0);
    p = vec3(p.x + d.x, max(aSol.x, aSol.x + d.y), p.z + d.z);
  }
  float taille = aPhys.z + aPhys.w * (1.0 - (1.0 - u) * (1.0 - u));
  vec4 wp = applyCurve(vec4(uAncre + p, 1.0));
  vPos = wp.xyz;
  vOmbre = sampleShadow(vPos, vec3(0.0, 1.0, 0.0));
  vec4 mv = viewMatrix * wp;
  float px = taille / max(-mv.z, 0.05) * projectionMatrix[1][1] * 0.5 * uRes.y;
  // un grain plus petit qu'un pixel et demi pâlit au lieu de scintiller
  float pxC = aStyle.x == 1.0 ? max(px, 1.5) : px;
  vTaille = taille;
  float ang = aStyle.y * 6.2831853 + aSol.w * age;
  mat2 R = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
  vec4 cp = projectionMatrix * mv;
  cp.xy += (R * aCoin) * pxC / uRes * 2.0 * cp.w;
  gl_Position = cp;
  vCoin = aCoin;
  vStyle = vec3(aStyle.xy, u);
  vCoul = vec4(aCouleur.rgb, aCouleur.a * min(1.0, (px * px) / (pxC * pxC)));
}
`;

// lumière d'un grain ou d'une bouffée, telle que l'écran l'affiche (le calque est dessiné après la composition) :
// en réaliste, la même suite que l'image (lumière linéaire, exposition, contraste, opérateur neutre, sRGB)
export const LUMIERE_CALQUE = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
uniform vec3 uGroundAmbient;
uniform vec3 uShadowTint;
uniform vec3 uBounceColor;
uniform float uSunI;
uniform float uSkyI;
uniform float uSolI;
uniform float uNight;
uniform float uExposition;
uniform vec4 uCoup;
uniform vec3 uCoupCol;
uniform float uContrasteC;
uniform float uSaturationC;
vec3 versEcran(vec3 c) {
  c = max(c * uExposition, vec3(0.0));
  c = 0.18 * pow(c / 0.18 + 1e-6, vec3(uContrasteC));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(l + (c - l) * uSaturationC, vec3(0.0));
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float pic = max(c.r, max(c.g, c.b));
  if (pic > 0.76) {
    float np = 1.0 - 0.0576 / (pic - 0.52);
    c *= np / pic;
    c = mix(c, vec3(np), 1.0 - 1.0 / (0.15 * (pic - np) + 1.0));
  }
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
// coul : couleur affichée ; N : normale ; V : de l'œil vers le point ; fin : lumière traversante (poussière)
vec3 eclaireCalque(vec3 coul, vec3 N, vec3 V, float ombre, float fin, vec3 pos) {
  // lueur du coup : elle traverse la poussière, qu'elle éclaire de l'intérieur
  float q = length(uCoup.xyz - pos) / uCoup.w;
  vec3 lueur = uCoupCol * pow(max(1.0 - q * q, 0.0), 2.0) / (1.0 + 6.0 * q * q) * 0.5;
  float jour = clamp(dot(N, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  float contre = fin * pow(max(dot(V, uSunDir), 0.0), 4.0);
  float soleil = (mix(jour * jour, 0.6, fin * 0.6) + contre * 1.2) * ombre;
  float haut = N.y * 0.5 + 0.5;
  if (uStyle > 0.5) {
    vec3 sol = versLin(uGroundAmbient) * 0.3 + versLin(uBounceColor) * 0.25;
    vec3 l = versLin(uSunColor) * uSunI * soleil + mix(sol * uSolI, versLin(uSkyAmbient) * uSkyI, haut) + lueur;
    return versEcran(albedoReel(versLin(coul)) * l);
  }
  vec3 bas = mix(uShadowTint, uSkyAmbient, 0.35 + 0.35 * haut);
  return clamp(coul * mix(bas, uSunColor * 1.05, clamp(soleil * 1.25, 0.0, 1.0)) + coul * lueur * 0.4, 0.0, 1.0);
}
`;
export const PROFONDEUR = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uNearFar;
float lin(float z) { return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x)); }
// 0 derrière le décor, 1 à plus de d m devant lui
float devantDecor(vec2 uv, float d) { return smoothstep(0.0, d, lin(texture(tDepth, uv).r) - lin(gl_FragCoord.z)); }
`;

const FRAG = /* glsl */ `
${NOISE}
${STYLE}
${LUMIERE_CALQUE}
${PROFONDEUR}
uniform vec2 uRes;
varying vec2 vCoin;
varying vec4 vCoul;
varying vec3 vPos;
varying vec3 vStyle;
varying float vOmbre;
varying float vTaille;
out vec4 fragColor;
void main() {
  float r = length(vCoin);
  if (r > 1.0) discard;
  float u = vStyle.z;
  if (vStyle.x > 1.5) {
    // éclat : un cœur blanc, quelques rayons inégaux, un halo ; tout s'éteint en s'ouvrant
    float ang = atan(vCoin.y, vCoin.x);
    float g = vStyle.y * 50.0;
    float rayons = pow(abs(sin(ang * 2.5 + g)), 24.0) * 0.7 + pow(abs(sin(ang * 3.5 - g * 1.7)), 40.0);
    float vif = (1.0 - u) * (1.0 - u);
    float coeur = exp(-r * r * mix(60.0, 160.0, u));
    float l = coeur * 1.4 + rayons * exp(-r * 6.5) * 0.8 + exp(-r * 4.5) * 0.3 * (1.0 - r);
    l *= vif * vCoul.a * devantDecor(gl_FragCoord.xy / uRes, 0.04);
    fragColor = vec4(mix(vCoul.rgb, vec3(1.0), clamp(coeur * 1.3, 0.0, 1.0)) * l, 0.0);
    return;
  }
  float voile = 1.0 - step(0.5, vStyle.x);
  float a;
  vec3 N = normalize((vec4(vCoin, sqrt(max(1.0 - r * r, 0.05)), 0.0) * viewMatrix).xyz);
  if (voile > 0.5) {
    // bouffée : volume troué par un bruit, de plus en plus déchiré en vieillissant
    vec2 q = vCoin * 1.3 + vStyle.y * 37.0;
    float n = fbm(q * 1.6 + u * 0.5) / 0.875;
    a = smoothstep(1.0, 0.1, r) * smoothstep(0.18 + 0.5 * u, 0.62 + 0.4 * u, n + (1.0 - r) * 0.3);
    a *= smoothstep(0.0, 0.04, u) * pow(1.0 - u, 1.4);
    N = normalize(N + vec3(n - 0.5, 0.3, 0.0));
  } else {
    a = smoothstep(1.0, 0.4, r) * smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.55, 1.0, u));
  }
  a *= vCoul.a * devantDecor(gl_FragCoord.xy / uRes, mix(0.02, max(vTaille * 0.6, 0.05), voile));
  if (a < 0.003) discard;
  vec3 V = normalize(vPos - cameraPosition);
  vec3 col = eclaireCalque(vCoul.rgb, N, V, vOmbre, mix(0.8, 0.5, voile), vPos);
  fragColor = vec4(col * a, a);
}
`;

// uniformes communs aux calques d'épée (particules et traînée), tenus à jour par majCalque
export function uniformesCalque() {
  return {
    ...U,
    tDepth: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uNearFar: { value: new THREE.Vector2(0.1, 2000) },
    uExposition: { value: 1 },
    uContrasteC: { value: 1 },
    uSaturationC: { value: 1 },
  };
}
export function majCalque(u, pipeline, camera) {
  u.tDepth.value = pipeline.sceneRT?.depthTexture ?? null;
  // taille réelle de la toile : en réaliste, elle peut dépasser celle de la scène (Pipeline.setSize)
  u.uRes.value.set(pipeline.renderer.domElement.width, pipeline.renderer.domElement.height);
  u.uNearFar.value.set(camera.near, camera.far);
  const c = pipeline.compReelPass?.u;
  if (!c) return;
  u.uExposition.value = c.uExposure.value;
  u.uContrasteC.value = c.uContraste.value;
  u.uSaturationC.value = c.uSaturation.value;
}

const ATTRS = ['aDepart', 'aVitesse', 'aPhys', 'aStyle', 'aCouleur', 'aSol'];

export class ParticulesCoup {
  constructor() {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    geo.setAttribute('aCoin', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {};
    for (const n of ATTRS) {
      this.a[n] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, this.a[n]);
    }
    this.a.aDepart.array.fill(-1e3);
    this.a.aVitesse.array.fill(1);
    geo.instanceCount = 1;
    this.uniforms = { ...uniformesCalque(), uAncre: { value: new THREE.Vector3() }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      name: 'particules-coup',
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'particules des coups';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    // dessinées, vides, aux premières images : le programme se prépare avant le premier coup
    this.chauffe = 4;
    this.t = 0;
    this.fin = 0; // instant où la dernière meurt
    this.suivante = 0;
    this.max = N;
    this.haut = 0; // emplacements utilisés depuis la dernière remise à zéro
    this.sale = false;
    this.ancre = new THREE.Vector3();
    this.vent = { x: 0, z: 0 };
  }

  get vivantes() {
    let n = 0;
    const d = this.a.aDepart.array;
    const v = this.a.aVitesse.array;
    for (let i = 0; i < this.haut; i++) if (this.t - d[i * 4 + 3] < v[i * 4 + 3]) n++;
    return n;
  }

  /**
   * Une particule, en coordonnées absolues et nombres nus (aucun objet créé). prise : part du vent qu'elle suit ;
   * sol : hauteur absolue où elle retombe (−Infinity : jamais).
   */
  naitre(forme, x, y, z, vx, vy, vz, vie, poids, frottement, taille, grossit, r, g, b, a, prise = 0, sol = -Infinity, rebond = 0, tour = 0) {
    // tout est mort : le temps et l'ancre repartent de zéro, les nombres restent petits et précis
    if (this.t >= this.fin) {
      this.t = 0;
      this.fin = 0;
      this.suivante = this.haut = 0;
      this.a.aDepart.array.fill(-1e3);
      this.ancre.set(x, y, z);
    }
    const i = this.suivante * 4;
    this.suivante = (this.suivante + 1) % this.max;
    this.haut = Math.min(this.max, Math.max(this.haut, this.suivante || this.max));
    const k = Math.max(0.05, frottement);
    const A = this.a;
    const pose = (t, p, q, s, u) => {
      t[i] = p;
      t[i + 1] = q;
      t[i + 2] = s;
      t[i + 3] = u;
    };
    const h = sol === -Infinity ? -1e3 : sol - this.ancre.y;
    pose(A.aDepart.array, x - this.ancre.x, y - this.ancre.y, z - this.ancre.z, this.t);
    pose(A.aVitesse.array, vx, vy, vz, vie);
    pose(A.aPhys.array, poids, k, taille, grossit);
    pose(A.aStyle.array, forme, Math.random(), this.vent.x * prise, this.vent.z * prise);
    pose(A.aCouleur.array, r, g, b, a);
    pose(A.aSol.array, h, sol === -Infinity ? 1e6 : Math.min(1e6, ageAuSol(vy, poids, k, Math.min(0, sol - y), vie)), rebond, tour);
    this.fin = Math.max(this.fin, this.t + vie);
    this.sale = true;
  }

  vider() {
    this.fin = this.t;
  }

  update(dt, pipeline, camera) {
    this.t += dt;
    const vivant = this.t < this.fin;
    this.mesh.visible = (vivant || this.chauffe > 0) && !!pipeline?.sceneRT;
    if (!this.mesh.visible) return;
    if (this.chauffe > 0) this.chauffe--;
    this.max = MAX[pipeline.settings.quality] ?? N;
    if (this.suivante >= this.max) this.suivante = 0;
    const w = U.uWindDir.value;
    const f = U.uWindStrength.value * 1.6;
    this.vent.x = w.x * f;
    this.vent.z = w.y * f;
    if (this.sale) {
      for (const n of ATTRS) this.a[n].needsUpdate = true;
      this.sale = false;
    }
    this.mesh.geometry.instanceCount = Math.max(1, this.haut);
    this.uniforms.uT.value = this.t;
    this.uniforms.uAncre.value.copy(this.ancre).sub(ORIGIN);
    majCalque(this.uniforms, pipeline, camera);
  }
}
