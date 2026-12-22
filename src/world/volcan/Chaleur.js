// Chaleur lumineuse du volcan : une lueur orange qui émane du cratère (halo qui respire au-dessus du lac
// de lave, colonne de lumière) et un voile de chaleur orangé qui monte doucement et se dissout. Pas
// d'éruption : rien n'est projeté. Lisible de très loin (3 km et plus), de jour comme de nuit. Tout est
// calculé dans les shaders à partir du temps : aucune mise à jour par le processeur, deux appels de
// rendu.
//
// Dessinée dans le calque superposé (après la peinture), pour que la lueur garde sa couleur. Le relief
// la cache quand même : chaque fragment compare sa profondeur à celle de la scène (sceneRT), avec une
// marge douce (la lueur déborde de la lèvre du cratère). Brouillard très atténué : repère lointain.
//
// Évents : cratères en lave (`lave`) du relief de l'île `volcan-endormi`, sinon son plus grand cône.
import * as THREE from 'three';
import { U } from '../../core/globals.js';
import { CURVE, NOISE } from '../../render/shaders/chunks.js';
import { ILE_BY_ID } from '../islands/regions.js';
import { formeContext, formeHeight } from '../islands/gen/forme.js';

const ILE = 'volcan-endormi';
// au-delà, rien n'est dessiné (plan lointain de la caméra : 4 500 m)
const LOIN = 4600;
// bouffées du voile de chaleur, par évent
const N_VOILE = [64, 16];

// évents de l'île : [{ x, y, z (monde), r (rayon du cratère), f (force) }]
export function eventsVolcan() {
  const d = ILE_BY_ID.get(ILE);
  const reliefs = d?.forme?.reliefs?.filter((f) => f.t === 'volcan') || [];
  if (!reliefs.length) return [];
  let actifs = reliefs.filter((f) => f.lave);
  if (!actifs.length) actifs = [reliefs.reduce((a, b) => (b.h * b.r > a.h * a.r ? b : a))];
  actifs.sort((a, b) => b.h - a.h);
  const c = formeContext(d);
  return actifs.slice(0, 2).map((f, i) => ({
    x: d.x + f.x,
    // surface du lac de lave (ou fond du cratère)
    y: formeHeight(c, f.x, f.z),
    z: d.z + f.z,
    r: f.cratere || f.r * 0.15,
    f: i === 0 ? 1 : 0.45,
  }));
}

const COMMUN = /* glsl */ `
uniform float uT;
uniform vec4 uVent[2];
uniform vec2 uVentF;
uniform vec2 uViewport;
uniform float uNear;
uniform float uFar;
uniform float uNight;
uniform vec2 uFogRange;
`;

// test de profondeur doux contre la scène : 1 visible, 0 caché derrière le relief
const PROFONDEUR = /* glsl */ `
uniform sampler2D tDepth;
float linz(float z) { return uNear * uFar / (uFar - z * (uFar - uNear)); }
float visible(float tol) {
  float zs = texture(tDepth, gl_FragCoord.xy / uViewport).r;
  return clamp(1.0 + (linz(zs) - linz(gl_FragCoord.z)) / tol, 0.0, 1.0);
}
`;

// sortie : couleur prémultipliée ; de jour la lueur couvre en partie le fond (un orange ajouté au ciel
// clair virerait au blanc), la nuit elle s'ajoute
const SORTIE = /* glsl */ `
layout(location = 0) out highp vec4 outColor;
void sortie(vec3 col, float a, float dist, float couvreJour) {
  // brume : la lueur pâlit à peine
  col *= 1.0 - 0.3 * smoothstep(uFogRange.x, uFogRange.y, dist);
  outColor = vec4(col * a, a * couvreJour * (1.0 - uNight));
}
`;

