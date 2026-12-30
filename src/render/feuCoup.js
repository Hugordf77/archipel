// Feu des coups du buffle. Sa matière est un vrai calcul de fluide (scripts/effets/feu/cuire.py) : une nappe de filaments, dans
// laquelle on découpe les langues qui filent avec la lame, les flammes au sol et le ruban collé au fer, puis que l'âge ronge
// jusqu'à n'en laisser que des lambeaux ; et une explosion enregistrée image par image, pour le choc. Une flamme est une lumière,
// pas un objet : bords transparents, cœur presque blanc, jamais de contour. Les étincelles sont à part (etincelles.js).
// Réserve fixe, tout le mouvement est une formule du temps, dessiné après l'image et caché par le décor.
import * as THREE from 'three';
import { CURVE, NOISE } from './shaders/chunks.js';
import { PROFONDEUR, majCalque, uniformesCalque } from './particulesCoup.js';

const N = 760;
const MAX = { low: 260, medium: 640, high: 760 };
export const FEU = { langue: 0, flamme: 1, braise: 2, bouffee: 3, lueur: 4, brulure: 5, fumee: 6, oeil: 7, prunelle: 8 }; // les deux dernières collent à un visage : à peine effacées par lui

// couleur et opacité du feu selon sa chaleur. Froid, il disparaît au lieu de rougir : c'est ce qui évite le contour dessiné
const FEUX = /* glsl */ `
uniform sampler2D uVoile;
vec3 rampeFeu(float c) {
  vec3 r = mix(vec3(0.9, 0.24, 0.03), vec3(1.0, 0.47, 0.08), smoothstep(0.05, 0.4, c));
  r = mix(r, vec3(1.0, 0.75, 0.31), smoothstep(0.36, 0.7, c));
  return mix(r, vec3(1.0, 0.96, 0.82), smoothstep(0.66, 1.0, c));
}
// filaments : p en mètres, x dans le sens où ils s'étirent
float filaments(vec2 p) { return texture(uVoile, p * vec2(0.42, 1.5)).r; }
`;

