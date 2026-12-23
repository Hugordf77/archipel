// Faces des modèles posés (mode Création, src/gameplay/faces.js) : régions de triangles, couleur et
// habillage en relief d'une face, sans toucher au reste du modèle ni à sa géométrie d'origine.
import { describe, it, expect, beforeAll } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';

installCanvasStub();

let R;
let F;
beforeAll(async () => {
  R = await import('../src/models/registry.js');
  F = await import('../src/gameplay/faces.js');
});

// modèle construit et triangle mural le plus grand de son premier maillage
function maison(id = 'BAT-025') {
  const m = R.BY_ID.get(id);
  const obj = m.build(R.defaultParams(m)).object3d;
  const geo = F.maillages(obj)[0].geometry;
  const P = geo.attributes.position.array;
  let best = -1;
  let ba = 0;
  for (let t = 0; t < P.length / 9; t++) {
    const a = [P[t * 9 + 3] - P[t * 9], P[t * 9 + 4] - P[t * 9 + 1], P[t * 9 + 5] - P[t * 9 + 2]];
    const b = [P[t * 9 + 6] - P[t * 9], P[t * 9 + 7] - P[t * 9 + 1], P[t * 9 + 8] - P[t * 9 + 2]];
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const aire = Math.hypot(...c) / 2;
    if (Math.abs(c[1]) / (2 * aire + 1e-9) < 0.1 && aire > ba) {
      ba = aire;
      best = t;
    }
  }
  return { m, obj, geo, t: best };
}

const tris = (o) => {
  let n = 0;
  o.traverse((x) => {
    if (x.isMesh) n += (x.geometry.index ? x.geometry.index.count : x.geometry.attributes.position.count) / 3;
  });
  return n;
};

describe('faces des modèles posés', () => {
  it('trois étendues emboîtées : face ⊂ pièce entière ⊂ toute la couleur', () => {
    const { geo, t } = maison();
    const r0 = F.region(geo, t, 0);
    const r1 = F.region(geo, t, 1);
    const r2 = F.region(geo, t, 2);
    expect(r0.size).toBeGreaterThan(0);
    for (const k of r0) expect(r1.has(k)).toBe(true);
    for (const k of r1) expect(r2.has(k)).toBe(true);
    expect(r1.size).toBeGreaterThan(r0.size);
  });

  it('une couleur ne repeint que la face, la géométrie d’origine reste intacte', () => {
    const { m, obj, geo, t } = maison();
    const avant = geo.attributes.color.array.slice();
    F.appliquerFaces(obj, [{ o: 0, t, m: 0, c: '#9db8d9' }]);
    const neuf = F.maillages(obj)[0].geometry;
    expect(neuf).not.toBe(geo);
    expect([...geo.attributes.color.array]).toEqual([...avant]);
    const r = F.region(geo, t, 0);
    const C = neuf.attributes.color.array;
    for (let k = 0; k < C.length / 9; k++) {
      const change = [0, 1, 2, 3, 4, 5, 6, 7, 8].some((i) => Math.abs(C[k * 9 + i] - avant[k * 9 + i]) > 1e-6);
      if (change) expect(r.has(k), `triangle ${k}`).toBe(true);
    }
    // un nouvel exemplaire du modèle n'est pas touché
    const autre = F.maillages(m.build(R.defaultParams(m)).object3d)[0].geometry;
    expect([...autre.attributes.color.array]).toEqual([...avant]);
  });

  it('habillage en relief : des blocs sur la face, rien au loin (version allégée), même résultat à chaque construction', () => {
    const { m, t } = maison();
    const q = R.defaultParams(m);
    const faces = [{ o: 0, t, m: 1, v: 0, cb: '#c8a2d8' }];
    const a = F.appliquerFaces(m.build(q).object3d, faces);
    const b = F.appliquerFaces(m.build(q).object3d, faces);
    const leger = F.appliquerFaces(m.build(q).object3d, faces, { leger: true });
    const nu = m.build(q).object3d;
    expect(tris(a)).toBeGreaterThan(tris(nu));
    expect(tris(a)).toBe(tris(b));
    expect(tris(leger)).toBe(tris(nu));
    // les blocs ne comptent pas comme maillage personnalisable (le rang des faces reste stable)
    expect(F.maillages(a).length).toBe(F.maillages(nu).length);
  });

  it('liste des faces : une entrée par repère, retirée sans réglage', () => {
    let l = F.avecFace([], { o: 0, t: 5, m: 0, c: '#aabbcc' });
    l = F.avecFace(l, { o: 0, t: 5, m: 1, v: 2 });
    expect(l).toEqual([{ o: 0, t: 5, m: 1, v: 2 }]);
    expect(F.avecFace(l, { o: 0, t: 5, m: 0 })).toEqual([]);
  });

  it('variante allégée du manoir : « toute la couleur » habillée en moellons n’y laisse pas un mur d’origine', () => {
    const m = R.BY_ID.get('BAT-025');
    const q = R.defaultParams(m);
    const fin = m.build(q).object3d;
    const C0 = F.maillages(fin)[0].geometry.attributes.color.array;
    const de = [C0[0], C0[1], C0[2]];
    F.appliquerFaces(fin, [{ o: 0, t: 0, m: 2, v: 2 }]);
    const nus = (obj) => {
      let n = 0;
      for (const x of F.maillages(obj)) {
        const C = x.geometry.attributes.color.array;
        for (let i = 0; i < C.length; i += 9) if (Math.abs(C[i] - de[0]) + Math.abs(C[i + 1] - de[1]) + Math.abs(C[i + 2] - de[2]) < 0.01) n++;
      }
      return n;
    };
    const leger = m.build({ ...q, v: 1 }).object3d;
    const temoin = nus(leger);
    expect(temoin).toBeGreaterThan(20);
    F.reporterFaces(fin, leger);
    expect(nus(leger)).toBe(0);
    // la géométrie partagée du modèle n'est pas touchée
    expect(nus(m.build({ ...q, v: 1 }).object3d)).toBe(temoin);
  });
});
