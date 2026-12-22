// FALAISES (chantier du 28/11/2026, demande de l'utilisateur : « refonder les parois des montagnes en amas de
// roche très réalistes »). Décor seulement : le champ de hauteurs, groundAt, la navigation et la physique ne
// changent pas. Étape 1 (prototype) : une seule paroi, la paroi sud du Sommet givré.
//
//  - Matière : roche de shaders/roche.js (uniforme uFalaises), depuis le 17/12/2026 sur toutes les montagnes.
//  - Corniches en rubans : aux joints des bancs (falStrate(y + falWarp(x, z)) = k × FAL.banc, la même strate
//    que le shader), lignes de niveau du relief extraites au pas de 1 m (carrés marchants) sur les pentes de plus de
//    45° ; chaque ligne devient un ruban : dessus (herbe ou neige, couleur de la zone), arête émoussée, front,
//    dessous en surplomb qui rentre dans la paroi. Largeur par blocs de 2,5 à 6 m (diaclases), effilée aux
//    bouts. Saillie limitée sur les pentes encore praticables (moins de 55°) : 0,3 m au plus.
//  - Blocs ROC-011 (models/rochers/falaises, Evis) posés sur les corniches larges, au-dessus des pentes non
//    praticables seulement ; version simplifiée au-delà de LOD_DISTANCE.
//  - Plancher de la caméra : surélévation (m) au-dessus du relief, au mètre, là où une corniche dépasse ;
//    lue par Game (rig.groundFn) : la caméra ne rentre jamais dans une corniche.
// Dessiné avec le matériau du terrain (même roche, même identifiant : pas d'encre entre paroi et corniche).
import * as THREE from 'three';
import { ORIGIN, LAYER_SHADOW } from '../../core/globals.js';
import { FAL, FAL_U, falWarp, falStrate, falStrateInv } from '../../render/shaders/roche.js';
import { mulberry32 } from '../../core/random.js';
import { Z } from '../islands/gen/zones.js';
import { bancFalaiseGeo, LOD_DISTANCE } from '../../models/rochers/falaises/index.js';

// parois traitées (coordonnées absolues, m) ; r : rayon de la zone, fondu : bord de la matière
export const PAROIS = [{ id: 'sommet-sud', x: -300, z: -1700, r: 110, fondu: 30 }];

// réglages du chantier (mesures couche par couche)
// corniches et blocs coupés le 17/12/2026 : calés sur les bancs de l'ancien grès, ils font des bourrelets sur la roche
// éclatée (shaders/roche.js) ; la matière suffit. Les rallumer : __ile.game.falaises.reglages.corniches = true
export const REGLAGES = { matiere: true, corniches: false, blocs: false };

// blocs de falaise ROC-011 posés sur les corniches (prototype : au plus BLOCS_MAX par paroi)
const BLOCS_MAX = 10;
const BLOCS_ECART = 12;