const VERT = /* glsl */ `
${CURVE}
attribute vec2 aCoin;
attribute vec4 aDepart;  // place (rel. à uAncre), instant de naissance
attribute vec4 aVitesse; // m/s, durée de vie
attribute vec4 aPhys;    // poids (m/s²), frottement (1/s), taille (m), taille gagnée
attribute vec4 aStyle;   // forme, graine, chaleur, hauteur du sol (rel.)
uniform vec3 uAncre;
uniform float uT;
uniform vec2 uRes;
varying vec2 vCoin;
varying vec4 vStyle; // forme, graine, part de vie, chaleur
varying float vAge;
varying vec3 vPos;
varying vec3 vCentre;
varying float vTaille;
varying vec2 vDim; // demi-longueur et demi-largeur (m)
varying float vPres; // collé à la caméra, le feu s'efface : on doit toujours voir le joueur et le prochain coup
vec3 place(float t) {
  float k = aPhys.y;
  vec3 vt = vec3(0.0, -aPhys.x / k, 0.0);
  vec3 p = aDepart.xyz + vt * t + (aVitesse.xyz - vt) * (1.0 - exp(-k * t)) / k;
  if (aStyle.x > 1.5 && aStyle.x < 2.5) p.xz += vec2(sin(t * 5.0 + aStyle.y * 40.0), cos(t * 4.0 + aStyle.y * 70.0)) * 0.16 * t;
  p.y = max(p.y, aStyle.w + 0.03);
  return p;
}
void main() {
  float age = uT - aDepart.w;
  float u = age / aVitesse.w;
  if (u < 0.0 || u >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vCoin = aCoin;
  bool oeil = aStyle.x > 6.5;
  vStyle = vec4(aStyle.xy, u, aStyle.z);
  vAge = age;
  float taille = aPhys.z + aPhys.w * (1.0 - (1.0 - u) * (1.0 - u));
  vTaille = taille;
  vec4 wp = applyCurve(vec4(uAncre + place(age), 1.0));
  vCentre = wp.xyz;
  vPos = wp.xyz;
  vec4 mv = viewMatrix * wp;
  vDim = vec2(taille);
  vPres = 0.12 + 0.88 * smoothstep(1.5, 5.0, -mv.z);
  if (oeil) { mv.z += 0.1; vPres = max(vPres, 0.75); } // devant l'arcade, jamais au travers du crâne
  if (aStyle.x < 0.5) {
    // langue : couchée le long de sa course, d'autant plus longue qu'elle va vite, et qui s'étire en vieillissant
    vec3 av = place(age + 0.02) - place(max(0.0, age - 0.02));
    vec3 d3 = mat3(viewMatrix) * av;
    float vit = length(av) / 0.04;
    float l = length(d3.xy);
    vec2 d = l > 1e-4 ? d3.xy / l : vec2(0.0, 1.0);
    float couche = clamp(l / max(length(d3), 1e-4), 0.35, 1.0);
    vDim = vec2(taille * (1.6 + 0.24 * min(vit, 13.0)), taille * 0.62);
    vec2 q = aCoin * vec2(vDim.x * couche, vDim.y);
    q.x -= vDim.x * couche * 0.55; // la tête est à sa place, le corps suit
    mv.xy += d * q.x + vec2(-d.y, d.x) * q.y;
    vPos = (vec4(mv.xyz, 1.0) * viewMatrix).xyz;
    gl_Position = projectionMatrix * mv;
    return;
  }
  vec2 c = aCoin;
  if (aStyle.x < 1.5 || (oeil && aStyle.x < 7.5)) { c = vec2(aCoin.x * 0.62, aCoin.y * 1.15 + 1.0); vDim = taille * vec2(1.15, 0.62); } // la flamme : plus haute que large, posée sur son pied
  else if ((aStyle.x > 2.5 && aStyle.x < 3.5) || (aStyle.x > 5.5 && !oeil)) {
    float r = aStyle.y * 6.2832 + (fract(aStyle.y * 13.0) - 0.5) * 1.6 * u; // chaque bouffée roule à sa façon
    c = mat2(cos(r), sin(r), -sin(r), cos(r)) * aCoin;
  }
  if (oeil && aStyle.x < 7.5) {
    // accrochée à l'œil qui l'emporte, elle se couche à l'opposé de sa course
    vec3 w = mat3(viewMatrix) * aVitesse.xyz;
    c.x -= clamp(w.x * 0.45, -1.8, 1.8) * (aCoin.y * 0.5 + 0.5);
  }
  mv.xy += c * max(taille, 1.6 * -mv.z / (projectionMatrix[1][1] * 0.5 * uRes.y));
  vPos = (vec4(mv.xyz, 1.0) * viewMatrix).xyz; // rotation seule : direction depuis l'œil
  gl_Position = projectionMatrix * mv;
}
`;
const FRAG = /* glsl */ `
${NOISE}
${PROFONDEUR}
${FEUX}
uniform vec2 uRes;
uniform sampler2D uFeu;
uniform float uNight;
varying vec2 vCoin;
varying vec4 vStyle;
varying float vAge;
varying vec3 vPos;
varying vec3 vCentre;
varying float vTaille;
varying vec2 vDim;
varying float vPres;
out vec4 fragColor;
// image k (0 à 63) de l'explosion
vec2 image(vec2 uv, float k) {
  vec2 c = vec2(mod(k, 8.0), floor(k / 8.0));
  return texture(uFeu, vec2((c.x + uv.x) / 8.0, 1.0 - (c.y + 1.0 - uv.y) / 8.0)).rg;
}
void main() {
  float u = vStyle.z;
  bool oeil = vStyle.x > 6.5;
  float forme = oeil ? (vStyle.x < 7.5 ? 1.0 : 4.0) : vStyle.x;
  vec2 ec = gl_FragCoord.xy / uRes;
  if (forme > 4.5 && forme < 5.5) {
    // l'herbe brûlée : une tache posée sur le sol, lue dans la profondeur de l'image ; des braises y courent
    float z = lin(texture(tDepth, ec).r);
    vec3 q = vPos * (z / lin(gl_FragCoord.z)) + cameraPosition - vCentre;
    float n = fbm(q.xz * 1.9 + vStyle.y * 50.0) / 0.875;
    float r = length(q.xz) / vTaille + (n - 0.5) * 1.1;
    float m = smoothstep(1.0, 0.25, r) * smoothstep(0.3, 0.08, abs(q.y)) * smoothstep(1.0, 0.6, u);
    if (m < 0.01) discard;
    // la braise couve par points et par plaques, respire, et se retire vers le centre
    float froid = smoothstep(0.0, 0.75, u + (n - 0.5) * 0.35);
    float g = vnoise(q.xz * 26.0 + vStyle.y * 90.0);
    float v = fbm(q.xz * 6.0 + vStyle.y * 70.0) / 0.875;
    float souffle = 0.7 + 0.3 * sin(vAge * 3.1 + v * 25.0);
    float f = smoothstep(0.5 + 0.35 * froid, 1.0, g * 0.75 + v * 0.5) * (1.0 - froid) * souffle;
    f = clamp(f * 1.5 + smoothstep(0.62, 0.85, v) * (1.0 - froid) * 0.35 * souffle, 0.0, 1.0) * m;
    fragColor = vec4(vec3(0.045, 0.036, 0.028) * m * 0.7 + rampeFeu(0.1 + 0.6 * f) * f, m * 0.7);
    return;
  }
  if (forme > 3.5 && forme < 4.5) {
    // la lueur dans l'air
    float r2 = dot(vCoin, vCoin);
    float g = exp(-r2 * 4.2) - 0.015;
    if (g < 0.004) discard;
    float a = g * (1.0 - u) * (1.0 - u) * vStyle.w * mix(0.62, 1.0, uNight) * devantDecor(ec, oeil ? 0.03 : 1.2) * vPres;
    if (oeil) {
      // la prunelle : un point presque blanc dans sa lueur
      float p = smoothstep(0.09, 0.015, vCoin.x * vCoin.x * 0.7 + vCoin.y * vCoin.y * 2.2) * min(1.0, a * 3.0);
      fragColor = vec4(vec3(1.0, 0.34, 0.05) * a * 0.75 + vec3(1.0, 0.74, 0.32) * p, max(a * 0.25, p));
      return;
    }
    fragColor = vec4(vec3(1.0, 0.4, 0.09) * a, a * 0.12);
    return;
  }
  if (forme > 1.5 && forme < 2.5) {
    // braise qui monte : un point vif et son halo, qui palpite et rougit
    float r = length(vCoin);
    float a = (smoothstep(0.42, 0.1, r) + 0.3 * exp(-r * r * 5.0) * smoothstep(1.0, 0.6, r)) * (1.0 - smoothstep(0.6, 1.0, u)) * devantDecor(ec, 0.04);
    a *= 0.6 + 0.4 * sin(vAge * (11.0 + 14.0 * fract(vStyle.y * 9.0)) + vStyle.y * 90.0);
    if (a < 0.01) discard;
    fragColor = vec4(rampeFeu(clamp(vStyle.w * (1.1 - u), 0.0, 1.0)) * a, a * 0.6);
    return;
  }
  if (forme < 1.5) {
    bool langue = forme < 0.5;
    float graine = vStyle.y;
    float d;
    if (langue) {
      // pleine en tête, effilée en queue ; les filaments glissent vers l'arrière et la rongent
      vec2 p = vCoin * vDim;
      float n = filaments(p + vec2(graine * 13.0 + vAge * 2.2, graine * 7.0));
      float n2 = filaments(p * 2.3 + vec2(graine * 5.0 + vAge * 3.4, graine * 17.0 + n * 0.15));
      float w = mix(0.22, 0.8, smoothstep(-1.0, 0.5, vCoin.x)) * smoothstep(1.0, 0.72, vCoin.x);
      float y = (vCoin.y + (n - 0.45) * 0.5 * (1.0 - vCoin.x)) / max(w, 0.02);
      float corps = 1.0 - y * y;
      d = corps * 0.75 + (n * 0.65 + n2 * 0.5 - 0.55) * 1.5 - (1.0 - smoothstep(-1.0, 0.7, vCoin.x)) * 0.55 - u * u * 1.15 - 0.05;
      d *= smoothstep(1.0, 0.8, abs(vCoin.y)) * smoothstep(-1.0, -0.75, vCoin.x);
    } else {
      // flamme : les filaments sont debout et montent ; elle se resserre, ondule, et sa pointe se détache
      float h = vCoin.y * 0.5 + 0.5;
      vec2 p = vec2(h * 2.0 * vDim.x, vCoin.x * vDim.y) * (oeil ? 2.6 : 1.0); // petite, ses filaments le sont aussi
      float lent = filaments(vec2(p.x * 0.5 - vAge * 0.9 + graine * 9.0, graine * 5.0)) - 0.45;
      p.y += lent * 0.32 * h * vDim.x;
      float n = filaments(p + vec2(graine * 13.0 - vAge * 1.9, graine * 7.0));
      float n2 = filaments(p * 2.2 + vec2(graine * 3.0 - vAge * 3.2, graine * 11.0));
      float x = (vCoin.x + lent * 0.9 * h) / mix(0.72, 0.2, h);
      float vie = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.55, 1.0, u));
      d = (1.0 - x * x) * 0.8 + (n * 0.7 + n2 * 0.45 - 0.55) * 1.4 - h * 1.05 - (1.0 - vie) * 1.1 + 0.12;
      d *= smoothstep(1.0, 0.75, abs(vCoin.x)) * smoothstep(0.0, 0.1, h);
    }
    d = clamp(d * vStyle.w, 0.0, 1.1);
    float a = smoothstep(0.02, 0.55, d) * devantDecor(ec, oeil ? 0.02 : 0.25) * vPres;
    if (a < 0.008) discard;
    fragColor = vec4(rampeFeu(d) * a, a * mix(0.55, 0.92, smoothstep(0.2, 0.8, d)));
    return;
  }
  // l'explosion, ou sa fumée : deux images voisines du calcul, un peu de détail en plus, plus fin que la planche
  vec2 uv = vCoin * 0.5 + 0.5;
  if (fract(vStyle.y * 7.0) > 0.5) uv.x = 1.0 - uv.x;
  float n = filaments(vCoin * vec2(0.5, 0.35) + vec2(vStyle.y * 60.0 - vAge * 0.4, vStyle.y * 31.0)) - 0.45;
  uv = clamp(uv + vec2(n, -n) * 0.045, 0.012, 0.988);
  bool fumee = forme > 5.5;
  float k = (fumee ? 0.42 + 0.5 * u : 0.08 + 0.72 * u) * 63.0;
  vec2 f = mix(image(uv, floor(k)), image(uv, min(floor(k) + 1.0, 63.0)), fract(k));
  float devant = devantDecor(ec, 0.6) * vPres;
  float chaud = fumee ? 0.0 : clamp((f.r - 0.1) * 1.1 * vStyle.w * (1.0 + n * 1.5), 0.0, 1.1);
  float aF = smoothstep(0.02, 0.6, chaud) * devant;
  float aS = f.g * (fumee ? 0.85 * smoothstep(0.0, 0.2, u) : 0.55) * smoothstep(1.0, 0.4, u) * devant;
  if (aF + aS < 0.008) discard;
  vec3 suie = mix(mix(vec3(0.13, 0.115, 0.105), vec3(0.3, 0.27, 0.25), u), vec3(0.03, 0.028, 0.03), uNight);
  float a = aF * 0.88 + aS * (1.0 - aF);
  fragColor = vec4(rampeFeu(chaud) * aF + suie * aS * (1.0 - aF), a);
}
`;

