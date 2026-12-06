// Filaments des cheveux du joueur (06/12/2026 ; demande : « un effet poil brosse où tu vois des petits filaments de
// cheveux, style 2026 Unreal Engine »). Des milliers de cheveux fins posés sur la coupe PER-026 : sur chaque mèche,
// des touffes qui s'effilent chacune vers sa pointe ; sur la calotte et la nuque, des cheveux couchés dans le sens du
// coiffé. Chacun suit sa mèche guide simulée (cheveuxVivants.js), calculé sur la carte graphique (shaders/fils.js).
// Les lames de la coupe restent dessous, amincies et assombries : le volume, et l'ombre portée.
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { FILS_VERT } from '../../render/shaders/fils.js';
import { NOEUDS } from './mechesSim.js';
import { B, REST, ID, versReel } from '../../models/personnage/index.js';
import { MECHES_LISTE, MECHE_CODE, CAP, NUQUE, meche, mechePoint, largeur } from '../../models/personnage/coupes/index.js';

export const FILS = {
  parMeche: 400, // filaments d'une mèche moyenne (au prorata de sa surface)
  touffes: 15, // touffes par mèche
  calotte: 5200,
  nuque: 2000,
  segments: 8,
  largeur: [0.00042, 0.0009], // demi-largeur (m)
  bout: 0.3, // largeur de la pointe d'une mèche, en part de sa demi-largeur : la brosse, pas la lame
  pres: 2.6, // m : au-delà, moins de filaments, plus larges
  mini: 700,
};

