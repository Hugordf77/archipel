// Mesures d'un modèle face à la DA (scripts/modeles/mesure.mjs) : chaque règle chiffrée rend une ligne et
// un verdict ; les valeurs connues du mouton et de la vache sont retrouvées.
import { describe, it, expect } from 'vitest';
import { mesurer, texte } from '../scripts/modeles/mesure.mjs';

const ligne = (r, nom) => r.lignes.find((l) => l.nom === nom);

describe('mesure.mjs', () => {
  it('mesure une créature refaite : budget, sabots, jonctions, tête, museau', async () => {
    const r = await mesurer('ANI-001');
    expect(ligne(r, 'Triangles').ok).toBe(true);
    expect(ligne(r, 'Triangles').valeur).toMatch(/9\s?898 fin · 3\s?334 allégé/);
    for (const nom of ['Sabots', 'Pattes / garrot', 'Jonctions patte-corps', 'Tête attachée', 'Museau', 'Couleurs']) expect(ligne(r, nom)?.ok, nom).toBe(true);
    expect(texte(r)).toMatch(/^ANI-001 · Mouton/);
  }, 60000);

  it('prend la fourchette de pattes de la DA quand la fiche n’a pas d’exception', async () => {
    expect(ligne(await mesurer('ANI-003'), 'Pattes / garrot').regle).toBe('25 à 35 %');
  }, 60000);
});
