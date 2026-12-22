// Petite faune des prés (22/12/2026) : dessin et sons des sauterelles, des volées de passereaux et des moucherons qui
// vivent dans l'herbe autour du joueur. Logique : petiteFauneLogique.js ; formes : petiteFauneModeles.js.
// Coût : au plus huit dessins instanciés (posé, en l'air, deux ailes, pour deux espèces) et un pour toutes les nuées.
import * as THREE from 'three';
import { LAYER_SHADOW, ORIGIN, U } from '../../core/globals.js';
import { MAT } from '../../models/kit/materials.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { groundAt } from '../../world/navigation.js';
import { ESSAIMS, Essaims, Sauterelles, Volees } from './petiteFauneLogique.js';
import { modeleOiseau, modeleSauterelle } from './petiteFauneModeles.js';

const PAR_ESSAIM = 34;
const _m = new THREE.Matrix4();
const _a = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector2();

// une espèce : deux corps (posé, en l'air) et deux ailes, en maillages instanciés
class Lot {
  constructor(racine, nom, modele, places, robes, ombre) {
    const mat = toonMaterial({ ...MAT.fauna });
    this.attache = modele.attache;
    this.robes = robes.map((c) => new THREE.Color(...c));
    this.meshes = [modele.pose, modele.vol, ...modele.ailes].map((geo, i) => {
      const o = new THREE.InstancedMesh(geo, mat, places);
      o.name = `petite-faune-${nom}-${['pose', 'vol', 'aile-g', 'aile-d'][i]}`;
      o.count = 0;
      o.visible = false;
      o.frustumCulled = false;
      o.matrixAutoUpdate = false;
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.setColorAt(0, this.robes[0]);
      if (ombre) o.layers.enable(LAYER_SHADOW);
      racine.add(o);
      return o;
    });
  }

  debut() {
    for (const o of this.meshes) o.count = 0;
  }

  mettre(k, m, robe) {
    const o = this.meshes[k];
    o.setMatrixAt(o.count, m);
    o.setColorAt(o.count++, this.robes[Math.floor(robe * this.robes.length * 0.999)]);
  }

