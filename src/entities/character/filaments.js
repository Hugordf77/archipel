// Filaments des cheveux du joueur (06/12/2026 ; demande : « un effet poil brosse où tu vois des petits filaments de
// cheveux, style 2026 Unreal Engine »). Des milliers de cheveux fins posés sur la coupe PER-026 : sur chaque mèche,
// des touffes qui s'effilent chacune vers sa pointe ; sur la calotte et la nuque, des cheveux couchés dans le sens du
// coiffé. Chacun suit sa mèche guide simulée (cheveuxVivants.js), calculé sur la carte graphique (shaders/fils.js).
// Les lames de la coupe restent dessous, amincies et assombries : le volume, et l'ombre portée.
// Depuis le 21/12/2026, aussi sur les 88 mèches du modèle renforcé (chevelureModele.js, semisModele.js), avec un duvet de
// cheveux fous aux bords flous, et chaque cheveu suit sa mèche avec son propre retard.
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
  segments: 6,
  largeur: [0.00042, 0.0009], // demi-largeur (m)
  bout: 0.3, // largeur de la pointe d'une mèche, en part de sa demi-largeur : la brosse, pas la lame
  pres: 1.3, // m : au-delà, moins de filaments, plus larges (au prorata de la distance puissance 1,4)
  mini: 500,
  retard: 0.13, // s : les cheveux les plus lents suivent leur mèche d'autant
  duvetLoin: 16, // m : plus de duvet au-delà
};

// ordre mélangé : n'en dessiner qu'une partie (de loin) éclaircit toute la coupe également
export function melanger(liste, r) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return liste;
}

// suite pseudo-aléatoire fixe : la même coiffure à chaque construction
export function alea(graine) {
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

  melanger(out, r);
  return { liste: out, r };
}

// Filaments de la coupe dessinée PER-026 : ce que la classe ci-dessous attend. geo : maillage du personnage ; sim : mèches
// simulées ; liste : leurs index
export function filsCoupe(ch, sim, liste) {
  const { liste: cheveux, r } = semerFilaments(liste, { bob: ch.avatarBob });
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
  return { cheveux, duvet: [], r, teinte: (g) => teintes.get(g), rangs: liste, nb: MECHES_LISTE.length, repos: sim.repos };
}

export class Filaments {
  // ch : le personnage, sa géométrie construite ; source : { cheveux, duvet (semerFilaments, semerModele), r (tirage),
  // teinte(mèche) : [r, v, b], rangs : rangée de texture de chaque mèche simulée, nb : rangées, repos : leurs nœuds au
  // calme (repère de la tête) }
  constructor(ch, source) {
    this.ch = ch;
    this.rangs = source.rangs;
    this.nb = source.cheveux.length;

    // courbes guides : une rangée par mèche, nœuds au repos, nœuds du moment, puis les mêmes en retard
    this.guides = new Float32Array(NOEUDS * 3 * source.nb * 4);
    this.tex = new THREE.DataTexture(this.guides, NOEUDS * 3, source.nb, THREE.RGBAFormat, THREE.FloatType);
    this.retard = Float32Array.from(source.repos);
    for (const col of [0, NOEUDS, NOEUDS * 2]) this.ecrire(source.repos, col);

    this.mat = this.matiere(false);
    this.mesh = this.maillage(source.cheveux, source, this.mat, 'filaments');
    this.mesh.renderOrder = 1; // après les mèches sculptées : les cheveux qu'elles cachent ne coûtent rien
    this.mesh.onBeforeRender = (renderer, scene, camera) => this.avantRendu(renderer, camera);
    // duvet : rubans plus larges, fondus d'un bord à l'autre (shaders/fils.js, DUVET), posés après tout le reste
    this.duvet = null;
    if (source.duvet.length) {
      this.duvet = this.maillage(source.duvet, source, this.matiere(true), 'duvet des cheveux');
      this.duvet.renderOrder = 3;
      this.mesh.add(this.duvet);
    }
    // dans le repère de la tête ; pas dans l'ombre portée (les lames la font)
    ch.bones[B.HEAD].add(this.mesh);
  }