// ---------------------------------------------------------------------------
// Lueurs : halo du cratère (aK.y = 0) et colonne de lumière (aK.y = 1), par évent (aK.x)
// ---------------------------------------------------------------------------
const LUEUR_VERT = /* glsl */ `
${CURVE}
${COMMUN}
in vec4 aK;
out vec2 vUv;
out float vA;
out float vDist;
out float vCol;
void main() {
  float v = aK.x;
  vec4 V = v < 0.5 ? uVent[0] : uVent[1];
  float F = v < 0.5 ? uVentF.x : uVentF.y;
  // respiration lente et léger frémissement
  float souffle = 0.86 + 0.1 * sin(uT * 1.3 + v * 2.0) + 0.04 * sin(uT * 5.1 + v);
  vec3 p = V.xyz;
  vec2 taille;
  if (aK.y < 0.5) {
    p.y += V.w * 0.35;
    // halo resserré sur la lèvre (20/12/2026 : plus large, il faisait un soleil vu de près)
    taille = vec2(V.w * 1.7);
    vA = (0.55 + 0.25 * uNight) * souffle * F;
    vCol = 0.0;
  } else {
    p.y += V.w * 2.0 + 40.0 * F;
    taille = V.w * vec2(3.0, 5.0) * (0.5 + 0.5 * F);
    vA = (0.16 + 0.1 * uNight) * souffle * F;
    vCol = 1.0;
  }
  vec4 mv = viewMatrix * applyCurve(modelMatrix * vec4(p, 1.0));
  vDist = length(mv.xyz);
  mv.xy += position.xy * taille;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy * 2.0;
}
`;

const LUEUR_FRAG = /* glsl */ `
${COMMUN}
${PROFONDEUR}
${SORTIE}
in vec2 vUv;
in float vA;
in float vDist;
in float vCol;
void main() {
  float d = length(vUv);
  if (d > 1.0) discard;
  float g = pow(1.0 - d, 2.0);
  // cœur jaune orangé, bord rouge orangé ; la colonne pâlit vers le haut
  vec3 col = mix(vec3(1.0, 0.28, 0.06), vec3(1.0, 0.58, 0.22), g * mix(0.8, 0.45, uNight));
  float a = g * vA;
  if (vCol > 0.5) a *= smoothstep(1.0, -0.6, vUv.y);
  sortie(col, a * visible(110.0), vDist, 0.5);
}
`;

// ---------------------------------------------------------------------------
// Voile de chaleur : bouffées orangées qui montent du cratère et se dissolvent
// ---------------------------------------------------------------------------
const VOILE_VERT = /* glsl */ `
${CURVE}
${COMMUN}
uniform vec2 uWindDir;
uniform float uWindStrength;
in vec4 aR;
in vec4 aK;
out vec2 vUv;
out float vF;
out float vA;
out float vDist;
out float vSeed;
void main() {
  float v = aK.x;
  vec4 V = v < 0.5 ? uVent[0] : uVent[1];
  float F = v < 0.5 ? uVentF.x : uVentF.y;
  float L = 26.0 + 10.0 * aR.w;
  float age = mod(uT + aR.x * L, L);
  float f = age / L;
  vec2 wind = uWindDir * (1.0 + 1.5 * uWindStrength);
  // dôme de chaleur : monte peu, s'élargit beaucoup
  float hgt = 210.0 * F * (1.0 - exp(-age / 11.0));
  float r = V.w * (0.5 + 1.7 * pow(f, 0.6));
  vec3 p = V.xyz + vec3(0.0, V.w * 0.2 + hgt, 0.0);
  p.xz += wind * age * f;
  p.xz += (aR.yz - 0.5) * V.w * (1.0 + 1.6 * f);
  vec4 mv = viewMatrix * applyCurve(modelMatrix * vec4(p, 1.0));
  float dist = length(mv.xyz);
  mv.xy += position.xy * r * 2.0;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy * 2.0;
  vF = f;
  // apparition, dissolution en montant, effacement quand la caméra entre dans la bouffée
  vA = smoothstep(0.0, 0.12, f) * pow(1.0 - f, 1.6) * smoothstep(r * 0.5, r * 1.5, dist) * F;
  vDist = dist;
  vSeed = aR.w * 37.0;
}
`;

