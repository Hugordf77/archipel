// Ce qu'on voit de ce que le buffle envoie au loin (entities/buffle/tirs.js) : les lames de feu et leur sillage, la faille qui
// crache, le bloc de terre qu'il arrache et frappe. La hache en vol garde le ruban et les flammes du fer (effetsBuffle.js).
// Rien n'est créé d'une image à l'autre.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { majCalque } from '../render/particulesCoup.js';
import { FEU, RUBAN_FEU, TEX_FEU, VIE_RUBAN } from '../render/feuCoup.js';
import { TraineeLame } from '../entities/character/traineeLame.js';
import { toonMaterial } from '../render/shaders/materials.js';
import { TIRS } from '../entities/buffle/tirs.js';

const alea = (a, b) => a + Math.random() * (b - a);
const ORANGE = [1, 0.46, 0.12];
const PTS = 30;
const LAMES = 4;

export class EffetsTirs {
  constructor(hache) {
    this.hache = hache;
    this.uT = hache.uT;
    // une lame de feu : le croissant couché dans son plan, et la crête de flammes qui s'en élève
    this.lames = Array.from({ length: LAMES }, () => ({ t: null, n: 0, l: 0, nappes: [0, 1].map(() => new TraineeLame({ fragment: RUBAN_FEU, vie: VIE_RUBAN, n: PTS, uniforms: { ...TEX_FEU, uT: this.uT } })) }));
    this.maillages = this.lames.flatMap((l) => l.nappes.map((r) => r.mesh));
    this.bloc = null;
    this.blocT = 0;
    this.lueurT = 0;
    this._p = [0, 0, 0];
  }

  // le bloc : une motte de terre et de pierre, facettes et creux ; il naît une fois
  creerBloc(root) {
    let g = new THREE.IcosahedronGeometry(0.62, 9);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
    const p = g.attributes.position;
    const teinte = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    const plans = Array.from({ length: 15 }, (_, i) => new THREE.Vector3(Math.sin(i * 2.4) * Math.cos(i * 1.3), Math.sin(i * 1.3), Math.cos(i * 2.4) * Math.cos(i * 1.3)).normalize());
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // taillé par des plans, puis grené
      for (let k = 0; k < plans.length; k++) {
        const d = v.dot(plans[k]) - (0.44 + 0.1 * Math.abs(Math.sin(k * 5.1)));
        if (d > 0) v.addScaledVector(plans[k], -d * 0.92);
      }
      // terre brune, pierre grise dans les creux, racines et herbe au sommet
      const q = 0.5 + 0.5 * Math.sin(v.x * 7 + 1) * Math.sin(v.z * 9 + v.y * 5);
      const vert = Math.max(0, Math.min(1, (v.y - 0.3) * 9));
      const l = 0.75 + 0.25 * Math.sin(v.x * 31) * Math.sin(v.y * 37) * Math.sin(v.z * 29);
      teinte[i * 3] = (0.3 + 0.1 * q - 0.12 * vert) * l;
      teinte[i * 3 + 1] = (0.21 + 0.13 * q + 0.08 * vert) * l;
      teinte[i * 3 + 2] = (0.14 + 0.15 * q - 0.05 * vert) * l;
      const n = Math.sin(v.x * 23 + v.y * 9) * Math.sin(v.y * 27 - v.z * 11) * Math.sin(v.z * 21 + v.x * 7);
      v.multiplyScalar(1 + 0.035 * n);
      v.y *= 0.86;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute('color', new THREE.BufferAttribute(teinte, 3));
    g.computeVertexNormals();
    this.bloc = new THREE.Mesh(g, toonMaterial({ vertexColors: true, rough: 0.95, outline: 0.3 }));
    this.bloc.name = 'bloc du buffle';
    this.bloc.visible = false;
    this.bloc.castShadow = false;
    root.add(this.bloc);
  }

