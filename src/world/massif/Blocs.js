// Blocs de granit autour de la Grande Chaîne (23/12/2026) : éboulis sous les parois, chaos au pied des chutes, rochers des
// rives et des prés. Places : places.js (scripts/monde/planter-massif.mjs). Forme : le rocher sculpté sous Blender
// (models/rochers/blocs), avec sa matière de pierre ; de loin, sa seule silhouette. Deux dessins par forme et par niveau.
import * as THREE from 'three';
import { toonMaterial } from '../../render/shaders/materials.js';
import { LAYER_SHADOW } from '../../core/globals.js';
import { rocher, rocherMousse } from '../../models/rochers/blocs/index.js';
import { groundAt, solCharge, addObstacles, removeObstacles } from '../navigation.js';
import { BLOCS } from './places.js';

const LARGEUR = 1.45; // m : largeur du rocher sculpté
const PRES = 26; // le relief sculpté se voit jusqu'à PRES fois la taille du bloc (et 45 m au moins)
const VU = 230; // au-delà de VU fois sa taille, un bloc fait moins de trois pixels
const VU_MAX = 1500;
const OMBRE = 110; // m
const TEMPS_POSE = 0.3; // ms par image
const TEINTE = '#b9b3ab';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _e = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);
const champ = new THREE.Frustum();
const boule = new THREE.Sphere();

// silhouette d'un rocher sculpté : une sphère de 80 faces ramenée à sa surface, aux mêmes attributs
export function silhouetteBloc(geo) {
  const P = geo.attributes.position;
  geo.computeBoundingBox();
  const c = geo.boundingBox.getCenter(new THREE.Vector3());
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i).normalize();
    let r = 0;
    for (let k = 0; k < P.count; k++) {
      _e.fromBufferAttribute(P, k).sub(c);
      const l = _e.length();
      if (_e.dot(_v) > 0.955 * l) r = Math.max(r, l);
    }
    _v.multiplyScalar(r || 0.3).add(c).toArray(p.array, i * 3);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const plein = (n, v) => new THREE.BufferAttribute(new Float32Array(p.count * n).fill(v), n);
  g.setAttribute('color', plein(3, 0.92));
  g.setAttribute('aId', plein(1, geo.attributes.aId.getX(0)));
  g.setAttribute('aTint', plein(1, 1));
  g.setAttribute('aSway', plein(1, 0));
  return g;
}

export class Blocs {
  constructor({ root = null, blocs = BLOCS } = {}) {
    this.objet = new THREE.Group();
    this.objet.name = 'blocs';
    root?.add(this.objet);
    this.blocs = blocs.map(([x, z, rot, t, haut, mousse]) => ({ x, z, rot, t, haut, mousse, pose: false }));
    this.obstacles = [];
    this.tour = 0;
    const teinte = new THREE.Color(TEINTE);
    this.lots = [];
    [rocher(), rocherMousse()].forEach(({ solid }, forme) => {
      const mat = toonMaterial({ outline: 0.3, rim: 0.5, pigment: 0.3, rough: 0.92, roche: forme ? 'mousse' : true });
      const n = this.blocs.filter((b) => b.mousse === forme).length;
      const loin = silhouetteBloc(solid);
      const lot = (geo, nom, calque) => {
        const o = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
        o.name = `bloc-${nom}-${forme}`;
        o.count = 0;
        o.frustumCulled = false; // tri fait dans update
        o.matrixAutoUpdate = false;
        o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3).setUsage(THREE.DynamicDrawUsage);
        if (calque != null) o.layers.set(calque);
        this.objet.add(o);
        return o;
      };
      this.lots.push({ pres: lot(solid, 'pres'), loin: lot(loin, 'loin'), ombre: lot(loin, 'ombre', LAYER_SHADOW) });
    });
    for (const b of this.blocs) {
      const h = Math.abs(Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5453) % 1;
      b.teinte = teinte.clone().multiplyScalar(0.84 + 0.26 * h).toArray();
    }
  }

  // un tiers du bloc dans la terre, à demi couché sur la pente. Faux tant que le relief n'est pas là
  poser(b) {
    if (!solCharge(b.x, b.z)) return false;
    const h = (dx, dz) => groundAt(b.x + dx, b.z + dz).y;
    const e = b.t * 0.4;
    const y = h(0, 0);
    const [gx, gz] = [(h(e, 0) - h(-e, 0)) / (2 * e), (h(0, e) - h(0, -e)) / (2 * e)];
    if (!Number.isFinite(y + gx + gz) || y < -1) return false;
    b.pose = true;
    const s = b.t / LARGEUR;
    _q.setFromUnitVectors(Y, _v.set(-gx * 0.6, 1, -gz * 0.6).normalize()).multiply(_r.setFromAxisAngle(Y, b.rot));
    b.y = y - b.t * (0.08 + 0.1 * Math.min(1.5, Math.hypot(gx, gz)));
    b.matrice = _m.compose(_v.set(b.x, b.y, b.z), _q, _e.set(s, s * b.haut * 1.25, s)).clone();
    if (b.t > 0.9) {
      b.obstacle = { x: b.x, z: b.z, r: Math.min(4, b.t * 0.4), low: b.t < 1.3, haut: b.y + 0.72 * s * b.haut * 1.25 };
      this.obstacles.push(b.obstacle);
      addObstacles([b.obstacle]);
    }
    return true;
  }

  // relief changé dans la boîte absolue : blocs reposés au sol (Chenes, compagnons)
  reposer([x0, z0, x1, z1]) {
    for (const b of this.blocs) {
      if (!b.pose || b.x < x0 - 6 || b.x > x1 + 6 || b.z < z0 - 6 || b.z > z1 + 6) continue;
      if (b.obstacle) {
        removeObstacles([b.obstacle]);
        this.obstacles = this.obstacles.filter((o) => o !== b.obstacle);
        b.obstacle = null;
      }
      b.pose = false;
      this.poser(b);
    }
  }

  update({ x, z }, camera = null) {
    const t0 = performance.now();
    for (let k = 0; k < this.blocs.length; k++) {
      const b = this.blocs[this.tour++ % this.blocs.length];
      if (b.pose || Math.hypot(x - b.x, z - b.z) > VU_MAX) continue;
      this.poser(b);
      if (performance.now() - t0 > TEMPS_POSE) break;
    }
    if (camera) champ.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.objet.matrixWorld));
    for (const l of this.lots) l.pres.count = l.loin.count = l.ombre.count = 0;
    const mettre = (o, b) => {
      o.setMatrixAt(o.count, b.matrice);
      o.instanceColor.array.set(b.teinte, o.count * 3);
      o.count++;
    };
    for (const b of this.blocs) {
      if (!b.pose) continue;
      const d = Math.hypot(x - b.x, z - b.z);
      if (d > Math.min(VU_MAX, VU * b.t)) continue;
      const l = this.lots[b.mousse];
      if (d < OMBRE) mettre(l.ombre, b);
      boule.center.set(b.x, b.y + b.t * 0.3 - d * d * 2e-6, b.z);
      boule.radius = b.t + d * 0.04;
      if (!camera || champ.intersectsSphere(boule)) mettre(d < Math.max(45, PRES * b.t) ? l.pres : l.loin, b);
    }
    for (const l of this.lots) for (const o of [l.pres, l.loin, l.ombre]) {
      o.visible = o.count > 0;
      o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = o.visible;
    }
  }
}
