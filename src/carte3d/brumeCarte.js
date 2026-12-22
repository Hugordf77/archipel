// Carte 3D (M) : brouillard de découverte, dessiné par-dessus l'image finale.
//
// Une texture de l'emprise (une case par 32 m, cases de world/fog.js) dit ce qui est découvert ; pour chaque
// pixel, la profondeur de la scène redonne sa position au sol (le ciel : le point de la mer visé), et un voile
// de nuages couleur parchemin couvre ce qui ne l'est pas, au bord adouci par du bruit. Branché par
// Pipeline.calqueCarte (après la composition, avant le calque des intempéries).
import * as THREE from 'three';
import { isRevealed, FOG_CELL } from '../world/fog.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform sampler2D tFog;
uniform mat4 uInvProj;
uniform mat4 uCamMonde;
uniform vec2 uOrigine;
uniform vec4 uBornes;
uniform float uTemps;
uniform float uForce;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bruit(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) {
    s += a * bruit(p);
    p *= 2.03;
    a *= 0.5;
  }
  return s;
}

void main() {
  float d = texture2D(tDepth, vUv).r;
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  v /= v.w;
  vec3 w = (uCamMonde * v).xyz;
  vec3 cam = uCamMonde[3].xyz;
  if (d >= 0.99999) {
    // ciel : on suit le regard jusqu'à la mer ; au-dessus de l'horizon, rien
    vec3 dir = normalize(w - cam);
    if (dir.y > -0.002) discard;
    w = cam + dir * (-cam.y / dir.y);
  }
  vec2 p = w.xz + uOrigine;
  vec2 uv = (p - uBornes.xy) / (uBornes.zw - uBornes.xy);
  float n = fbm(p / 140.0 + vec2(uTemps * 0.012, uTemps * 0.007));
  // découvert : 1 ; bord déchiré par le bruit, à l'échelle des cases
  // bord déchiré (≈ 70 m) et adouci : cinq lectures autour du point (les cases de 32 m ne font plus d'escalier,
  // ni de coins carrés)
  vec2 m = 1.0 / (uBornes.zw - uBornes.xy);
  vec2 q = uv + (vec2(n, fbm(p / 140.0 + 7.3)) - 0.5) * 140.0 * m;
  float vu = texture2D(tFog, q).r * 0.36;
  vu += texture2D(tFog, q + vec2(48.0, 0.0) * m).r * 0.16;
  vu += texture2D(tFog, q - vec2(48.0, 0.0) * m).r * 0.16;
  vu += texture2D(tFog, q + vec2(0.0, 48.0) * m).r * 0.16;
  vu += texture2D(tFog, q - vec2(0.0, 48.0) * m).r * 0.16;
  // hors de l'emprise du monde : voilé, avec un bord fondu et déchiré (pas de coupure droite)
  vec2 hors = max(uBornes.xy - p, p - uBornes.zw);
  float dehors = smoothstep(0.0, 520.0, max(hors.x, hors.y) + (n - 0.5) * 300.0);
  vu *= 1.0 - dehors;
  float voile = 1.0 - smoothstep(0.32, 0.68, vu + (n - 0.5) * 0.35);
  if (voile < 0.003) discard;
  // nuages couleur parchemin, ombrés de leurs replis
  float replis = fbm(p / 320.0 - vec2(uTemps * 0.006, 0.0));
  vec3 creme = vec3(0.965, 0.925, 0.84);
  vec3 ombre = vec3(0.80, 0.74, 0.70);
  vec3 col = mix(ombre, creme, smoothstep(0.25, 0.75, replis * 0.6 + n * 0.5));
  gl_FragColor = vec4(col, voile * uForce * (0.68 + 0.14 * n));
}`;

export class BrumeCarte {
  constructor(bounds) {
    this.bounds = bounds;
    this.tex = null;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        tDepth: { value: null },
        tFog: { value: null },
        uInvProj: { value: new THREE.Matrix4() },
        uCamMonde: { value: new THREE.Matrix4() },
        uOrigine: { value: new THREE.Vector2() },
        uBornes: { value: new THREE.Vector4() },
        uTemps: { value: 0 },
        uForce: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  // texture des cases découvertes (relue à chaque ouverture de la carte) ; renvoie le nombre de cases vues
  remplir(fog) {
    const B = this.bounds;
    const nx = Math.ceil((B.maxX - B.minX) / FOG_CELL);
    const nz = Math.ceil((B.maxZ - B.minZ) / FOG_CELL);
    const data = new Uint8Array(nx * nz);
    let vus = 0;
    for (let j = 0; j < nz; j++) {
      const z = B.minZ + (j + 0.5) * FOG_CELL;
      for (let i = 0; i < nx; i++) {
        if (isRevealed(fog, B.minX + (i + 0.5) * FOG_CELL, z)) {
          data[j * nx + i] = 255;
          vus++;
        }
      }
    }
    if (!this.tex || this.tex.image.width !== nx || this.tex.image.height !== nz) {
      this.tex?.dispose();
      this.tex = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
      this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
      this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    } else this.tex.image.data.set(data);
    this.tex.needsUpdate = true;
    this.material.uniforms.tFog.value = this.tex;
    this.material.uniforms.uBornes.value.set(B.minX, B.minZ, B.minX + nx * FOG_CELL, B.minZ + nz * FOG_CELL);
    return vus;
  }

  // appelé par le Pipeline après la composition (cible : l'écran)
  rendre(renderer, camera, depthTexture, origine, temps) {
    const u = this.material.uniforms;
    if (u.uForce.value <= 0.002 || !depthTexture || !this.tex) return;
    u.tDepth.value = depthTexture;
    u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uCamMonde.value.copy(camera.matrixWorld);
    u.uOrigine.value.set(origine.x, origine.z);
    u.uTemps.value = temps;
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.cam);
  }

  dispose() {
    this.tex?.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}
