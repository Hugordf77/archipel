// Balises des sentiers de montagne : panneau à chaque départ, banc à chaque belvédère, cairns (pierres empilées) tous
// les PAS mètres, du côté de la pente. Posées quand le relief est là, dessinées de près seulement. Le nom du sentier
// s'affiche quand on s'y engage, celui du belvédère quand on l'atteint.
import * as THREE from 'three';
import { Builder, G } from '../../render/builder.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { toonMaterial } from '../../render/shaders/materials.js';
import { MAT } from '../../models/kit/materials.js';
import { panneauPlace, bancBois } from '../../models/ouvrages/mobilier-depart/index.js';
import { groundAt, solCharge, addObstacles } from '../navigation.js';
import { SENTIERS, sentierPres } from './sentiers.js';
import { surPont } from '../ponts/ponts.js';

const PAS = 32; // m entre deux cairns
const VUE_CAIRN = 190;
const VUE_MEUBLE = 240;
const RAPPEL = 240; // s avant de redire le nom d'un même sentier

function cairn() {
  const b = new Builder();
  const tons = ['#8f8b86', '#a39d95', '#7f7c7a', '#b0a99f'];
  let y = 0;
  [[0.36, 0.2], [0.29, 0.17], [0.22, 0.14], [0.15, 0.12], [0.09, 0.09]].forEach(([r, h], k) => {
    b.add(G.sphere(1, 7, 5), tons[k % 4], { p: [Math.sin(k * 2.4) * 0.035, y + h * 0.8, Math.cos(k * 2.4) * 0.035], r: [0.08 * Math.sin(k * 3), k * 1.3, 0.09 * Math.cos(k * 2)], s: [r, h, r * 0.84] });
    y += h * 1.5;
  });
  return b.build();
}

// places le long d'un sentier : [{ x, z, rot }] au bord du replat, du côté où le terrain descend
export function placesCairns(s, pas = PAS) {
  const out = [];
  const p = s.pts;
  for (let k = Math.round(pas / 8); k < p.length / 3 - 2; k += Math.round(pas / 4)) {
    if (surPont(p[k * 3], p[k * 3 + 1], 4)) continue;
    const dx = p[k * 3 + 3] - p[k * 3 - 3];
    const dz = p[k * 3 + 4] - p[k * 3 - 2];
    const l = Math.hypot(dx, dz) || 1;
    out.push({ x: p[k * 3], z: p[k * 3 + 1], nx: -dz / l, nz: dx / l, l: s.l / 2 + 1.1, rot: (k * 1.7) % 6.28 });
  }
  return out;
}

export class Balises {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'balises-sentiers';
    game.world.root.add(this.group);
    const mat = toonMaterial({ ...MAT.home });
    this.cairns = SENTIERS.flatMap((s) => placesCairns(s));
    this.mesh = new THREE.InstancedMesh(cairn(), mat, 80);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(LAYER_SHADOW);
    this.group.add(this.mesh);
    this.meubles = [];
    const forme = (draw) => {
      const b = new Builder();
      draw(b);
      return b.build();
    };
    const panneau = forme((b) => panneauPlace(b, 0, 0, 0));
    const banc = forme((b) => bancBois(b, 0, 0, 0));
    for (const s of SENTIERS) {
      if (s.relie) continue;
      const [x, z, , x2, z2] = s.pts;
      const l = Math.hypot(x2 - x, z2 - z) || 1;
      this.meuble(panneau, mat, x - ((z2 - z) / l) * (s.l / 2 + 0.8), z + ((x2 - x) / l) * (s.l / 2 + 0.8), Math.atan2(x2 - x, z2 - z), 0.25);
      for (const b of s.belvederes) this.meuble(banc, mat, b.x + 2.4, b.z + 2.4, Math.atan2(b.x, b.z), 0.6);
    }
    this.t = 0;
    this.dits = new Map();
    this.sur = null;
    this.temps = 0;
  }

  meuble(geo, mat, x, z, rot, r) {
    const m = new THREE.Mesh(geo, mat);
    m.layers.enable(LAYER_SHADOW);
    m.rotation.y = rot;
    m.visible = false;
    this.group.add(m);
    this.meubles.push({ m, x, z, r, pose: false });
  }

  dire(cle, texte) {
    if (this.temps - (this.dits.get(cle) ?? -Infinity) < RAPPEL) return;
    this.dits.set(cle, this.temps);
    this.game.ui.toast(texte, { icon: 'map', duration: 4200 });
  }

  update(dt, { x, z }) {
    this.temps += dt;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.5;
    for (const o of this.meubles) {
      const pres = Math.hypot(o.x - x, o.z - z) < VUE_MEUBLE;
      if (pres && !o.pose && solCharge(o.x, o.z)) {
        o.m.position.set(o.x, groundAt(o.x, o.z).y - 0.03, o.z);
        o.pose = true;
        addObstacles([{ x: o.x, z: o.z, r: o.r }]);
      }
      o.m.visible = pres && o.pose;
    }
    this.majCairns(x, z);
    this.annoncer(x, z);
  }

  majCairns(x, z) {
    const M = new THREE.Matrix4();
    let n = 0;
    for (const c of this.cairns) {
      if (Math.abs(c.x - x) > VUE_CAIRN || Math.abs(c.z - z) > VUE_CAIRN || n >= 80) continue;
      if (c.y === undefined) {
        if (!solCharge(c.x, c.z)) continue;
        const cote = groundAt(c.x + c.nx * 7, c.z + c.nz * 7).y < groundAt(c.x - c.nx * 7, c.z - c.nz * 7).y ? 1 : -1;
        c.px = c.x + c.nx * c.l * cote;
        c.pz = c.z + c.nz * c.l * cote;
        c.y = groundAt(c.px, c.pz).y - 0.05;
        // pas de cairn au milieu d'un autre sentier (embranchement)
        c.gene = sentierPres(c.px, c.pz)?.d < 1.7;
        if (!c.gene) addObstacles([{ x: c.px, z: c.pz, r: 0.25 }]);
      }
      if (c.gene) continue;
      this.mesh.setMatrixAt(n++, M.makeRotationY(c.rot).setPosition(c.px, c.y, c.pz));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  annoncer(x, z) {
    const g = sentierPres(x, z);
    const s = g && g.d < 3.5 ? g.s : null;
    if (s && s !== this.sur) this.dire(s.id, `${s.nom} · ${s.vers}`);
    this.sur = s;
    for (const t of SENTIERS) for (const b of t.belvederes) if (Math.hypot(b.x - x, b.z - z) < 8) this.dire(b.nom, b.nom);
  }
}
