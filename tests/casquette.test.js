// Casquette du joueur (21/12/2026) : emplacement « tête », rebond à la course, tenues de l'inventaire.
import { describe, it, expect } from 'vitest';
import { installCanvasStub } from './helpers/canvas.js';
import { lirePerso } from './helpers/perso.js';
import { defaultAvatar, sanitizeAvatar, sanitizeWardrobe, STARTER, NOIR, CLOTH_COLORS } from '../src/entities/character/avatar.js';
import { casquetteGeometry, mecheSousCasquette, plaquer, sousCasquette } from '../src/models/personnage/accessoires/casquette.js';
import { TENUES, CATS_TENUE, casesTenue, porter, teindre } from '../src/ui/tenueLogic.js';

installCanvasStub();
const { Casquette, SAUT } = await import('../src/entities/character/casquette.js');

// la casquette seule, sans personnage : on lui donne les à-coups de la tête
const seule = () => Object.assign(Object.create(Casquette.prototype), { h: 0, v: 0 });
// f : hauteur de la tête selon le temps ; rend la hauteur de la casquette à chaque image
function suivre(f, { ips = 60, duree = 3 } = {}) {
  const c = seule();
  const dt = 1 / ips;
  const out = [];
  let vy = 0;
  for (let i = 1; i <= duree * ips; i++) {
    const v = (f(i * dt) - f((i - 1) * dt)) / dt;
    c.pousser(v - vy, dt);
    vy = v;
    out.push(c.h);
  }
  return out;
}
// mouvement de la tête relevé en jeu à la course (6 m/s) : 5 cm de part et d'autre, 3,1 foulées par seconde
const foulee = (t) => 0.05 * Math.sin(t * Math.PI * 2 * 3.1);
const marche = (t) => 0.008 * Math.sin(t * Math.PI * 2 * 1.8);

describe('casquette : rebond', () => {
  it('reste posée à l’arrêt et à la marche', () => {
    expect(Math.max(...suivre(() => 0))).toBe(0);
    expect(Math.max(...suivre(marche))).toBeLessThan(0.002);
  });

  it('saute légèrement à la course, puis se repose à chaque foulée', () => {
    const h = suivre(foulee);
    expect(Math.max(...h)).toBeGreaterThan(0.006);
    expect(Math.max(...h)).toBeLessThanOrEqual(0.016);
    expect(h.slice(60).filter((x) => x < 0.001).length).toBeGreaterThan(10);
  });

  it('ne s’envole pas après un choc, et le saut ne dépend guère du nombre d’images', () => {
    const c = seule();
    c.pousser(-6, 1 / 60);
    let haut = 0;
    for (let i = 0; i < 120; i++) {
      c.pousser(0, 1 / 60);
      haut = Math.max(haut, c.h);
    }
    expect(haut).toBeLessThanOrEqual(SAUT.max);
    expect(c.h).toBe(0);
    const [a, b] = [60, 120].map((ips) => Math.max(...suivre(foulee, { ips })));
    expect(Math.abs(a - b)).toBeLessThan(0.006);
  });
});

describe('casquette : forme et cheveux', () => {
  it('se construit sans trou de calcul, dans un budget raisonnable', () => {
    const g = casquetteGeometry(CLOTH_COLORS[NOIR]);
    expect([...g.attributes.position.array].every(Number.isFinite)).toBe(true);
    expect([...g.attributes.normal.array].every(Number.isFinite)).toBe(true);
    expect(g.index.count / 3).toBeLessThan(14000);
  });

  it('garde la nuque, les tempes et un bout de frange, pas le dessus', () => {
    const { modele } = lirePerso();
    const gardees = modele.meches.filter(mecheSousCasquette);
    const n = (groupe) => gardees.filter((m) => m.groupe === groupe).length;
    expect(n('epi') + n('dessus')).toBe(0);
    expect(n('frange')).toBeGreaterThan(0);
    expect(n('frange')).toBeLessThan(4);
    expect(n('cotes')).toBeGreaterThan(6);
    expect(n('nuque')).toBeGreaterThan(6);
  });
});

describe('casquette : cheveux plaqués', () => {
  it('aucun cheveu ne perce la toile, et ce qui est bien plus bas ne bouge pas', () => {
    const { modele } = lirePerso();
    const { pos } = modele.niveaux[0].get('Cheveux');
    const q = plaquer(pos);
    let perce = 0;
    for (let i = 0; i < q.length; i += 3) {
      if (!sousCasquette(q[i], q[i + 1] - 0.012, q[i + 2], 1)) perce++;
      if (pos[i + 1] < 1.18) expect([q[i], q[i + 1], q[i + 2]]).toEqual([pos[i], pos[i + 1], pos[i + 2]]);
    }
    // (le dessus de la coupe, plus haut que la toile, n'est pas affiché)
    expect(perce / (q.length / 3)).toBeLessThan(0.02);
  });
});

describe('emplacement « tête » et onglet « Tenue »', () => {
  it('une ancienne sauvegarde qui portait le bob en accessoire le retrouve sur la tête, avec sa couleur', () => {
    const old = { ...defaultAvatar(), accessory: 'bob', accessoryColor: 3 };
    delete old.head;
    delete old.headColor;
    const a = sanitizeAvatar(old);
    expect([a.accessory, a.head, a.headColor]).toEqual([null, 'bob', 3]);
    expect(sanitizeAvatar({ ...defaultAvatar(), head: undefined }).head).toBe(null);
  });

  it('la tenue noire : casquette et t-shirt noirs, jean, sans écharpe ; le reste ne bouge pas', () => {
    const av = { ...defaultAvatar(), bottom: 'salopette', bottomColor: 5, back: 'sac' };
    const noire = casesTenue('tenues', av, STARTER)[1];
    expect(noire.porte).toBe(false);
    const a = porter(av, noire);
    expect([a.head, a.headColor, a.top, a.topColor, a.accessory]).toEqual(['casquette', NOIR, 'tshirt', NOIR, null]);
    expect([a.bottom, a.back, a.shoes, a.hairColor]).toEqual(['pantalon', 'sac', av.shoes, av.hairColor]);
    // la salopette se remet quand on veut
    expect(porter(a, casesTenue('bottom', a, STARTER).find((e) => e.piece === 'salopette')).bottom).toBe('salopette');
    expect(casesTenue('tenues', a, STARTER)[1].porte).toBe(true);
    // tout ce qu'une tenue contient est offert
    for (const t of TENUES) for (const k of ['head', 'top', 'bottom', 'shoes', 'accessory']) if (t.porte[k]) expect(STARTER).toContain(t.porte[k]);
    expect(sanitizeWardrobe([], a)).toContain('casquette');
  });

  it('« Rien » là où c’est permis ; une pièce de l’échoppe ne se met pas ; les couleurs tournent', () => {
    const av = defaultAvatar();
    for (const c of CATS_TENUE.slice(1)) expect(casesTenue(c.id, av, STARTER).some((e) => e.piece === null)).toBe(['head', 'accessory', 'ears', 'wrist', 'back'].includes(c.id));
    expect(porter(av, casesTenue('accessory', av, STARTER)[0]).accessory).toBe(null);
    const bob = casesTenue('head', av, STARTER).find((e) => e.piece === 'bob');
    expect([bob.verrou, porter(av, bob), teindre(av, bob, 2)]).toEqual([true, null, null]);
    const cas = casesTenue('head', av, STARTER).find((e) => e.piece === 'casquette');
    expect(teindre(av, cas, CLOTH_COLORS.length)).toMatchObject({ head: 'casquette', headColor: 0 });
  });
});
