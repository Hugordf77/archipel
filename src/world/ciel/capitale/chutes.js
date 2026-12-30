// EAUX de l'archipel céleste (23/12/2026, demande de l'utilisateur : « vraiment plus de cascades réalistes »). Tracés : eaux.bin, écrit
// par scripts/modeles/ile-ciel/blender/eaux.py (ruisseau posé sur le sol, bord, chute qui suit la roche et rebondit dessus).
// Toutes les chutes d'un lot tiennent en un maillage, leurs brumes en un second. Le motif est attaché à l'eau et non à la nappe :
// il se lit à l'instant où elle a quitté le bord (uTime - temps de chute), donc il accélère et s'étire comme elle.
import * as THREE from 'three';
import { U } from '../../../core/globals.js';
import { CURVE, NOISE, STYLE } from '../../../render/shaders/chunks.js';

const EAU_VERT = /* glsl */ `
${CURVE}
attribute vec4 aEau; // écart au milieu (m), chemin depuis le bord (m, négatif : ruisseau), choc sur la roche, part de la chute
attribute vec4 aNappe; // demi-largeur (m), graine, couche (0 fond, 1 devant), sens de la nappe (radians)
varying vec4 vEau;
varying vec4 vNappe;
varying float vLoin;
void main() {
  vEau = aEau;
  vNappe = aNappe;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * applyCurve(wp);
  vLoin = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const LUMIERE = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyAmbient;
vec3 jour(float eclaire) {
  // l'eau blanche renvoie tout le ciel : à l'ombre elle est gris perle, à peine bleue
  vec3 ciel = mix(vec3(dot(uSkyAmbient, vec3(0.333))), uSkyAmbient, 0.4);
  vec3 soleil = mix(vec3(dot(uSunColor, vec3(0.333))), uSunColor, 0.65);
  vec3 l = mix(ciel * vec3(0.76, 0.84, 0.93), ciel * 0.3 + soleil * 0.74, eclaire);
  return mix(l, vec3(0.22, 0.32, 0.47) * (0.65 + 0.6 * eclaire), uNight);
}
`;
const EAU_FRAG = /* glsl */ `
${STYLE}
${NOISE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
${LUMIERE}
varying vec4 vEau;
varying vec4 vNappe;
varying float vLoin;
void main() {
  float s = vEau.x, d = vEau.y, choc = vEau.z, fin = vEau.w;
  float demi = vNappe.x, graine = vNappe.y * 37.0, couche = vNappe.z;
  float chute = smoothstep(-1.0, 3.0, d);
  // temps passé depuis le bord : chute libre freinée par l'air (26 m/s au plus) ; en amont, ruisseau à 2,6 m/s
  float T = d > 0.0 ? sqrt(d * 0.204 + d * d / 676.0) : d / 2.6;
  float t = uTime - T;
  // les filets serpentent un peu et s'écartent
  float x = s + (vnoise(vec2(d * 0.021 + graine, 3.0)) - 0.5) * min(d * 0.05, 5.0) * chute;
  // détail trop fin pour l'écran : remplacé par sa moyenne
  float px = max(fwidth(s), 1e-4);
  float fin3 = 1.0 - smoothstep(0.08, 0.3, px);
  float fin2 = 1.0 - smoothstep(0.35, 1.3, px);
  float lit = vnoise(vec2(s * 0.42 + graine, d * 0.012)); // lignes de courant fixes, tenues par le bord
  float n1 = vnoise(vec2(x * 0.32 + graine, t * 0.85));
  float n2 = mix(0.5, vnoise(vec2(x * 1.15 + graine * 1.7, t * 2.3)), fin2);
  float n3 = mix(0.5, vnoise(vec2(x * 4.1 + graine * 2.3, t * 6.5)), fin3);
  float corps = 0.40 * n1 + 0.30 * n2 + 0.14 * n3 + 0.30 * lit;
  // bord effiloché, nappe trouée de plus en plus bas ; un choc sur la roche la fait éclater
  float u = abs(s) / demi;
  float rive = 1.0 - smoothstep(0.42 + 0.3 * n1, 0.72 + 0.35 * n1, u);
  float trou = mix(0.10, 0.62, smoothstep(0.02, 0.9, fin)) + couche * 0.13 - choc * 0.25;
  float nappe = smoothstep(trou, trou + mix(0.22, 0.42, fin), corps) * rive;
  // voile d'eau pulvérisée autour et sous la nappe
  float fume = vnoise(vec2(x * 0.11 + graine, t * 0.33)) * 0.65 + n1 * 0.35;
  float voile = (1.0 - smoothstep(0.2, 1.0, u)) * smoothstep(0.03, 0.55, fin + choc * 0.4) * smoothstep(0.18, 0.75, fume) * 0.5;
  float a = max(nappe * mix(0.96, 0.62, fin), voile);
  a *= 1.0 - smoothstep(0.55, 1.0, fin + (n1 - 0.5) * 0.35);
  // lumière : les paquets d'eau blanche accrochent le soleil, les creux restent bleutés
  vec2 sens = vec2(cos(vNappe.w), sin(vNappe.w));
  float face = clamp(dot(sens, normalize(uSunDir.xz + 1e-4)) * 0.45 + 0.55, 0.0, 1.0);
  float relief = clamp((n1 - 0.45) * 0.9 + (n2 - 0.45) * 0.95 + (n3 - 0.5) * 0.7 + 0.52 + choc * 0.3, 0.0, 1.0);
  float ecume = clamp(smoothstep(-0.5, 5.0, d) * 0.8 + relief * 0.4 + choc * 0.6, 0.0, 1.0);
  vec3 fond = vec3(0.42, 0.62, 0.65);
  vec3 blanc = mix(vec3(0.62, 0.74, 0.81), vec3(1.0), smoothstep(0.1, 0.8, relief));
  vec3 col = mix(fond, blanc, ecume) * jour(face * (0.45 + 0.55 * relief));
  // ruisseau : eau claire, rides et écume près du bord
  if (d < 1.0) {
    float bord = u + (vnoise(vec2(d * 0.16 + graine, sign(s) * 5.0)) - 0.5) * 0.2;
    float ride = vnoise(vec2(s * 0.8 + graine, t * 0.55)) * 0.5 + mix(0.5, vnoise(vec2(s * 2.2, t * 1.7)), fin2) * 0.3 + mix(0.5, vnoise(vec2(s * 6.0, t * 4.0)), fin3) * 0.2;
    vec3 eau = mix(vec3(0.34, 0.60, 0.62), vec3(0.52, 0.77, 0.79), smoothstep(0.25, 0.75, ride) * 0.7 + 0.3 * smoothstep(0.35, 0.75, bord));
    eau = mix(eau, vec3(0.96, 0.99, 1.0), max(0.75 * smoothstep(0.56, 0.95, ride + 0.3 * smoothstep(-10.0, 0.0, d)), 0.7 * smoothstep(0.66, 0.74, bord + (ride - 0.5) * 0.12))) * jour(0.85);
    col = mix(eau, col, chute);
    float berge = (1.0 - smoothstep(0.76, 0.80, bord)) * (1.0 - couche);
    a = mix(berge * 0.92, a, chute);
  }
  a *= 1.0 - 0.45 * smoothstep(1800.0, 6000.0, vLoin);
  if (a < 0.004) discard;
  outColor = vec4(sortieStyle(col), clamp(a, 0.0, 0.97));
  outNormal = vec4(0.0);
}
`;