  // un croissant de feu en (x, y, z), qui file vers (dx, dz), couché de `incl` ; k : 0 à 1, il s'allume puis s'éteint
  croissant(L, o, k) {
    const F = TIRS[o.forme];
    const debout = o.forme === 'fend';
    const large = debout ? 1.35 : F.demi;
    const roule = debout ? Math.PI / 2 : o.incl;
    const c = Math.cos(roule);
    const s = Math.sin(roule);
    // côté du croissant et normale de son plan
    const lx = o.dz * c, ly = s, lz = -o.dx * c;
    const nx = -o.dz * s, ny = c, nz = o.dx * s;
    const [plat, crete] = L.nappes;
    plat.n = crete.n = PTS;
    plat.debut = crete.debut = 0;
    for (let i = 0; i < PTS; i++) {
      const a = -1 + (2 * i) / (PTS - 1);
      const corps = (1 - a * a) ** 0.55;
      const av = 0.35 - a * a * large * 0.62; // les pointes traînent
      const w = a * large * (0.55 + 0.45 * k);
      const px = o.x + lx * w + o.dx * av;
      const py = o.y + ly * w;
      const pz = o.z + lz * w + o.dz * av;
      const fond = (0.35 + 1.55 * k) * corps + 0.05;
      const age = (0.1 + 0.55 * a * a + 0.5 * (1 - k)) * VIE_RUBAN;
      const e = plat.pts[i];
      e.p[0] = px; e.p[1] = py; e.p[2] = pz;
      e.b[0] = px - o.dx * fond; e.b[1] = py; e.b[2] = pz - o.dz * fond;
      e.age = age;
      const q = crete.pts[i];
      const haut = (0.2 + 0.75 * k) * corps * (0.8 + 0.2 * Math.sin(a * 9 + o.t * 31));
      q.p[0] = px; q.p[1] = py; q.p[2] = pz;
      q.b[0] = px + nx * haut - o.dx * haut * 0.9;
      q.b[1] = py + ny * haut;
      q.b[2] = pz + nz * haut - o.dz * haut * 0.9;
      q.age = age;
    }
  }

  // jeu : { E, sol, faucher, mottes, foyer } (effetsBuffle.js)
  update(b, dt, ref, G) {
    const F = this.hache.feu;
    const T = b.tirs.liste;
    // chaque lame de feu garde ses deux nappes
    for (const L of this.lames) {
      if (L.t && (!L.t.vif || L.t.n !== L.n)) L.t = null;
      if (!L.t) {
        const o = T.find((k) => k.vif && (k.forme === 'lame' || k.forme === 'fend') && !this.lames.some((m) => m.t === k));
        if (o) Object.assign(L, { t: o, n: o.n, l: 0 });
      }
      const o = L.t;
      if (!o) {
        for (const r of L.nappes) {
          r.n = 0;
          this.voir(r, ref, G);
        }
        continue;
      }
      const f = TIRS[o.forme];
      const k = Math.min(1, o.t / 0.1) * Math.min(1, (f.loin - o.l) / 3 + 0.15);
      this.croissant(L, o, k);
      for (const r of L.nappes) this.voir(r, ref, G);
      const debout = o.forme === 'fend';
      const large = debout ? 1.35 : f.demi;
      const c = debout ? 0 : Math.cos(o.incl);
      const s = debout ? 1 : Math.sin(o.incl);
      // les langues qu'elle sème, et les étincelles
      for (let i = 0; i < 3; i++) {
        const a = alea(-0.95, 0.95);
        const w = a * large;
        const av = -a * a * large * 0.6 - alea(0, 0.7);
        const v = o.v * alea(0.35, 0.8);
        F.naitre(FEU.langue, o.x + o.dz * c * w + o.dx * av, o.y + s * w, o.z - o.dx * c * w + o.dz * av, o.dx * v + alea(-0.8, 0.8), alea(-0.3, 1.8), o.dz * v + alea(-0.8, 0.8), alea(0.2, 0.42), -3, 3, alea(0.18, 0.36) * k, alea(0.05, 0.2), alea(0.7, 1.08), o.sol);
        this.hache.etincelle(o.x + o.dz * c * w, o.y + s * w, o.z - o.dx * c * w, o.dx * v * 0.7 + alea(-3, 3), alea(-1, 3.5), o.dz * v * 0.7 + alea(-3, 3), alea(0.65, 1), o.sol);
      }
      if ((L.l += o.v * dt) > 0.7) {
        L.l = 0;
        G.passer(o.x, o.sol, o.z, debout ? 0.7 : 1.5);
        F.naitre(FEU.lueur, o.x, o.y, o.z, o.dx * o.v * 0.8, 0, o.dz * o.v * 0.8, 0.22, 0, 1, 1.9, 0.6, 0.55);
        if (debout) F.naitre(FEU.flamme, o.x + alea(-0.2, 0.2), o.sol - 0.03, o.z + alea(-0.2, 0.2), 0, 0, 0, alea(0.7, 1.4), 0, 1, alea(0.25, 0.5), 0.08, alea(0.85, 1.05), o.sol - 0.05);
        G.E?.allumer(o.x, o.y, o.z, ORANGE, 5, 7, 0.16, false);
      }
    }
    this.voirBloc(b, dt, G);
  }

