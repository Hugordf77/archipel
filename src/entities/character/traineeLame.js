// Traînée de la lame : le fil lumineux laissé par le tranchant, son halo et un voile d'air presque transparent, tendus
// entre les positions récentes de la lame (arcLame.js), éteints en un dixième de seconde. Dessinée sur le calque
// posé après l'image (nette dans les deux styles), cachée par le décor. La même surface, dans une petite image à
// part (Pipeline.air), décale légèrement ce qu'on voit à travers : l'air remué. Aucune allocation en jeu.
import * as THREE from 'three';
import { ORIGIN } from '../../core/globals.js';
import { CURVE, STYLE } from '../../render/shaders/chunks.js';
import { LUMIERE_CALQUE, PROFONDEUR, majCalque, uniformesCalque } from '../../render/particulesCoup.js';

const N = 128; // échantillons gardés, au plus
export const VIE = 0.11; // s

const VERT = /* glsl */ `
${CURVE}
attribute vec2 aBande; // x : 0 au talon, 1 à la pointe ; y : fraîcheur (1 = maintenant)
varying vec2 vBande;
varying vec3 vPos;
void main() {
  vBande = aBande;
  vec4 wp = applyCurve(modelMatrix * vec4(position, 1.0));
  vPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const FRAG = /* glsl */ `