  // corps en l'air ou posé ; aile : angle des ailes (rad, levées au-dessus de 0), replie : 0 ouvertes, 1 serrées
  dessiner(x, y, z, cap, tangage, roulis, taille, robe, vol, aile = 0, replie = 0) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(tangage, cap, roulis, 'YXZ')), _s.setScalar(taille));
    this.mettre(vol ? 1 : 0, _m, robe);
    if (!vol) return;
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1;
      _a.compose(_v.set(this.attache[0] * s, this.attache[1], this.attache[2]), _q.setFromEuler(_e.set(0, s * replie * 1.35, s * aile, 'ZYX')), _s.set(1 - replie * 0.35, 1, 1));
      this.mettre(2 + k, _a.premultiply(_m), robe);
    }
  }

  fin() {
    for (const o of this.meshes) {
      o.visible = o.count > 0;
      if (!o.visible) continue;
      o.instanceMatrix.needsUpdate = true;
      o.instanceColor.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------------------------------------- moucherons
// Des points dansants autour du centre de leur nuée, dessinés par-dessus l'image (comme la poussière, particules.js) et
// cachés par le décor d'après la profondeur de la scène. Sombres devant le pré, dorés à contre-jour
const vertM = /* glsl */ `
attribute vec2 aCoin;
attribute vec4 aGraine;
attribute float aNuee;
uniform vec4 uNuees[${ESSAIMS}]; // centre (scène), présence
uniform vec4 uFormes[${ESSAIMS}]; // rayon, ouverture, phase
uniform vec3 uQui;
uniform vec2 uRes;
uniform float uTime;
varying vec2 vCoin;
varying vec3 vPos;
varying float vAlpha;
void main() {
  int n = int(aNuee + 0.5);
  vec4 N = uNuees[n];
  vec4 F = uFormes[n];
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (N.w < 0.01) return;
  float t = uTime + F.z + aGraine.w * 40.0;
  // vol nerveux : une errance lente dans la colonne, des crochets rapides par-dessus
  vec3 lent = vec3(sin(t * (0.7 + aGraine.x) + aGraine.y * 40.0), sin(t * (0.9 + aGraine.y) + aGraine.z * 40.0), sin(t * (0.8 + aGraine.z) + aGraine.x * 40.0));
  vec3 vif = vec3(sin(t * (7.0 + aGraine.y * 6.0)), sin(t * (9.0 + aGraine.z * 7.0) + 2.0), sin(t * (8.0 + aGraine.x * 6.0) + 4.0));
  vec3 p = (lent * vec3(1.0, 1.35, 1.0) * (0.35 + 0.65 * aGraine.w) + vif * 0.16) * F.x;
  vec3 wp = N.xyz + p + vec3(sin(t * 0.05) * 0.3, 0.0, cos(t * 0.04) * 0.3);
  // quelqu'un la traverse : les moucherons s'écartent de lui et montent un peu
  vec2 e = wp.xz - uQui.xz;
  float d = length(e) + 1e-3;
  wp.xz += e / d * F.y * max(0.0, 1.15 - d) * (0.8 + 0.5 * aGraine.x);
  wp.y += F.y * 0.3 * aGraine.z;
  vPos = wp;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float dist = -mv.z;
  float px = mix(0.010, 0.017, aGraine.x) / max(dist, 0.1) * projectionMatrix[1][1] * 0.5 * uRes.y;
  float pxC = clamp(px, 1.5, 7.0);
  // plus petit qu'un pixel : il pâlit au lieu de scintiller ; collé à l'objectif : effacé
  vAlpha = N.w * clamp(px / pxC, 0.3, 1.0) * smoothstep(0.5, 1.4, dist) * (1.0 - smoothstep(17.0, 24.0, dist));
  vec4 cp = projectionMatrix * mv;
  cp.xy += aCoin * pxC / uRes * 2.0 * cp.w;
  gl_Position = cp;
  vCoin = aCoin;
}
`;
const fragM = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform vec2 uNearFar;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec2 vCoin;
varying vec3 vPos;
varying float vAlpha;
out vec4 fragColor;
float lin(float z) { return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x)); }
void main() {
  float r = length(vCoin);
  if (r > 1.0) discard;
  float devant = smoothstep(0.0, 0.12, lin(texture(tDepth, gl_FragCoord.xy / uRes).r) - lin(gl_FragCoord.z));
  float face = pow(max(dot(normalize(vPos - cameraPosition), uSunDir), 0.0), 3.0);
  vec3 col = mix(vec3(0.13, 0.11, 0.08), uSunColor * vec3(1.0, 0.88, 0.62), clamp(face * 1.3, 0.0, 0.9));
  float a = vAlpha * smoothstep(1.0, 0.35, r) * devant * 0.85;
  if (a < 0.004) discard;
  fragColor = vec4(col * a, a);
}
`;

function nuees(calque) {
  const n = ESSAIMS * PAR_ESSAIM;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  geo.setAttribute('aCoin', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const graine = Float32Array.from({ length: n * 4 }, () => Math.random());
  geo.setAttribute('aGraine', new THREE.InstancedBufferAttribute(graine, 4));
  geo.setAttribute('aNuee', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => Math.floor(i / PAR_ESSAIM)), 1));
  geo.instanceCount = n;
  const vecs = () => Array.from({ length: ESSAIMS }, () => new THREE.Vector4());
  const mat = new THREE.ShaderMaterial({
    name: 'moucherons',
    glslVersion: THREE.GLSL3,
    uniforms: {
      uTime: U.uTime,
      uSunDir: U.uSunDir,
      uSunColor: U.uSunColor,
      uNuees: { value: vecs() },
      uFormes: { value: vecs() },
      uQui: { value: new THREE.Vector3() },
      tDepth: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uNearFar: { value: new THREE.Vector2(0.1, 2000) },
    },
    vertexShader: vertM,
    fragmentShader: fragM,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const o = new THREE.Mesh(geo, mat);
  o.name = 'moucherons';
  o.frustumCulled = false;
  o.visible = false;
  calque.add(o);
  return o;
}

// -------------------------------------------------------------------------------------------------- le tout
export class PetiteFaune {
  // racine : groupe du monde (coordonnées absolues) ; calque : scène dessinée par-dessus l'image ; herbe : HerbeSystem
  constructor({ racine, calque, herbe, audio = null }) {
    this.actif = true;
    this.audio = audio;
    this.monde = { sol: (x, z) => groundAt(x, z).y, herbe: (x, z) => herbe.herbeA(x, z) };
    this.sauterelles = new Sauterelles();
    this.volees = new Volees();
    this.essaims = new Essaims();
    this.lotS = new Lot(racine, 'sauterelle', modeleSauterelle(), this.sauterelles.liste.length, [[1, 1, 1], [1.08, 0.96, 0.8], [1.45, 0.98, 0.85]], false);
    this.lotO = new Lot(racine, 'oiseau', modeleOiseau(), this.volees.volees.reduce((n, v) => n + v.oiseaux.length, 0), [[1, 1, 1], [0.86, 0.84, 0.84], [1.12, 1.05, 0.94]], true);
    this.nuees = nuees(calque);
    this.qui = { x: 0, z: 0, v: 0, dx: 0, dz: 1 };
    this.sons = [];
    this.t = 0;
    this.chant = 3;
    this.repos = 0;
  }

  // joueur : Player ; pluie 0 à 1 ; aPied : ni en vol, ni à bord
  update(dt, joueur, camera, { pluie = 0, aPied = true } = {}) {
    const q = this.qui;
    this.t += dt;
    q.x = joueur.pos.x;
    q.z = joueur.pos.z;
    const v = Math.hypot(joueur.vel.x, joueur.vel.z);
    q.v = v;
    q.dx = v > 0.3 ? joueur.vel.x / v : Math.sin(joueur.facing);
    q.dz = v > 0.3 ? joueur.vel.z / v : Math.cos(joueur.facing);
    const jour = 1 - U.uNight.value;
    const dehors = this.actif && aPied && jour > 0.35 && pluie < 0.5;
    this.sauterelles.update(dt, q, this.monde, this.sons, dehors);
    this.volees.update(dt, q, this.monde, this.sons, dehors);
    this.essaims.update(dt, q, this.monde, this.sons, dehors ? jour * (1 - pluie) : 0);
    this.dessiner();
    this.bruits(dt, camera, dehors);
  }

  dessiner() {
    const S = this.lotS;
    S.debut();
    for (const s of this.sauterelles.liste) {
      if (s.etat === 'absente') continue;
      const vol = s.etat === 'saut';
      // sans ailes (petit bond) : elles restent serrées
      S.dessiner(s.x, s.y, s.z, s.cap, s.tangage, 0, s.taille, s.robe, vol, s.ailes ? 0.35 + 0.75 * Math.sin(this.t * 170 + s.robe * 9) : 0.05, s.ailes ? 0 : 0.95);
    }
    S.fin();
    const O = this.lotO;
    O.debut();
    for (const { oiseaux } of this.volees.volees) {
      for (const o of oiseaux) {
        if (o.etat === 'absent') continue;
        const vol = o.etat === 'vol';
        const y = o.y + (vol ? 0 : Math.sin(Math.PI * o.hop) * 0.07);
        const pique = vol ? 0 : 0.75 * Math.sin(Math.PI * o.pique);
        O.dessiner(o.x, y, o.z, o.cap, o.tangage + pique, o.roulis, o.taille, o.robe, vol, o.battement * (0.12 + 1.0 * Math.sin(o.aile)), 1 - o.battement);
      }
    }
    O.fin();
  }

  // juste avant l'image, une fois l'origine flottante fixée (Game.frame) : les nuées vivent dans le repère de la scène
  avantRendu(pipeline, camera) {
    const u = this.nuees.material.uniforms;
    let vu = false;
    this.essaims.liste.forEach((e, k) => {
      const la = e.etat === 'la';
      u.uNuees.value[k].set(e.x - ORIGIN.x, e.y, e.z - ORIGIN.z, la ? e.force : 0);
      u.uFormes.value[k].set(e.rayon, e.ouvert, e.phase, 0);
      vu ||= la && e.force > 0.01;
    });
    this.nuees.visible = vu && !!pipeline.sceneRT;
    if (!this.nuees.visible) return;
    u.uQui.value.set(this.qui.x - ORIGIN.x, 0, this.qui.z - ORIGIN.z);
    u.tDepth.value = pipeline.sceneRT.depthTexture;
    // taille de l'image affichée : la scène peut être rendue plus petite (résolution adaptative)
    u.uRes.value.copy(pipeline.renderer.getDrawingBufferSize(_t));
    u.uNearFar.value.set(camera.near, camera.far);
  }

  // coup d'épée dans l'herbe
  effrayer(x, z, rayon) {
    if (!this.actif) return;
    this.sauterelles.effrayer(x, z, rayon, this.monde, this.sons);
    this.volees.effrayer(x, z, rayon * 3, this.sons);
  }

  bruits(dt, camera, dehors) {
    const A = this.audio;
    this.repos -= dt;
    // côté d'où vient le son, d'après la caméra ; et ce qu'il en reste avec la distance
    const m = camera.matrixWorld.elements;
    const place = (x, z, portee) => {
      const dx = x - this.qui.x;
      const dz = z - this.qui.z;
      const d = Math.hypot(dx, dz);
      return { pan: Math.max(-0.9, Math.min(0.9, (dx * m[0] + dz * m[2]) / (d + 3))), k: Math.max(0, 1 - d / portee) };
    };
    for (const s of this.sons.splice(0)) {
      const { pan, k } = place(s.x, s.z, s.type === 'envolee' ? 45 : 14);
      const force = s.force * k;
      if (force < 0.03) continue;
      if (s.type === 'envolee') A?.envolee?.(force, pan);
      else if (s.type === 'moucherons') A?.moucherons?.(force, pan);
      else if (this.repos <= 0) {
        // plusieurs sauts à la fois : un son toutes les 60 ms au plus
        this.repos = 0.06;
        A?.sauterelle?.(force, pan);
      }
    }
    // stridulation : une sauterelle posée non loin, de temps en temps
    this.chant -= dt;
    if (this.chant > 0) return;
    this.chant = 1.8 + Math.random() * 4.5;
    const la = dehors ? this.sauterelles.liste.filter((s) => s.etat === 'pose') : [];
    if (!la.length) return;
    const s = la[Math.floor(Math.random() * la.length)];
    const { pan, k } = place(s.x, s.z, 22);
    if (k > 0.05) A?.stridule?.(k, pan);
  }
}