// le ruban collé au fer : la nappe entière, que l'air déchire en lambeaux de plus en plus maigres. Un point du ruban garde la
// matière qu'il avait en naissant (uT moins son âge) : le feu reste dans l'air où la lame est passée
export const VIE_RUBAN = 0.3; // s
export const RUBAN_FEU = /* glsl */ `
${PROFONDEUR}
${FEUX}
uniform vec2 uRes;
uniform float uForce;
uniform float uT;
varying vec2 vBande;
varying vec3 vPos;
out vec4 fragColor;
void main() {
  float f = clamp(vBande.y, 0.0, 1.0);
  float x = vBande.x;
  float age = (1.0 - f) * ${VIE_RUBAN.toFixed(2)};
  float ne = uT - age;
  float n = filaments(vec2(ne * 13.0 + age * 5.0, x * 0.62 - age * 0.5));
  float n2 = filaments(vec2(ne * 27.0 + age * 9.0, x * 1.5 + n * 0.12 + 0.37));
  // plein au tranchant, il s'effiloche vers la hampe et vers l'arrière
  float corps = smoothstep(0.0, 0.85, x) * smoothstep(1.0, 0.9, x);
  float d = corps * (0.45 + 0.52 * f) + (n * 0.75 + n2 * 0.45 - 0.55) * 1.35 - (1.0 - f) * 0.8;
  d *= smoothstep(0.0, 0.12, x) * smoothstep(1.0, 0.965, x) * smoothstep(0.0, 0.2, f);
  // le tranchant lui-même, chauffé à blanc
  float fil = exp(-pow((x - 0.95) / mix(0.008, 0.022, f), 2.0)) * f * f * f;
  d = clamp(d + fil * 0.8, 0.0, 1.1);
  float a = smoothstep(0.02, 0.5, d) * uForce * devantDecor(gl_FragCoord.xy / uRes, 0.08);
  if (a < 0.008) discard;
  fragColor = vec4(rampeFeu(d) * a, a * mix(0.5, 0.92, smoothstep(0.2, 0.8, d)));
}
`;