// suite pseudo-aléatoire fixe : la même coiffure à chaque construction
function alea(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Filaments au repos (repère de la tête, origine au pivot) : liste de { p: 4 points, n, guide, t: [pied, pointe], w }.
// presentes : mèches de la coupe affichées ; bob : haut de la tête couvert
export function semerFilaments(presentes, { bob = false, F = FILS } = {}) {
  const r = alea(26);
  const loc = (v) => new THREE.Vector3(...versReel(B.HEAD, v.toArray())).sub(new THREE.Vector3(...REST[B.HEAD]));
  const out = [];
  const demi = () => F.largeur[0] + (F.largeur[1] - F.largeur[0]) * r();
  const tete = new THREE.Vector3(CAP.c[0], CAP.c[1] - 0.04, CAP.c[2]);
  const surface = (s) => s[3] * s[2];
  const moyenne = MECHES_LISTE.reduce((a, { s }) => a + surface(s), 0) / MECHES_LISTE.length;

  for (const m of presentes) {
    const { s } = MECHES_LISTE[m];
    const f = meche(s);
    const touffes = Array.from({ length: F.touffes }, (_, i) => {
      // touffes réparties sur le pourtour de la mèche, une au cœur : la pointe la plus longue
      const a = (i / (F.touffes - 1)) * Math.PI * 2 + r() * 0.5;
      const q = i === F.touffes - 1 ? 0 : 0.55 + 0.35 * r();
      return { x: Math.cos(a) * q, z: Math.sin(a) * q, t: i === F.touffes - 1 ? 1.08 : 0.74 + 0.34 * r() };
    });
    const nb = Math.round((F.parMeche * surface(s)) / moyenne);
    for (let i = 0; i < nb; i++) {
      const T = touffes[Math.floor(r() * touffes.length)];
      const fou = r() < 0.06;
      // pied du filament, sur la peau de la lame
      const a = Math.atan2(T.z, T.x) + (r() - 0.5) * 1.5 + (T.x === 0 ? r() * 6.28 : 0);
      const q = 0.82 + 0.2 * r();
      const x0 = Math.cos(a) * q;
      const z0 = Math.sin(a) * q;
      const tp = (r() < 0.2 ? 0.35 + 0.25 * r() : 0.1 + 0.2 * r());
      const tb = Math.max(tp + 0.3, T.t - 0.2 * r() * r() + (fou ? 0.04 : 0));
      const jx = (r() - 0.5) * (fou ? 0.5 : 0.16);
      const jz = (r() - 0.5) * (fou ? 0.5 : 0.16);
      const p = [];
      for (let j = 0; j < 4; j++) {
        const t = tp + ((tb - tp) * j) / 3;
        const k = [0, 0.15, 0.5, 0.86][j];
        const w = s[3] * Math.max(t < 1 ? largeur(s[9], t) : 0, F.bout * Math.min(1, t));
        const x = x0 + (T.x - x0) * k + (jx * j) / 3;
        const z = z0 + (T.z - z0) * k + (jz * j) / 3;
        p.push(loc(mechePoint(s, t).addScaledVector(f.x, x * w).addScaledVector(f.z, z * w * f.ep(Math.min(1, t)))));
      }
      const n = f.x.clone().multiplyScalar(x0 * f.ep(0.5)).addScaledVector(f.z, z0).normalize();
      n.addScaledVector(mechePoint(s, 0.5).sub(tete).normalize(), 0.45).normalize();
      out.push({ p, n, guide: m, t: [tp, tb], w: demi() });
    }
  }

  // calotte et nuque : couchés sur l'ellipsoïde, depuis le sommet, dans le sens du coiffé
  const milieux = presentes.map((m) => ({ m, p: mechePoint(MECHES_LISTE[m].s, 0.3) }));
  const couche = (E, nb, garde) => {
    const c = new THREE.Vector3(...E.c);
    const sur = (v, h) => {
      const u = v.clone().sub(c);
      const k = 1 / Math.hypot(u.x / E.r[0], u.y / E.r[1], u.z / E.r[2]);
      const n = new THREE.Vector3(u.x / E.r[0] ** 2, u.y / E.r[1] ** 2, u.z / E.r[2] ** 2).normalize();
      return { p: c.clone().addScaledVector(u, k).addScaledVector(n, h), n };
    };
    for (let i = 0, essais = 0; i < nb && essais < nb * 20; essais++) {
      const y = 2 * r() - 1;
      const a = r() * Math.PI * 2;
      const q = Math.sqrt(1 - y * y);
      const pied = new THREE.Vector3(c.x + Math.sin(a) * q * E.r[0], c.y + y * E.r[1], c.z + Math.cos(a) * q * E.r[2]);
      // longueurs mêlées : les courts remplissent les bords, là où un long descendrait sur la peau
      const L = 0.025 + 0.075 * r();
      const tw = (r() - 0.5) * 0.7 + 0.35 * Math.sin(a * 3 + y * 4);
      const p = [];
      let v = pied;
      let n = null;
      for (let j = 0; j < 4; j++) {
        const S = sur(v, 0.001 + 0.0025 * j * (0.4 + r()));
        p.push(S.p);
        if (j === 1) n = S.n;
        // sens du coiffé : la pente, vrillée
        const d = new THREE.Vector3(0, -1, 0);
        const az = Math.atan2(S.p.x - c.x, S.p.z - c.z);
        d.set(Math.sin(tw) * Math.cos(az), -Math.cos(tw), -Math.sin(tw) * Math.sin(az));
        if (S.n.y > 0.97) d.set(Math.sin(a), 0, Math.cos(a));
        d.addScaledVector(S.n, -S.n.dot(d)).normalize();
        v = S.p.clone().addScaledVector(d, L / 3);
      }
      if (!garde(p[0], p[3])) continue;
      i++;
      let g = milieux[0];
      for (const x of milieux) if (x.p.distanceToSquared(p[2]) < g.p.distanceToSquared(p[2])) g = x;
      out.push({ p: p.map(loc), n, guide: g.m, t: [0.1, 0.5], w: demi() });
    }
  };
  const azimut = (v) => Math.abs(Math.atan2(v.x - CAP.c[0], v.z - CAP.c[2]));
  couche(CAP, F.calotte, (a, b) => {
    if (bob && a.y > CAP.c[1] + 0.06) return false;
    // rien ne descend sur le front ni sur les oreilles : la frange et les mèches de côté y sont déjà
    const bas = azimut(b) < 1.0 ? 0.04 : azimut(b) < 1.3 ? 0 : azimut(b) < 1.8 ? -0.05 : -0.185;
    return b.y > CAP.c[1] + bas;
  });
  couche(NUQUE, F.nuque, (a, b) => a.z < NUQUE.c[2] + 0.1 && b.z < NUQUE.c[2] + 0.1 && b.y > NUQUE.c[1] - NUQUE.r[1] * 0.98);

  // ordre mélangé : n'en dessiner qu'une partie (de loin) éclaircit toute la coupe également
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return { liste: out, r };
}

export class Filaments {
  // ch : le personnage, sa géométrie construite ; sim : mèches simulées (mechesSim.js) ; liste : leurs index
  constructor(ch, sim, liste) {
    this.ch = ch;
    this.sim = sim;
    this.liste = liste;
    const { liste: fils, r } = semerFilaments(liste, { bob: ch.avatarBob });
    this.nb = fils.length;

    // couleur de chaque mèche et de la calotte, prise aux sommets du modèle
    const g0 = ch.mesh.geometry;
    const sw = g0.attributes.aSway.array;
    const col = g0.attributes.color;
    const teintes = new Map();
    for (let i = 0; i < sw.length; i++) {
      if (sw[i] < MECHE_CODE.base) continue;
      const m = Math.floor(sw[i] - MECHE_CODE.base + MECHE_CODE.eps);
      if (!teintes.has(m)) teintes.set(m, [col.getX(i), col.getY(i), col.getZ(i)]);
    }

    const A = ['aP0', 'aP1', 'aP2', 'aP3', 'aNor', 'aTeinte'].map((nom) => [nom, new Float32Array(this.nb * 4)]);
    const D = Object.fromEntries(A);
    fils.forEach((f, i) => {
      const o = i * 4;
      D.aP0.set([...f.p[0].toArray(), f.guide], o);
      D.aP1.set([...f.p[1].toArray(), f.t[0]], o);
      D.aP2.set([...f.p[2].toArray(), f.t[1]], o);
      D.aP3.set([...f.p[3].toArray(), f.w], o);
      D.aNor.set([...f.n.toArray(), r()], o);
      // chaque cheveu a son ton ; un sur douze, plus clair et plus chaud
      const c = teintes.get(f.guide);
      const k = 0.78 + 0.5 * r();
      const clair = r() < 0.085 ? 1 : 0;
      D.aTeinte.set([c[0] * (k + 0.5 * clair), c[1] * (k + 0.36 * clair), c[2] * (k + 0.2 * clair), r()], o);
    });
    const geo = new THREE.InstancedBufferGeometry();
    const ruban = [];
    const idx = [];
    for (let j = 0; j <= FILS.segments; j++) {
      ruban.push(-1, j / FILS.segments, 0, 1, j / FILS.segments, 0);
      if (j) idx.push(j * 2 - 2, j * 2 - 1, j * 2, j * 2, j * 2 - 1, j * 2 + 1);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(ruban, 3));
    geo.setIndex(idx);
    for (const [nom, a] of A) geo.setAttribute(nom, new THREE.InstancedBufferAttribute(a, 4));
    geo.instanceCount = this.nb;

    // courbes guides : une rangée par mèche, nœuds au repos puis nœuds du moment
    this.guides = new Float32Array(NOEUDS * 2 * MECHES_LISTE.length * 4);
    this.tex = new THREE.DataTexture(this.guides, NOEUDS * 2, MECHES_LISTE.length, THREE.RGBAFormat, THREE.FloatType);
    this.ecrire(sim.repos, 0);
    this.ecrire(sim.repos, NOEUDS);

    this.mat = toonMaterial({ id: ID.hair, outline: 0, rim: 1.25, pigment: 0, character: true, cheveux: true, side: THREE.DoubleSide });
    this.mat.name = 'filaments';
    this.mat.vertexShader = FILS_VERT;
    this.mat.defines.FILS = '';
    const u = this.mat.uniforms;
    const c0 = ch.mat.uniforms;
    u.uCheveux.value = 1;
    u.uCapC = c0.uCapC;
    u.uCapR = c0.uCapR;
    u.uGuides = { value: this.tex };
    u.uPixel = { value: 0.001 };
    u.uEpais = { value: 1 };
    u.uAgite = { value: 0 };

    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'filaments';
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = (renderer, scene, camera) => this.avantRendu(renderer, camera);
    // dans le repère de la tête ; pas dans l'ombre portée (les lames la font)
    ch.bones[B.HEAD].add(this.mesh);
  }

  // nœuds (repère de la tête) écrits dans la texture, à partir de la colonne col
  ecrire(p, col) {
    for (let l = 0; l < this.liste.length; l++) {
      for (let i = 0; i < NOEUDS; i++) {
        const a = (l * NOEUDS + i) * 3;
        const b = (this.liste[l] * NOEUDS * 2 + col + i) * 4;
        this.guides[b] = p[a];
        this.guides[b + 1] = p[a + 1];
        this.guides[b + 2] = p[a + 2];
        this.guides[b + 3] = 1;
      }
    }
    this.tex.needsUpdate = true;
  }

  // air : vitesse de l'air ressentie (m/s)
  update(air) {
    this.ecrire(this.sim.p, NOEUDS);
    this.mat.uniforms.uAgite.value = Math.min(0.003, 0.0002 + air * 0.00025);
  }

  // finesse selon la distance : de près tous les filaments, de loin moins et plus larges (même couverture)
  avantRendu(renderer, camera) {
    const rt = renderer.getRenderTarget();
    const h = rt ? rt.height : renderer.domElement.height;
    const u = this.mat.uniforms;
    u.uPixel.value = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, h));
    const e = this.mesh.matrixWorld.elements;
    const c = camera.matrixWorld.elements;
    const d = Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]);
    const n = Math.max(FILS.mini, Math.min(this.nb, Math.round((this.nb * FILS.pres) / Math.max(d, 0.1))));
    this.mesh.geometry.instanceCount = n;
    u.uEpais.value = Math.sqrt(this.nb / n);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
    this.tex.dispose();
  }
}