const PENTE_MIN = 1.0; // 45°
const PENTE_LIBRE = 1.43; // 55° : au-delà, le joueur glisse (tuning.slideAngle) ; la corniche peut saillir
const SAILLIE_PRATICABLE = 0.3;
const ROCHE_PENTE = [0.8, 0.74, 0.78]; // gris de roche des fortes pentes des tuiles (surface.js, tileGround)
const DIST_CHARGE = 900; // la paroi se construit quand la caméra en est à moins de 900 m
const DIST_VUE = 1600;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Falaises {
  // settings (facultatif) : réglages du pipeline ; la bascule settings.falaises s'applique alors sur-le-champ
  // (le banc de rendu capture sans faire tourner la boucle du jeu : sans cela, une paire A/B montrait l'état
  // précédent)
  constructor(scene, islands, settings = null) {
    this.scene = scene;
    this.islands = islands;
    this.group = new THREE.Group();
    this.group.name = 'falaises';
    scene.add(this.group);
    this.parois = PAROIS.map((p) => ({ ...p, etat: 'attente', essai: 0 }));
    this.sur = new Map();
    this.stats = { triangles: 0, rubans: 0, msEchantillons: 0, msMaillage: 0 };
    // réglages par couche, joignables depuis le jeu (__ile.game.falaises.reglages) pour les mesures
    this.reglages = REGLAGES;
    this.reglage = settings ? settings.falaises : null;
    if (settings) {
      let v = settings.falaises;
      Object.defineProperty(settings, 'falaises', {
        enumerable: true,
        configurable: true,
        get: () => v,
        set: (x) => {
          v = x;
          this.appliquer(x);
        },
      });
    }
  }

  // état visible selon le réglage (null : actif, 0 : coupé) et les réglages par couche
  appliquer(reglage) {
    this.reglage = reglage;
    const on = reglage !== 0;
    FAL_U.uFalaises.value.x = on && REGLAGES.matiere ? 1 : 0;
    this.group.visible = on && REGLAGES.corniches && this.parois.some((P) => P.mesh);
  }

  // surélévation (m) du plancher de la caméra au point absolu (x, z)
  surelevation(x, z) {
    if (!this.sur.size || !this.group.visible) return 0;
    return this.sur.get(cle(Math.floor(x), Math.floor(z))) || 0;
  }

  update(camera, reglage) {
    const on = reglage !== 0;
    this.group.position.set(-ORIGIN.x, -ORIGIN.y, -ORIGIN.z);
    const cx = camera.position.x + ORIGIN.x;
    const cz = camera.position.z + ORIGIN.z;
    for (const P of this.parois) {
      const d = Math.hypot(cx - P.x, cz - P.z);
      if (on && REGLAGES.corniches && P.etat === 'attente' && d < DIST_CHARGE && performance.now() > (P.reprise || 0)) this.commencer(P);
      if (P.etat === 'echantillons') this.echantillonner(P, 3);
      if (P.mesh) P.mesh.visible = d < DIST_VUE;
      if (P.blocs) {
        // version fine en deçà de LOD_DISTANCE (+ le rayon de la paroi), simplifiée au-delà
        const proche = Math.max(0, d - P.r) < LOD_DISTANCE;
        for (const m of P.blocs.fin) m.visible = REGLAGES.blocs && proche && d < DIST_VUE;
        for (const m of P.blocs.lod) m.visible = REGLAGES.blocs && !proche && d < DIST_VUE;
      }
    }
    this.appliquer(reglage);
  }

  // --- 1. relief au mètre de la zone (par tranches de temps) ---------------------------------------------
  commencer(P) {
    const R = Math.ceil(P.r + 6);
    P.N = 2 * R + 1;
    P.x0 = P.x - R;
    P.z0 = P.z - R;
    P.H = new Float32Array(P.N * P.N);
    P.ligne = 0;
    P.t = 0;
    P.etat = 'echantillons';
  }

  echantillonner(P, budgetMs) {
    const t0 = performance.now();
    const { N, H } = P;
    while (P.ligne < N && performance.now() - t0 < budgetMs) {
      const z = P.z0 + P.ligne;
      for (let i = 0; i < N; i++) {
        const h = this.islands.heightAt(P.x0 + i, z);
        // relief pas encore chargé (section absente) : on reprendra plus tard
        if (h === null || h < -1) {
          P.etat = 'attente';
          P.reprise = performance.now() + 2000;
          P.essai++;
          return;
        }
        H[P.ligne * N + i] = h;
      }
      P.ligne++;
    }
    P.t += performance.now() - t0;
    if (P.ligne < N) return;
    this.stats.msEchantillons = Math.round(P.t);
    const t1 = performance.now();
    this.construire(P);
    this.stats.msMaillage = Math.round(performance.now() - t1);
    P.etat = 'fait';
    P.H = null;
  }

  // --- 2. lignes de niveau aux joints des bancs, puis rubans ----------------------------------------------
  construire(P) {
    const { N, H, x0, z0 } = P;
    const S = new Float32Array(N * N); // strate au sol (remappée : bancs d'épaisseur variable, roche.js)
    const GX = new Float32Array(N * N);
    const GZ = new Float32Array(N * N);
    let smin = Infinity;
    let smax = -Infinity;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        S[k] = falStrate(H[k] + falWarp(x0 + i, z0 + j));
        const il = Math.max(0, i - 1);
        const ir = Math.min(N - 1, i + 1);
        const jl = Math.max(0, j - 1);
        const jr = Math.min(N - 1, j + 1);
        GX[k] = (H[j * N + ir] - H[j * N + il]) / (ir - il);
        GZ[k] = (H[jr * N + i] - H[jl * N + i]) / (jr - jl);
        if (Math.hypot(x0 + i - P.x, z0 + j - P.z) <= P.r && Math.hypot(GX[k], GZ[k]) > PENTE_MIN) {
          smin = Math.min(smin, S[k]);
          smax = Math.max(smax, S[k]);
        }
      }
    }
    const geo = new Bati();
    const rng = mulberry32(0xfa1a15e ^ Math.round(P.x * 7 + P.z * 13));
    const k0 = Math.ceil(smin / FAL.banc);
    const k1 = Math.floor(smax / FAL.banc);
    const champ = { N, H, S, GX, GZ, x0, z0 };
    P.spots = [];
    let prev = false;
    for (let k = k0; k <= k1; k++) {
      // une corniche tous les deux ou trois bancs (jamais deux joints de suite)
      const garde = !prev && hash1(k) < 0.5;
      prev = garde;
      if (!garde) continue;
      const L = k * FAL.banc;
      for (const ligne of lignesNiveau(champ, L, P)) {
        if (ligne.length < 7) continue;
        this.ruban(geo, champ, ligne, falStrateInv(L), rng, P.spots);
      }
    }
    if (!geo.n) return;
    const g = geo.geometrie();
    const mesh = new THREE.Mesh(g, this.islands.mats.tile);
    mesh.name = `falaises-${P.id}`;
    mesh.layers.enable(LAYER_SHADOW);
    this.group.add(mesh);
    P.mesh = mesh;
    this.stats.triangles += g.index.count / 3;
    this.poserBlocs(P, champ, rng);
  }

  // blocs ROC-011 sur les corniches larges, au-dessus des pentes non praticables : dos (z = −1) dans la
  // paroi, +Z vers le vide ; trois variantes, une InstancedMesh par variante et par niveau de détail
  poserBlocs(P, champ, rng) {
    const choisis = [];
    const spots = P.spots.sort(() => rng() - 0.5);
    for (const sp of spots) {
      if (choisis.length >= BLOCS_MAX) break;
      if (choisis.some((c) => Math.hypot(c.x - sp.x, c.z - sp.z) < BLOCS_ECART)) continue;
      choisis.push(sp);
    }
    if (!choisis.length) return;
    const fin = [];
    const lod = [];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let v = 0; v < 3; v++) {
      const liste = choisis.filter((c, i) => i % 3 === v);
      if (!liste.length) continue;
      for (const [geo, out] of [[bancFalaiseGeo(v), fin], [bancFalaiseGeo(v, { lod: true }), lod]]) {
        const im = new THREE.InstancedMesh(geo, this.islands.mats.tile, liste.length);
        im.matrixAutoUpdate = false; // fixe : positions dans instanceMatrix
        liste.forEach((c, i) => {
          q.setFromAxisAngle(up, Math.atan2(c.dx, c.dz));
          // enfoncé de 0,8 m (à l'échelle) dans la paroi : le bloc ressort d'environ 1,2 × e
          m4.compose(new THREE.Vector3(c.x - c.dx * 0.8 * c.e, c.y - 0.05, c.z - c.dz * 0.8 * c.e), q, new THREE.Vector3(c.e, c.e, c.e));
          im.setMatrixAt(i, m4);
        });
        im.computeBoundingSphere();
        im.name = `falaises-blocs-${P.id}`;
        im.layers.enable(LAYER_SHADOW);
        this.group.add(im);
        out.push(im);
        this.stats.triangles += (geo.attributes.position.count / 3) * liste.length * (out === fin ? 1 : 0);
      }
    }
    // plancher de la caméra : dessus des blocs au-dessus du relief
    for (const c of choisis) {
      const haut = c.y + 3.6 * c.e;
      for (let o = -0.5; o <= 1.4 * c.e; o += 0.5) {
        for (let l = -2.7 * c.e; l <= 2.7 * c.e; l += 0.5) {
          const px = c.x + c.dx * o + c.dz * l;
          const pz = c.z + c.dz * o - c.dx * l;
          const s = haut - hauteur(champ, px, pz);
          const kk = cle(Math.floor(px), Math.floor(pz));
          if (s > (this.sur.get(kk) || 0)) this.sur.set(kk, s);
        }
      }
    }
    P.blocs = { fin, lod, n: choisis.length };
    this.stats.blocs = choisis.length;
  }

  // un ruban le long d'une ligne de niveau (points {x, z} absolus, espacés d'environ 0,8 m) ; sL : strate
  // non remappée du joint (y = sL − gauchissement)
  ruban(geo, champ, pts, sL, rng, spots) {
    const n = pts.length;
    // abscisse, direction de la pente (vers le bas) lissée, pente
    const arc = new Float32Array(n);
    const dx = new Float32Array(n);
    const dz = new Float32Array(n);
    const pente = new Float32Array(n);
    for (let q = 0; q < n; q++) {
      if (q) arc[q] = arc[q - 1] + Math.hypot(pts[q].x - pts[q - 1].x, pts[q].z - pts[q - 1].z);
      const g = grad(champ, pts[q].x, pts[q].z);
      const m = Math.hypot(g[0], g[1]) || 1;
      dx[q] = -g[0] / m;
      dz[q] = -g[1] / m;
      pente[q] = m;
    }
    for (let pass = 0; pass < 3; pass++) {
      for (let q = 1; q < n - 1; q++) {
        const ax = dx[q - 1] + 2 * dx[q] + dx[q + 1];
        const az = dz[q - 1] + 2 * dz[q] + dz[q + 1];
        const m = Math.hypot(ax, az) || 1;
        dx[q] = ax / m;
        dz[q] = az / m;
      }
    }
    // blocs : longueur, largeur, épaisseur, bombé
    const blocs = [];
    for (let a = -rng() * 3; a < arc[n - 1] + 6; ) {
      const l = 2.5 + rng() * 3.5;
      blocs.push({ a0: a, a1: a + l, w: 0.6 + rng() * 1.6, t: 0.8 + rng() * 0.9, h: rng() });
      a += l;
    }
    const total = arc[n - 1];
    let b = 0;
    const lignes = [];
    for (let q = 0; q < n; q++) {
      while (b < blocs.length - 1 && arc[q] > blocs[b].a1) b++;
      const B = blocs[b];
      // marche nette entre deux blocs (sur 0,3 m)
      const nb = blocs[Math.min(blocs.length - 1, b + 1)];
      const pb = blocs[Math.max(0, b - 1)];
      let w = B.w;
      let t = B.t;
      const avant = arc[q] - B.a0;
      const apres = B.a1 - arc[q];
      if (apres < 0.3) {
        const u = smooth(0.3, 0, apres) * 0.5;
        w += (nb.w - B.w) * u;
        t += (nb.t - B.t) * u;
      } else if (avant < 0.3) {
        const u = smooth(0.3, 0, avant) * 0.5;
        w += (pb.w - B.w) * u;
        t += (pb.t - B.t) * u;
      }
      // saillie : pleine au-delà de 55°, 0,3 m au plus au-dessus d'une pente encore praticable
      const libre = smooth(PENTE_MIN + 0.1, PENTE_LIBRE + 0.15, pente[q]);
      w = Math.min(w, SAILLIE_PRATICABLE / Math.max(pente[q], 0.5) + w * libre);
      // effilé aux bouts
      const bout = smooth(0, 2.5, Math.min(arc[q], total - arc[q]));
      w = Math.max(w * bout, 0.05);
      t *= 0.4 + 0.6 * bout;
      const x = pts[q].x;
      const z = pts[q].z;
      const y = sL - falWarp(x, z);
      lignes.push({ x, z, y, dx: dx[q], dz: dz[q], w, t, h: B.h });
      // emplacement de bloc : milieu d'un bloc de corniche large, au-dessus d'une pente non praticable
      if (spots && Math.abs(arc[q] - (B.a0 + B.a1) / 2) < 0.4 && w > 1.1 && pente[q] > PENTE_LIBRE + 0.1 && bout > 0.99) {
        spots.push({ x, y, z, dx: dx[q], dz: dz[q], e: 1.5 + rng() * 0.7 });
      }
      // plancher de la caméra : dessus de la corniche au-dessus du relief
      for (let o = 0; o <= w + 0.3; o += 0.5) {
        const px = x + dx[q] * o;
        const pz = z + dz[q] * o;
        const s = y + 0.25 - hauteur(champ, px, pz);
        if (s > 0) {
          const kk = cle(Math.floor(px), Math.floor(pz));
          if (s > (this.sur.get(kk) || 0)) this.sur.set(kk, s);
        }
      }
    }
    // couleurs : dessus = couleur de la zone (herbe, neige) ; roche = celle des fortes pentes des tuiles
    const C = [0, 0, 0];
    for (const v of lignes) {
      const z = this.couleurZone(v.x, v.z, C);
      v.haut = [C[0], C[1], C[2]];
      v.roc = z === Z.NEIGE ? v.haut : [0, 1, 2].map((c) => C[c] * 0.4 + ROCHE_PENTE[c] * 0.6);
    }
    geo.ruban(lignes);
    this.stats.rubans++;
  }

  // couleur peinte de la zone (plan de l'île) au point absolu ; renvoie l'identifiant de la zone
  couleurZone(x, z, out) {
    const e = this.islands.entryAt(x, z);
    out[0] = 0.62;
    out[1] = 0.7;
    out[2] = 0.5;
    if (!e?.plan?.C) return -1;
    const { C, n, s, ext } = e.plan;
    const fi = Math.max(0, Math.min(n - 1.0001, (x - e.desc.x + ext) / s));
    const fj = Math.max(0, Math.min(n - 1.0001, (z - e.desc.z + ext) / s));
    const i0 = Math.floor(fi);
    const j0 = Math.floor(fj);
    const u = fi - i0;
    const v = fj - j0;
    const k = (j0 * n + i0) * 3;
    for (let c = 0; c < 3; c++) out[c] = (C[k + c] * (1 - u) + C[k + 3 + c] * u) * (1 - v) + (C[k + n * 3 + c] * (1 - u) + C[k + n * 3 + 3 + c] * u) * v;
    const ZZ = e.plan.Z;
    return ZZ ? ZZ[Math.round(fj) * n + Math.round(fi)] : -1;
  }

  // relief changé (Atelier du monde) dans la boîte absolue [x0, z0, x1, z1] : parois touchées refaites
  refaire([x0, z0, x1, z1]) {
    for (const P of this.parois) {
      const R = P.r + 6;
      if (P.etat === 'attente' || P.x + R < x0 || P.x - R > x1 || P.z + R < z0 || P.z - R > z1) continue;
      for (const m of [P.mesh, ...(P.blocs?.fin || []), ...(P.blocs?.lod || [])]) {
        if (!m) continue;
        m.geometry.dispose();
        m.removeFromParent();
      }
      P.mesh = P.blocs = P.H = null;
      P.etat = 'attente';
      P.reprise = 0;
      for (let z = Math.floor(P.z - R); z <= P.z + R; z++) for (let x = Math.floor(P.x - R); x <= P.x + R; x++) this.sur.delete(cle(x, z));
    }
  }

  dispose() {
    for (const P of this.parois) {
      P.mesh?.geometry.dispose();
      for (const m of [...(P.blocs?.fin || []), ...(P.blocs?.lod || [])]) m.geometry.dispose();
    }
    this.scene.remove(this.group);
  }
}