// les deux images du feu, partagées par les particules et le ruban
const vide = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
vide.needsUpdate = true;
export const TEX_FEU = { uFeu: { value: vide }, uVoile: { value: vide } };
let demande = false;
export function chargerFeu(base = import.meta.env.BASE_URL) {
  if (demande) return;
  demande = true;
  const tl = new THREE.TextureLoader();
  tl.load(`${base}textures/feu-bouffee.webp`, (t) => {
    t.colorSpace = THREE.NoColorSpace;
    t.generateMipmaps = false; // les images se touchent
    t.minFilter = t.magFilter = THREE.LinearFilter;
    TEX_FEU.uFeu.value = t;
  });
  tl.load(`${base}textures/feu-voile.webp`, (t) => {
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    TEX_FEU.uVoile.value = t;
  });
}

export class FeuCoup {
  constructor() {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    geo.setAttribute('aCoin', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {};
    for (const n of ['aDepart', 'aVitesse', 'aPhys', 'aStyle']) {
      this.a[n] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, this.a[n]);
    }
    this.a.aDepart.array.fill(-1e3);
    this.a.aVitesse.array.fill(1);
    geo.instanceCount = 1;
    this.uniforms = { ...uniformesCalque(), ...TEX_FEU, uAncre: { value: new THREE.Vector3() }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      name: 'feu-coup', glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'feu des coups';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.chauffe = 4; // dessiné, vide, aux premières images : le programme se prépare
    this.ancre = new THREE.Vector3();
    this.t = this.fin = this.suivante = this.haut = 0;
    this.max = N;
    this.sale = false;
  }

  /** Coordonnées absolues ; chaleur : 0 (rouge) à 1 (blanc) ; sol : hauteur absolue qu'il ne traverse pas. Aucun objet créé. */
  naitre(forme, x, y, z, vx, vy, vz, vie, poids, frottement, taille, grossit, chaleur, sol = -1e6) {
    if (this.t >= this.fin) {
      this.t = this.fin = this.suivante = this.haut = 0;
      this.a.aDepart.array.fill(-1e3);
      this.ancre.set(x, y, z);
    }
    const i = this.suivante * 4;
    this.suivante = (this.suivante + 1) % this.max;
    this.haut = Math.min(this.max, Math.max(this.haut, this.suivante || this.max));
    const { aDepart: { array: D }, aVitesse: { array: V }, aPhys: { array: P }, aStyle: { array: S } } = this.a;
    D[i] = x - this.ancre.x; D[i + 1] = y - this.ancre.y; D[i + 2] = z - this.ancre.z; D[i + 3] = this.t;
    V[i] = vx; V[i + 1] = vy; V[i + 2] = vz; V[i + 3] = vie;
    P[i] = poids; P[i + 1] = Math.max(0.05, frottement); P[i + 2] = taille; P[i + 3] = grossit;
    S[i] = forme; S[i + 1] = Math.random(); S[i + 2] = chaleur; S[i + 3] = sol - this.ancre.y;
    this.fin = Math.max(this.fin, this.t + vie);
    this.sale = true;
  }

  // souffle > 0 : quelqu'un traverse le feu, il se couche et se dissipe (s)
  update(dt, pipeline, camera, origine) {
    this.t += dt * (this.souffle > 0 ? 6 : 1);
    if (this.souffle > 0) this.souffle -= dt;
    const m = this.mesh;
    m.visible = (this.t < this.fin || this.chauffe > 0) && !!pipeline?.sceneRT;
    if (!m.visible) return;
    if (this.chauffe > 0) this.chauffe--;
    this.max = MAX[pipeline.settings.quality] ?? N;
    if (this.suivante >= this.max) this.suivante = 0;
    majCalque(this.uniforms, pipeline, camera);
    this.montrer(origine);
  }

  // envoie ce qui vient de naître. Rappelée après les naissances d'une image : ce qui colle à un corps ne garde pas une image de retard
  montrer(origine) {
    if (this.sale) {
      for (const n in this.a) this.a[n].needsUpdate = true;
      this.sale = false;
    }
    this.mesh.geometry.instanceCount = Math.max(1, this.haut);
    this.uniforms.uT.value = this.t;
    this.uniforms.uAncre.value.set(this.ancre.x - origine.x, this.ancre.y - origine.y, this.ancre.z - origine.z);
  }
}
