// T-shirt oversize du joueur (22/12/2026) : une seule surface du col aux manches, qui se plie à l'épaule sans se déchirer
// et tombe par-dessus le jean ; peau nue (cou, poignets) sans trou dans les poids.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { installCanvasStub } from './helpers/canvas.js';
import { lirePerso } from './helpers/perso.js';
import { B, GABARIT, buildAvatarGeometry } from '../src/models/personnage/index.js';
import { corpsAmple, mancheAmple, OURLET } from '../src/models/personnage/corps/tshirtAmple.js';
import { defaultAvatar } from '../src/entities/character/avatar.js';

installCanvasStub();
const K = GABARIT.corps;
const tenue = (o) => ({ ...defaultAvatar(), top: 'tshirt', bottom: 'pantalon', accessory: null, back: null, ...o });
const noms = (av) => buildAvatarGeometry(av, true).userData.pieces.map((q) => q.nom);

// sommets d'une pièce, bras ouvert de l'angle A (degrés), comme le fera le squelette
function pose({ g, parts }, A) {
  const p = g.attributes.position.array;
  const [px, py] = GABARIT.REST[B.ARM_R];
  const t = (A * Math.PI) / 180;
  const out = [];
  for (let i = 0; i < p.length; i += 3) {
    const w = parts.get([p[i], p[i + 1], p[i + 2]].map((v) => v.toFixed(5)).join('|')) ?? 0;
    const [x, y, z] = [p[i] * K, p[i + 1] * K, p[i + 2] * K];
    const s = Math.sign(x) || 1;
    const [dx, dy] = [x - s * px, y - py];
    const [c, n] = [Math.cos(t), Math.sin(t) * s];
    out.push(new THREE.Vector3((1 - w) * x + w * (s * px + c * dx - n * dy), (1 - w) * y + w * (py + n * dx + c * dy), z));
  }
  return out;
}

describe('t-shirt oversize', () => {
  it('épaule : la couture de la manche reste collée au buste, bras baissé, à l’horizontale, levé', () => {
    const corps = corpsAmple();
    const manche = mancheAmple(1);
    const couture = 36 * 6; // première bande de la manche, à plat sur le buste
    for (const A of [0, 17, 48, 90, 150]) {
      const b = pose(corps, A);
      const faces = [];
      for (let i = 0; i < b.length; i += 3) if (b[i].x > 0.05) faces.push(new THREE.Triangle(b[i], b[i + 1], b[i + 2]));
      let pire = 0;
      const q = new THREE.Vector3();
      for (const v of pose(manche, A).slice(0, couture)) pire = Math.max(pire, Math.min(...faces.map((f) => f.closestPointToPoint(v, q).distanceTo(v))));
      expect(pire, `bras à ${A}°`).toBeLessThan(0.006);
    }
  });

  it('gauche et droite sont symétriques, et aucune valeur ne manque', () => {
    const [d, g] = [mancheAmple(1), mancheAmple(-1)].map((m) => m.g.attributes.position.array);
    expect(d.some(Number.isNaN)).toBe(false);
    const bornes = (p, s) => { let [a, b] = [Infinity, -Infinity]; for (let i = 0; i < p.length; i += 3) { a = Math.min(a, p[i] * s); b = Math.max(b, p[i] * s); } return [a, b]; };
    bornes(d, 1).forEach((v, i) => expect(v).toBeCloseTo(bornes(g, -1)[i], 4));
  });

  it('il tombe sur le jean : ourlet sous la ceinture, le jean caché dedans jusqu’à l’ourlet', () => {
    const { modele } = lirePerso();
    const jean = modele.niveaux[0].get('Pantalon').pos;
    const p = corpsAmple().g.attributes.position.array;
    const bas = Math.min(...Array.from({ length: p.length / 3 }, (_, i) => p[i * 3 + 1] * K));
    expect(bas).toBeGreaterThan(0.6);
    expect(bas).toBeLessThan(OURLET + 0.001);
    // rayon du t-shirt par direction et par hauteur, comparé à celui du jean
    const cle = (x, y, z) => `${Math.round(y / 0.02)}|${Math.round((Math.atan2(x, z) / Math.PI) * 8)}`;
    const dehors = new Map();
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i] * K, p[i + 1] * K, p[i + 2] * K];
      dehors.set(cle(x, y, z), Math.max(dehors.get(cle(x, y, z)) ?? 0, Math.hypot(x, z)));
    }
    let perce = 0;
    for (let i = 0; i < jean.length; i += 3) {
      const [x, y, z] = [jean[i], jean[i + 1], jean[i + 2]];
      const r = dehors.get(cle(x, y, z));
      if (y > 0.635 && r && Math.hypot(x, z) > r) perce++;
    }
    expect(perce).toBe(0);
  });

  it('oversize avec le jean ou le short ; ajusté sous la salopette et dans la jupe', () => {
    expect(noms(tenue())).not.toContain('Torse');
    expect(noms(tenue({ bottom: 'short' }))).not.toContain('Torse');
    expect(noms(tenue({ bottom: 'salopette' }))).toContain('Torse');
    expect(noms(tenue({ bottom: 'jupe' }))).toContain('Torse');
    expect(noms(tenue({ top: 'pull' }))).toContain('Ceinture');
  });

  it('les poids de peau font toujours un', () => {
    for (const o of [{}, { back: 'sac' }, { bottom: 'salopette' }]) {
      const w = buildAvatarGeometry(tenue(o)).attributes.skinWeight.array;
      let pire = 0;
      for (let i = 0; i < w.length; i += 4) pire = Math.max(pire, Math.abs(1 - w[i] - w[i + 1] - w[i + 2] - w[i + 3]));
      expect(pire).toBeLessThan(1e-4);
    }
  });
});