// --- outils --------------------------------------------------------------------------------------------
const cle = (i, j) => (j + 50000) * 100000 + (i + 50000);
function hash1(k) {
  const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function bil(A, N, fi, fj) {
  const i = Math.max(0, Math.min(N - 1.0001, fi));
  const j = Math.max(0, Math.min(N - 1.0001, fj));
  const i0 = Math.floor(i);
  const j0 = Math.floor(j);
  const u = i - i0;
  const v = j - j0;
  const k = j0 * N + i0;
  return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v;
}
const hauteur = (c, x, z) => bil(c.H, c.N, x - c.x0, z - c.z0);
const grad = (c, x, z) => [bil(c.GX, c.N, x - c.x0, z - c.z0), bil(c.GZ, c.N, x - c.x0, z - c.z0)];

// Lignes de niveau S = L (carrés marchants) dans le disque de la paroi, sur les cases de plus de 45° ;
// renvoie des polylignes de points {x, z} absolus, rééchantillonnées à 0,8 m et lissées
function lignesNiveau(c, L, P) {
  const { N, S, GX, GZ, x0, z0 } = c;
  const segs = [];
  const parArete = new Map();
  // point d'une arête : (i, j)-(i+1, j) : clé 2k ; (i, j)-(i, j+1) : clé 2k + 1
  const pt = (e) => {
    const k = e >> 1;
    const i = k % N;
    const j = (k - i) / N;
    const a = S[k] - L;
    const b = (e & 1 ? S[k + N] : S[k + 1]) - L;
    const t = a / (a - b);
    return e & 1 ? { x: x0 + i, z: z0 + j + t } : { x: x0 + i + t, z: z0 + j };
  };
  const ajoute = (e1, e2) => {
    const id = segs.length;
    segs.push([e1, e2]);
    for (const e of [e1, e2]) {
      let l = parArete.get(e);
      if (!l) parArete.set(e, (l = []));
      l.push(id);
    }
  };
  for (let j = 0; j < N - 1; j++) {
    for (let i = 0; i < N - 1; i++) {
      const k = j * N + i;
      if (Math.hypot(x0 + i + 0.5 - P.x, z0 + j + 0.5 - P.z) > P.r) continue;
      const g = Math.hypot((GX[k] + GX[k + N + 1]) / 2, (GZ[k] + GZ[k + N + 1]) / 2);
      if (g < PENTE_MIN) continue;
      const a = S[k] > L ? 1 : 0;
      const b = S[k + 1] > L ? 1 : 0;
      const cc = S[k + N + 1] > L ? 1 : 0;
      const d = S[k + N] > L ? 1 : 0;
      const cas = a | (b << 1) | (cc << 2) | (d << 3);
      if (cas === 0 || cas === 15) continue;
      const bas = 2 * k;
      const droite = 2 * (k + 1) + 1;
      const haut = 2 * (k + N);
      const gauche = 2 * k + 1;
      switch (cas) {
        case 1: case 14: ajoute(gauche, bas); break;
        case 2: case 13: ajoute(bas, droite); break;
        case 3: case 12: ajoute(gauche, droite); break;
        case 4: case 11: ajoute(droite, haut); break;
        case 6: case 9: ajoute(bas, haut); break;
        case 7: case 8: ajoute(gauche, haut); break;
        case 5: case 10: {
          const centre = (S[k] + S[k + 1] + S[k + N] + S[k + N + 1]) / 4 > L;
          if ((cas === 5) === centre) {
            ajoute(gauche, haut);
            ajoute(bas, droite);
          } else {
            ajoute(gauche, bas);
            ajoute(droite, haut);
          }
          break;
        }
        default: break;
      }
    }
  }
  // chaînage des segments par leurs arêtes communes
  const vu = new Uint8Array(segs.length);
  const lignes = [];
  const suivre = (e, depuis) => {
    const out = [];
    let cur = e;
    let prev = depuis;
    for (;;) {
      const l = parArete.get(cur);
      const nx = l && l.find((s) => !vu[s] && s !== prev);
      if (nx === undefined) break;
      vu[nx] = 1;
      const [a, b] = segs[nx];
      cur = a === cur ? b : a;
      prev = nx;
      out.push(cur);
    }
    return out;
  };
  for (let s = 0; s < segs.length; s++) {
    if (vu[s]) continue;
    vu[s] = 1;
    const [a, b] = segs[s];
    const av = suivre(b, s);
    const ar = suivre(a, s);
    const aretes = [...ar.reverse(), a, b, ...av];
    lignes.push(reechantillonner(aretes.map(pt), 0.8));
  }
  return lignes;
}

function reechantillonner(p, pas) {
  if (p.length < 2) return p;
  const out = [p[0]];
  let reste = pas;
  for (let q = 1; q < p.length; q++) {
    let ax = p[q - 1].x;
    let az = p[q - 1].z;
    const bx = p[q].x;
    const bz = p[q].z;
    let l = Math.hypot(bx - ax, bz - az);
    while (l >= reste) {
      const t = reste / l;
      ax += (bx - ax) * t;
      az += (bz - az) * t;
      out.push({ x: ax, z: az });
      l -= reste;
      reste = pas;
    }
    reste -= l;
  }
  out.push(p[p.length - 1]);
  // lissage léger (bouts fixes)
  for (let pass = 0; pass < 2; pass++) {
    for (let q = 1; q < out.length - 1; q++) {
      out[q] = { x: (out[q - 1].x + 2 * out[q].x + out[q + 1].x) / 4, z: (out[q - 1].z + 2 * out[q].z + out[q + 1].z) / 4 };
    }
  }
  return out;
}

// Assemblage des rubans : profil (sortie hors de la paroi, hauteur) par point de la ligne ; 5 bandes (dessus
// bombé, arête, front, arête, dessous), sommets doublés entre bandes (arêtes nettes, bandes lisses)
//   sortie : fraction de la largeur w (négative : m dans la paroi, caché) ;
//   hauteur : m pour le dessus et l'arête haute ; au-dessous de −0,2 : fraction de l'épaisseur t
const BANDES = [
  [[-0.9, 0.06, 0], [0.55, 0.1, 0], [0.88, 0.04, 0]],
  [[0.88, 0.04, 1], [1.0, -0.14, 1]],
  [[1.0, -0.14, 1], [0.97, -0.55, 1]],
  [[0.97, -0.55, 1], [0.8, -1.0, 1]],
  [[0.8, -1.0, 1], [-0.7, -1.18, 1]],
];
class Bati {
  constructor() {
    this.pos = [];
    this.col = [];
    this.idx = [];
    this.n = 0;
  }

  ruban(L) {
    const n = L.length;
    for (const bande of BANDES) {
      const base = this.n;
      const m = bande.length;
      for (const v of L) {
        for (const [o, hy, mat] of bande) {
          const out = o < 0 ? o : o * v.w;
          const dy = hy <= -0.2 ? hy * v.t : hy + (hy >= 0.1 ? v.h * 0.08 : 0);
          this.pos.push(v.x + v.dx * out, v.y + dy, v.z + v.dz * out);
          const c = mat ? v.roc : v.haut;
          this.col.push(c[0], c[1], c[2]);
          this.n++;
        }
      }
      for (let q = 0; q < n - 1; q++) {
        for (let r = 0; r < m - 1; r++) {
          const a = base + q * m + r;
          const b = a + 1;
          const c = a + m;
          const d = c + 1;
          this.idx.push(a, c, b, b, c, d);
        }
      }
    }
  }

  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeVertexNormals();
    // sens des faces : le dessus doit regarder le ciel (sinon on retourne tous les triangles)
    if (g.attributes.normal.getY(1) < 0) {
      const I = g.index.array;
      for (let i = 0; i < I.length; i += 3) {
        const t = I[i + 1];
        I[i + 1] = I[i + 2];
        I[i + 2] = t;
      }
      g.computeVertexNormals();
    }
    g.computeBoundingSphere();
    return g;
  }
}