${STYLE}
${LUMIERE_CALQUE}
${PROFONDEUR}
uniform vec2 uRes;
uniform vec3 uSkyHorizon;
uniform float uForce;
uniform float uPlein;
uniform vec3 uFil;
varying vec2 vBande;
varying vec3 vPos;
out vec4 fragColor;
void main() {
  float f = clamp(vBande.y, 0.0, 1.0);
  float x = vBande.x;
  // le fil : un trait au bout de la lame, qui s'affine en s'éteignant ; le voile : à peine visible
  float l = mix(0.008, 0.028, f) * (1.0 + 0.7 * uPlein);
  // le bout neuf du ruban naît en douceur contre la lame
  f *= smoothstep(1.0, 0.86, f) * 0.5 + 0.5;
  float fil = exp(-pow((x - 0.975) / l, 2.0)) * f * f;
  float voile = smoothstep(0.35, 1.0, x) * smoothstep(1.0, 0.97, x) * f * f * f;
  // en duel, la lame entre dans le corps de l'ennemi : son sillage se lit encore un peu au travers
  float ecart = lin(texture(tDepth, gl_FragCoord.xy / uRes).r) - lin(gl_FragCoord.z);
  float devant = smoothstep(-0.95 * uPlein, 0.06, ecart) * uForce;
  // … et l'acier s'étire : des stries fines le long de sa course, vives au bout, jamais un voile laiteux
  float strie = 0.5 + 0.5 * sin(x * 71.0 + 2.4 * sin(x * 19.0));
  float file = smoothstep(0.2, 0.96, x) * smoothstep(1.0, 0.975, x) * (0.3 + 0.7 * strie * strie) * pow(f, 1.4) * uPlein;
  // halo du fil : lumière ajoutée à l'image, large et faible
  float halo = exp(-abs(x - 0.975) / 0.14) * smoothstep(1.0, 0.985, x) * f * f;
  float a = clamp((fil * (0.45 + 0.4 * uPlein) + voile * 0.06 + file * 0.72) * devant, 0.0, 0.92);
  if (a + halo * devant < 0.003) discard;
  // l'acier renvoie le ciel, et le soleil quand il est derrière
  vec3 V = normalize(vPos - cameraPosition);
  vec3 col = eclaireCalque(mix(uSkyHorizon, vec3(1.0), 0.6), vec3(0.0, 1.0, 0.0), V, 1.0, 0.6, vPos);
  // le fil brille un peu de lui-même, plus visible la nuit que le jour
  vec3 lum = uFil * (fil * mix(0.4, 0.75, uNight) + halo * mix(0.13, 0.22, uNight) + (fil * 0.5 + file * 0.42) * uPlein) * devant;
  fragColor = vec4(col * a + lum, a);
}
`;
// décalage de l'image vue à travers l'air remué : vers l'arrière de la lame, nul aux bords du ruban
const FRAG_AIR = /* glsl */ `
${PROFONDEUR}
uniform vec2 uResAir;
varying vec2 vBande;
varying vec3 vPos;
out vec4 fragColor;
void main() {
  float f = clamp(vBande.y, 0.0, 1.0);
  vec2 g = vec2(dFdx(f), dFdy(f));
  float l = length(g);
  vec2 d = l > 1e-5 ? g / l : vec2(0.0);
  float a = smoothstep(0.2, 0.75, vBande.x) * smoothstep(1.0, 0.9, vBande.x) * sin(f * 3.14159) * f;
  a *= devantDecor(gl_FragCoord.xy / uResAir, 0.3);
  fragColor = vec4((d * a * 127.0 + 128.0) / 255.0, 0.0, 1.0);
}
`;

export class TraineeLame {
  // fragment, vie (s), n : une autre matière, plus longue à s'éteindre (le feu de la hache du buffle, render/feuCoup.js)
  constructor({ fragment = FRAG, vie = VIE, n = N, uniforms = null } = {}) {
    this.max = n;
    this.vie = vie;
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.bande = new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('aBande', this.bande);
    const idx = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    geo.setDrawRange(0, 3);
    this.uniforms = { ...uniformesCalque(), uForce: { value: 1 }, uPlein: { value: 0 }, uFil: { value: new THREE.Color('#dcecff') }, uResAir: { value: new THREE.Vector2(1, 1) }, ...uniforms };
    const mat = (name, fragmentShader, o) => new THREE.ShaderMaterial({ name, glslVersion: THREE.GLSL3, uniforms: this.uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...o });
    this.mesh = new THREE.Mesh(geo, mat(fragment === FRAG ? 'trainee-lame' : 'ruban-feu', fragment, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.name = 'traînée de la lame';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    // l'air remué : sa scène, son maillage (même géométrie), lus par Pipeline.rendreAir
    this.air = new THREE.Mesh(geo, mat('air-lame', FRAG_AIR, { blending: THREE.NoBlending }));
    this.air.frustumCulled = false;
    this.sceneAir = new THREE.Scene();
    this.sceneAir.add(this.air);
    // dessinée, vide, aux premières images : les programmes se préparent avant le premier coup, sans à-coup
    this.chauffe = 4;
    this.pts = Array.from({ length: n }, () => ({ b: [0, 0, 0], p: [0, 0, 0], age: 9 }));
    this.debut = 0; // anneau : place du plus ancien échantillon vivant
    this.n = 0;
  }

  vider() {
    this.n = 0;
    this.mesh.visible = false;
  }

  // ajoute un arc balayé pendant les dt dernières secondes ; depuis : où le ruban commence, du talon (0) à la pointe (1)
  ajouter(arc, dt, depuis = 0.25) {
    for (const s of arc) {
      const N = this.max;
      if (this.n === N) this.debut = (this.debut + 1) % N;
      else this.n++;
      const e = this.pts[(this.debut + this.n - 1) % N];
      for (let i = 0; i < 3; i++) {
        e.b[i] = s.base[i] + (s.pointe[i] - s.base[i]) * depuis;
        e.p[i] = s.pointe[i];
      }
      e.age = (1 - s.u) * dt;
    }
  }

  vieillir(dt) {
    const N = this.max;
    for (let i = 0; i < this.n; i++) this.pts[(this.debut + i) % N].age += dt;
    while (this.n && this.pts[this.debut].age >= this.vie) {
      this.debut = (this.debut + 1) % N;
      this.n--;
    }
  }

  // ref : position de référence absolue (le joueur), pour des sommets petits et précis ; force : celle du coup ; plein : 0 le trait fin
  // de tous les jours, 1 le sillage d'un duel
  dessiner(ref, pipeline = null, camera = null, force = 1, plein = 0) {
    const m = this.mesh;
    const vif = this.n > 1;
    m.visible = vif || this.chauffe > 0;
    if (pipeline) pipeline.air = m.visible ? this : null;
    if (!m.visible) return;
    if (this.chauffe > 0) this.chauffe--;
    if (pipeline && camera) {
      majCalque(this.uniforms, pipeline, camera);
      this.uniforms.uForce.value = force;
      this.uniforms.uPlein.value = plein;
    }
    m.position.set(ref.x - ORIGIN.x, ref.y - ORIGIN.y, ref.z - ORIGIN.z);
    this.air.position.copy(m.position);
    if (!vif) {
      m.geometry.setDrawRange(0, 3);
      this.pos.array.fill(0, 0, 12);
      this.pos.needsUpdate = true;
      return;
    }
    for (let i = 0; i < this.n; i++) {
      const e = this.pts[(this.debut + i) % this.max];
      const f = 1 - e.age / this.vie;
      this.pos.setXYZ(i * 2, e.b[0] - ref.x, e.b[1] - ref.y, e.b[2] - ref.z);
      this.pos.setXYZ(i * 2 + 1, e.p[0] - ref.x, e.p[1] - ref.y, e.p[2] - ref.z);
      this.bande.setXY(i * 2, 0, f);
      this.bande.setXY(i * 2 + 1, 1, f);
    }
    this.pos.needsUpdate = this.bande.needsUpdate = true;
    m.geometry.setDrawRange(0, (this.n - 1) * 6);
  }
}