  voir(r, ref, G) {
    if (r.n && G.pipeline) majCalque(r.uniforms, G.pipeline, G.camera);
    r.dessiner(ref);
  }

  // le bloc : arraché, suspendu, frappé ; il fume et sème sa terre
  voirBloc(b, dt, G) {
    const g = b.cerveau.geste;
    const o = b.tirs.liste.find((k) => k.vif && k.forme === 'roc');
    const B = g?.bloc;
    const leve = B && g.t > B[0] && g.t < B[1];
    if (!o && !leve) {
      if (this.bloc) this.bloc.visible = false;
      return;
    }
    if (!this.bloc) this.creerBloc(b.root);
    const m = this.bloc;
    let x, y, z;
    let grand = 1;
    if (o) ({ x, y, z } = o);
    else {
      const u = (g.t - B[0]) / (B[1] - B[0]);
      const cap = b.versG === g ? b.vers : b.cap;
      const sol = b.sol(b.x, b.z);
      x = b.x + Math.sin(cap) * 1.9;
      z = b.z + Math.cos(cap) * 1.9;
      y = (Number.isFinite(sol) ? sol : b.y) - 0.35 + 2.1 * u + 5.2 * u * (1 - u);
      grand = Math.min(1, 0.45 + u * 4);
      if (u < 0.14) G.mottes(x, y, z, 5, 0.8);
    }
    m.visible = true;
    m.position.set(x, y, z);
    m.scale.setScalar(grand);
    m.rotation.x += dt * (o ? 13 : 3.4);
    m.rotation.z += dt * (o ? 5 : 2.1);
    this.blocT -= dt;
    if (this.blocT > 0) return;
    this.blocT = o ? 0.018 : 0.05;
    const F = this.hache.feu;
    if (!o) return void G.mottes(x, y, z, 1, 0.25);
    // frappé, il prend feu
    for (let i = 0; i < 2; i++) F.naitre(FEU.langue, x + alea(-0.35, 0.35), y + alea(-0.35, 0.35), z + alea(-0.35, 0.35), o.dx * o.v * alea(0.3, 0.7), alea(0, 1.5), o.dz * o.v * alea(0.3, 0.7), alea(0.22, 0.45), -3, 2.6, alea(0.24, 0.44), 0.2, alea(0.7, 1.05));
    F.naitre(FEU.fumee, x, y, z, o.dx * 2, alea(0.3, 1), o.dz * 2, alea(0.6, 1), -0.6, 1.6, 0.3, 0.9, 0);
    this.hache.etincelle(x, y, z, o.dx * o.v * 0.5 + alea(-3, 3), alea(-1, 3), o.dz * o.v * 0.5 + alea(-3, 3), 0.9, o.sol);
    G.E?.allumer(x, y, z, ORANGE, 4, 6, 0.12, false);
  }

  // la terre s'ouvre et crache : un jet étroit, haut, et la fente qui couve
  jaillit(x, y, z, fort = 1) {
    const F = this.hache.feu;
    F.naitre(FEU.brulure, x, y + 0.05, z, 0, 0, 0, 5, 0, 1, 0.95 * fort, 0.2, 1, y);
    F.naitre(FEU.lueur, x, y + 0.7, z, 0, 0.8, 0, 0.34, 0, 1, 1.9 * fort, 0.8, 0.95);
    F.naitre(FEU.bouffee, x, y + 0.45, z, 0, alea(3, 5), 0, alea(0.4, 0.6), -1, 2.4, 0.5 * fort, 0.7, 1.05, y);
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * 6.283;
      const v = alea(6, 13) * fort;
      const e = alea(0.05, 0.34);
      F.naitre(FEU.langue, x + Math.cos(a) * 0.16, y + 0.1, z + Math.sin(a) * 0.16, Math.cos(a) * v * e, v, Math.sin(a) * v * e, alea(0.3, 0.58), 5, 2.6, alea(0.2, 0.42) * fort, alea(0.05, 0.22), alea(0.75, 1.1), y);
    }
    for (let i = 0; i < 2; i++) F.naitre(FEU.flamme, x + alea(-0.4, 0.4), y - 0.03, z + alea(-0.4, 0.4), 0, 0, 0, alea(0.6, 1.3), 0, 1, alea(0.3, 0.6) * fort, 0.1, alea(0.9, 1.08), y - 0.05);
    this.hache.gerbe(x, y + 0.1, z, 34, 0.9 * fort, 0, 0, y);
  }
}