// brume : grands flocons doux, étirés vers le bas, emportés par le vent de l'archipel
const BRUME_VERT = /* glsl */ `
${CURVE}
uniform float uTime;
attribute vec4 aBouffee; // place, taille (m)
attribute vec2 aSort; // graine, force
varying vec2 vUv;
varying vec3 vB;
varying float vLoin;
void main() {
  float ph = fract(uTime * 0.045 * (0.7 + 0.6 * aSort.x) + aSort.x * 7.31);
  float tour = aSort.x * 6.283 * 5.0;
  vec3 c = aBouffee.xyz + vec3(sin(tour) * 0.25 - 0.5 * ph, -0.75 * ph + 0.2, cos(tour) * 0.25 + 0.3 * ph) * aBouffee.w;
  vec4 mv = viewMatrix * applyCurve(modelMatrix * vec4(c, 1.0));
  float g = aBouffee.w * (0.55 + 0.75 * ph);
  mv.xy += position.xy * vec2(g, g * 1.5);
  vUv = position.xy * 2.0;
  vB = vec3(sin(ph * 3.14159) * aSort.y, aSort.x * 91.0, ph);
  vLoin = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const BRUME_FRAG = /* glsl */ `
${STYLE}
${NOISE}
layout(location = 0) out highp vec4 outColor;
layout(location = 1) out highp vec4 outNormal;
${LUMIERE}
varying vec2 vUv;
varying vec3 vB;
varying float vLoin;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float n = vnoise(vUv * vec2(1.9, 1.3) + vB.y) * 0.6 + vnoise(vUv * vec2(4.6, 3.0) + vB.yy * 1.7 + vec2(0.0, vB.z * 1.5)) * 0.4;
  float a = (1.0 - r * r) * smoothstep(0.25 + 0.3 * r, 0.95, n + 0.12) * vB.x;
  a *= smoothstep(6.0, 40.0, vLoin) * (1.0 - 0.5 * smoothstep(1800.0, 6000.0, vLoin));
  if (a < 0.004) discard;
  outColor = vec4(sortieStyle(vec3(0.97, 0.99, 1.0) * jour(0.75)), a);
  outNormal = vec4(0.0);
}
`;

const matiere = (nom, vertexShader, fragmentShader) => new THREE.ShaderMaterial({
  name: nom, glslVersion: THREE.GLSL3, uniforms: { ...U }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

// petite chute d'une terrasse à l'autre : même tracé que celles d'eaux.bin, écrit ici
export function chuteDeTerrasse([x, y, z, dir, l, h]) {
  const [dx, dz] = [Math.cos(dir), Math.sin(dir)];
  const r = [-2, -0.5, 0.4, 1.5, 3, 5, 8, 11, 14, 18, 24].filter((d) => d < h - 1).concat(h).map((d) => {
    const a = d < 0 ? d : 0.3 + 1.1 * Math.sqrt(d * 0.2);
    const choc = d > h - 2.5 ? 1 : 0;
    return [...[-0.5, -0.25, 0, 0.25, 0.5].map((u) => [x + dx * a - dz * u * l, y - Math.max(d, 0) + 0.15, z + dz * a + dx * u * l, choc]), d];
  });
  return { l, h, dir, r, pied: true };
}

// liste : { f : tracé, matrice : place de l'île (ou rien), e : échelle }
export function construireEaux(liste, nom) {
  const [pos, eau, nap, idx, bouffees] = [[], [], [], [], []];
  const p = new THREE.Vector3();
  let sort = 1;
  const rnd = () => (sort = (sort * 16807) % 2147483647) / 2147483647;
  for (const { f, matrice, e = 1, cap = 0 } of liste) {
    const graine = rnd();
    const dir = f.dir - cap;
    const [cx, cz] = [Math.cos(f.dir), Math.sin(f.dir)];
    const place = (x, y, z) => {
      p.set(x, y, z);
      return matrice ? p.applyMatrix4(matrice) : p;
    };
    // une bruine de plus devant les grandes nappes
    for (let couche = 0; couche < (f.l * e > 5 && !f.pied ? 2 : 1); couche++) {
      let avant = -1;
      for (const rang of f.r) {
        const d = rang[5];
        if (couche && d < 0) continue;
        const part = Math.max(0, d) / f.h * (f.pied ? 0.25 : 1);
        const n0 = pos.length / 3;
        // la nappe dessinée est plus large que l'eau : ses bords se déchirent dedans
        const large = (d < 0 ? 1.15 : 1.5) + 0.5 * part + couche * 0.35;
        const devant = couche * (0.6 + Math.max(0, d) * 0.012);
        const m = rang[2];
        const demi = Math.hypot(rang[4][0] - rang[0][0], rang[4][2] - rang[0][2]) * 0.5 * large * e;
        for (let j = 0; j < 5; j++) {
          const [x, y, z, choc] = rang[j];
          place(m[0] + (x - m[0]) * large + cx * devant, y, m[2] + (z - m[2]) * large + cz * devant);
          pos.push(p.x, p.y, p.z);
          eau.push(((j - 2) / 2) * demi, d * e, Math.max(choc, 0), part);
          nap.push(demi, graine + couche * 0.37, couche, dir);
          if (avant >= 0 && j < 4) idx.push(avant + j, n0 + j, avant + j + 1, avant + j + 1, n0 + j, n0 + j + 1);
        }
        avant = n0;
        // brume : aux chocs, au pied, et là où la chute se défait ; loin du bord, pour ne pas blanchir l'herbe
        const choc = Math.max(...rang.slice(0, 5).map((q) => q[3]));
        if (couche || f.l * e < 1.6) continue;
        const force = f.pied ? (choc ? 0.5 : 0) : Math.max(choc > 0.55 && d > 30 ? 0.42 : 0, part > 0.42 ? 0.34 * Math.min(1, (part - 0.42) * 4) : 0);
        if (!force) continue;
        place(m[0] + cx * 1.5 + (rnd() - 0.5) * f.l, m[1], m[2] + cz * 1.5 + (rnd() - 0.5) * f.l);
        bouffees.push([p.x, p.y, p.z, (f.pied ? f.l * 0.8 : Math.min(f.l * (1.1 + 1.3 * part) + 5, d * 0.7)) * e * (0.8 + 0.5 * rnd()), rnd(), force]);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEau', new THREE.Float32BufferAttribute(eau, 4));
  g.setAttribute('aNappe', new THREE.Float32BufferAttribute(nap, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const groupe = new THREE.Group();
  groupe.name = nom;
  const nappes = new THREE.Mesh(g, matiere('eau-celeste', EAU_VERT, EAU_FRAG));
  nappes.name = `${nom}-nappes`;
  // le ruisseau passe devant les bosses de l'herbe
  Object.assign(nappes.material, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  nappes.renderOrder = 2;
  groupe.add(nappes);
  if (bouffees.length) {
    const b = new THREE.InstancedBufferGeometry();
    const plan = new THREE.PlaneGeometry(1, 1);
    b.index = plan.index;
    b.setAttribute('position', plan.attributes.position);
    b.setAttribute('aBouffee', new THREE.InstancedBufferAttribute(new Float32Array(bouffees.flatMap((q) => q.slice(0, 4))), 4));
    b.setAttribute('aSort', new THREE.InstancedBufferAttribute(new Float32Array(bouffees.flatMap((q) => q.slice(4))), 2));
    b.instanceCount = bouffees.length;
    b.boundingSphere = g.boundingSphere.clone();
    b.boundingSphere.radius += 60;
    const brume = new THREE.Mesh(b, matiere('brume-celeste', BRUME_VERT, BRUME_FRAG));
    brume.name = `${nom}-brume`;
    brume.renderOrder = 3;
    groupe.add(brume);
  }
  return groupe;
}