  matiere(duvet) {
    const m = toonMaterial({ id: ID.hair, outline: 0, rim: 1.25, pigment: 0, character: true, cheveux: true, side: THREE.DoubleSide });
    m.name = duvet ? 'duvet' : 'filaments';
    m.vertexShader = FILS_VERT;
    m.defines.FILS = '';
    const u = m.uniforms;
    if (duvet) {
      // couleur mêlée au fond ; l'alpha du tampon (part ambiante) et les normales du fond restent (materials.js)
      Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      m.defines.DUVET = '';
      Object.assign(u, this.communs);
    } else {
      const c0 = this.ch.mat.uniforms;
      this.communs = {
        uCheveux: { value: 1 },
        uCapC: c0.uCapC,
        uCapR: c0.uCapR,
        uGuides: { value: this.tex },
        uPixel: { value: 0.001 },
        uAgite: { value: 0 },
      };
      Object.assign(u, this.communs);
    }
    u.uEpais = { value: 1 };
    return m;
  }

  maillage(fils, { teinte, r }, mat, nom) {
    const A = ['aP0', 'aP1', 'aP2', 'aP3', 'aNor', 'aTeinte'].map((k) => [k, new Float32Array(fils.length * 4)]);
    const D = Object.fromEntries(A);
    fils.forEach((f, i) => {
      const o = i * 4;
      D.aP0.set([...f.p[0].toArray(), f.guide], o);
      D.aP1.set([...f.p[1].toArray(), f.t[0]], o);
      D.aP2.set([...f.p[2].toArray(), f.t[1]], o);
      D.aP3.set([...f.p[3].toArray(), f.w], o);
      D.aNor.set([...f.n.toArray(), r()], o);
      // chaque cheveu a son ton ; un sur douze, plus clair et plus chaud
      const c = teinte(f.guide);
      const k = 0.72 + 0.46 * r();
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
    for (const [k, a] of A) geo.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4));
    geo.instanceCount = fils.length;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = nom;
    mesh.frustumCulled = false;
    return mesh;
  }

  // nœuds (repère de la tête) écrits dans la texture, à partir de la colonne col
  ecrire(p, col) {
    for (let l = 0; l < this.rangs.length; l++) {
      for (let i = 0; i < NOEUDS; i++) {
        const a = (l * NOEUDS + i) * 3;
        const b = (this.rangs[l] * NOEUDS * 3 + col + i) * 4;
        this.guides[b] = p[a];
        this.guides[b + 1] = p[a + 1];
        this.guides[b + 2] = p[a + 2];
        this.guides[b + 3] = 1;
      }
    }
    this.tex.needsUpdate = true;
  }

  // p : nœuds simulés des mèches ; air : vitesse de l'air ressentie (m/s) ; dt (s)
  update(p, air, dt) {
    this.ecrire(p, NOEUDS);
    const k = 1 - Math.exp(-dt / FILS.retard);
    for (let i = 0; i < p.length; i++) this.retard[i] += (p[i] - this.retard[i]) * k;
    this.ecrire(this.retard, NOEUDS * 2);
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
    const n = Math.max(Math.min(this.nb, FILS.mini), Math.min(this.nb, Math.round(this.nb * (FILS.pres / Math.max(d, 0.1)) ** 1.4)));
    this.mesh.geometry.instanceCount = n;
    u.uEpais.value = Math.sqrt(this.nb / n);
    if (this.duvet) this.duvet.geometry.instanceCount = d > FILS.duvetLoin ? 0 : this.duvet.geometry.attributes.aP0.count;
  }

  dispose() {
    this.mesh.removeFromParent();
    for (const m of [this.mesh, this.duvet]) {
      m?.geometry.dispose();
      m?.material.dispose();
    }
    this.tex.dispose();
  }
}