const VOILE_FRAG = /* glsl */ `
${NOISE}
${COMMUN}
${PROFONDEUR}
${SORTIE}
in vec2 vUv;
in float vF;
in float vA;
in float vDist;
in float vSeed;
void main() {
  // bord peint qui ondule lentement (air chaud)
  float n = vnoise(vUv * 2.0 + vSeed + vec2(0.0, -uT * 0.25)) * 0.6 + vnoise(vUv * 4.5 - vSeed) * 0.4;
  float d = length(vUv) + (n - 0.5) * 0.5;
  if (d > 1.0) discard;
  float g = smoothstep(1.0, 0.2, d);
  // orange vif près du cratère, pêche pâle en montant
  // (la nuit, teintes plus profondes : les bouffées s'additionnent sans virer au blanc)
  vec3 col = mix(vec3(1.0, 0.45, 0.14), vec3(1.0, 0.74, 0.5), smoothstep(0.0, 0.7, vF));
  col = mix(col, vec3(0.95, 0.3, 0.08), uNight * 0.7);
  float a = g * vA * mix(0.32, 0.13, uNight) * (0.8 + 0.4 * n);
  sortie(col, a * visible(50.0), vDist, 0.6);
}
`;

function quad() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// tirage pseudo-aléatoire fixe (même lueur à chaque partie)
function tirage(graine) {
  let s = graine >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export class ChaleurVolcan {
  // scene : calque superposé ; root : groupe du monde (son décalage suit l'origine flottante)
  constructor({ scene, root, events = eventsVolcan() }) {
    this.root = root;
    this.events = events;
    this.t = 0;
    this.group = new THREE.Group();
    this.group.name = 'chaleur-volcan';
    this.group.visible = false;
    if (!events.length) return;
    scene.add(this.group);
    const e0 = events[0];
    const e1 = events[1] || { ...e0, f: 0 };
    this.u = {
      uT: { value: 0 },
      uVent: { value: [new THREE.Vector4(e0.x, e0.y, e0.z, e0.r), new THREE.Vector4(e1.x, e1.y, e1.z, e1.r)] },
      uVentF: { value: new THREE.Vector2(e0.f, e1.f) },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uNear: { value: 0.1 },
      uFar: { value: 4500 },
      tDepth: { value: null },
    };
    const n = events.length;
    this.voile = this.couche(VOILE_VERT, VOILE_FRAG, this.attributsVoile(n), 6);
    const aK = new Float32Array(n * 2 * 4);
    for (let v = 0; v < n; v++) aK.set([v, 0, 0, 0, v, 1, 0, 0], v * 8);
    this.lueur = this.couche(LUEUR_VERT, LUEUR_FRAG, { aK }, 7);
  }

  couche(vert, frag, attrs, order) {
    const g = quad();
    for (const [nom, arr] of Object.entries(attrs)) g.setAttribute(nom, new THREE.InstancedBufferAttribute(arr, 4));
    g.instanceCount = attrs.aK.length / 4;
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...U, ...this.u },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      // couleur prémultipliée, part couvrante dans l'alpha (voir SORTIE)
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = order;
    this.group.add(m);
    return m;
  }

  attributsVoile(n) {
    const total = N_VOILE.slice(0, n).reduce((a, b) => a + b, 0);
    const aR = new Float32Array(total * 4);
    const aK = new Float32Array(total * 4);
    const rnd = tirage(0x2545f491);
    let i = 0;
    for (let v = 0; v < n; v++) {
      for (let k = 0; k < N_VOILE[v]; k++, i++) {
        aR.set([k / N_VOILE[v], rnd(), rnd(), rnd()], i * 4);
        aK.set([v, 0, 0, 0], i * 4);
      }
    }
    return { aR, aK };
  }

  // camera : caméra de la scène ; depth : profondeur de la scène (pipeline.sceneRT.depthTexture)
  update(dt, camera, renderer, depth) {
    if (!this.events.length) return;
    // le temps reste petit pour la précision des sinus des shaders
    this.t = (this.t + dt) % 7200;
    const e = this.events[0];
    const cx = camera.position.x - this.root.position.x;
    const cz = camera.position.z - this.root.position.z;
    this.group.visible = Math.hypot(cx - e.x, cz - e.z) < LOIN;
    if (!this.group.visible) return;
    this.group.position.copy(this.root.position);
    const u = this.u;
    u.uT.value = this.t;
    renderer.getDrawingBufferSize(u.uViewport.value);
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.tDepth.value = depth;
  }
}
