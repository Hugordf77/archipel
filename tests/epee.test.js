import { describe, it, expect } from 'vitest';
import { lireGlb, geometrieEpee } from './helpers/epee.js';
import { LAME } from '../src/entities/character/epeeEnMain.js';

describe('épée du joueur : fichiers GLB', () => {
  it.each([['epee', 12000, 4e6], ['epee_loin', 1500, 1.5e6]])('%s : une matière, quatre textures, dans le budget', (nom, max, octets) => {
    const { json, poids } = lireGlb(nom);
    expect(json.meshes).toHaveLength(1);
    expect(json.meshes[0].primitives).toHaveLength(1);
    const p = json.meshes[0].primitives[0];
    expect(json.accessors[p.indices].count / 3).toBeLessThanOrEqual(max);
    expect(poids).toBeLessThan(octets);
    const m = json.materials[p.material];
    expect(m.pbrMetallicRoughness.baseColorTexture).toBeTruthy();
    expect(m.normalTexture).toBeTruthy();
    expect(m.emissiveTexture).toBeTruthy();
    // occlusion, rugosité et métal dans la même image
    expect(m.occlusionTexture.index).toBe(m.pbrMetallicRoughness.metallicRoughnessTexture.index);
  });

  it.each(['epee', 'epee_loin'])('%s : la pointe, la prise et le pommeau sont là où le combat les attend', async (nom) => {
    const g = await geometrieEpee(nom);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    expect(min.y).toBeCloseTo(LAME.pointe, 2);
    expect(max.y).toBeGreaterThan(LAME.seconde);
    // à la prise : un manche que la main peut tenir
    const pos = g.attributes.position;
    let r = 0;
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - LAME.prise) < 0.03) r = Math.max(r, Math.hypot(pos.getX(i), pos.getZ(i)));
    expect(r).toBeGreaterThan(0.012);
    expect(r).toBeLessThan(0.035);
  });
});
