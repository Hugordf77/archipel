// Taverne (docs/taverne) : inventaire, emblème, fichiers de Blender (budgets, cotes, noms), et la salle de la photo : on y marche, on monte
// à la galerie, rien n'est posé dans un mur ; la maison et son jardin autour ; les habitants à leurs places ; sans ?taverne, le bar d'essai est
// inchangé.
import fs from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DEPART, GUETTEURS, MAISON, PLAN, PORTE, RUE, S, SERVICE, siege, SOL, TERRASSES, volumesHabitants } from '../src/essais/taverne/plan.js'; // en premier, comme dans la page
import { BatisseTaverne, sousToit, volumes } from '../src/essais/taverne/bati.js';
import { ECHECS, PLACES } from '../src/essais/bar/plan.js';
import { TABLES, TABOURETS } from '../src/essais/bar/mobilier.js';
import { volumePorte } from '../src/essais/bar/porte.js';

const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url));

// un GLB sans le navigateur : noms, triangles, encombrement
function glb(f) {
  const b = lire(f);
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const o = {};
  for (const n of j.nodes) {
    if (n.mesh === undefined) continue;
    const boite = new THREE.Box3();
    let t = 0;
    for (const p of j.meshes[n.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION];
      boite.union(new THREE.Box3(new THREE.Vector3(...a.min), new THREE.Vector3(...a.max)));
      t += j.accessors[p.indices].count / 3;
    }
    o[n.name] = { t, min: boite.min, max: boite.max, l: boite.getSize(new THREE.Vector3()) };
  }
  return { o, images: j.images?.length ?? 0, octets: b.length };
}

describe('inventaire', () => {
  const lignes = lire('docs/taverne/INVENTAIRE.md').toString().split('\n').filter((l) => /^\| [A-I]\d+ \|/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  it('couvre les huit lots et le dehors, sans numéro en double', () => {
    const ids = lignes.map((l) => l[0]);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...new Set(ids.map((i) => i[0]))].join('')).toBe('ABCDEFGHI');
    expect(ids.length).toBeGreaterThanOrEqual(60);
  });
  it('donne à chaque pièce une zone, des cotes, une quantité et un état connu', () => {
    for (const l of lignes) {
      expect(l.every((c) => c.length), l[0]).toBe(true);
      expect(['à faire', 'rendu Blender', 'en jeu', 'validé'], l[0]).toContain(l.at(-1));
      if (l[0][0] !== 'H') expect(l.length, l[0]).toBe(7);
    }
  });
  it('nomme tout ce que la première lecture avait vu', () => {
    const tout = lignes.map((l) => l.slice(1).join(' ')).join(' ').toLowerCase();
    for (const m of ['lustre', 'lanterne', 'bougie', 'foyer', 'tablette', 'flammes', 'écu', 'comptoir', 'arrière-bar', 'tabouret', 'ardoise', 'bouteilles', 'table ronde', 'chaise', 'chope', 'assiette', 'chemin de table', 'vase', 'tonneau', 'caisse', 'étagère', 'bannière', 'tapis', 'lierre', 'escalier', 'galerie', 'poteau', 'charpente', 'fenêtre gothique', 'murs', 'dalles']) expect(tout, m).toContain(m);
  });
  it('emblème dessiné en courbes', () => {
    const s = lire('docs/taverne/embleme.svg').toString();
    expect(s.match(/C/g).length).toBeGreaterThan(20);
    expect(s).not.toMatch(/<image|<text/);
  });
});

describe('fichiers du jeu', () => {
  let T;
  let E;
  beforeAll(() => {
    T = glb('public/modeles/taverne/temoins.glb');
    E = glb('public/modeles/taverne/tissus.glb');
  });
  it('un nœud par pièce, trois images par lot, 18 Mo au plus dedans, 9 dehors', () => {
    expect(Object.keys(T.o).sort()).toEqual(['bougie', 'bougie_basse', 'bougie_haute', 'chainon', 'lanterne', 'lanterne_verre', 'potence', 'tabouret_rouge', 'tonneau']);
    expect(Object.keys(E.o)).toEqual(['banniere_rouge']);
    expect([T.images, E.images]).toEqual([3, 3]);
    const poids = (dehors) => fs.readdirSync(new URL('../public/modeles/taverne', import.meta.url)).filter((f) => /^(dehors|jardin)/.test(f) === dehors).reduce((s, f) => s + lire(`public/modeles/taverne/${f}`).length, 0);
    expect(poids(false)).toBeLessThan(18e6);
    expect(poids(true)).toBeLessThan(9e6); // la maison et le jardin
  });
  it('budgets de triangles (docs/taverne/PROMPT.md, § 7)', () => {
    for (const n of ['bougie', 'bougie_haute', 'bougie_basse']) expect(T.o[n].t, n).toBeLessThanOrEqual(1200);
    for (const n of ['lanterne', 'tonneau', 'tabouret_rouge']) expect(T.o[n].t, n).toBeLessThanOrEqual(5000);
    expect(E.o.banniere_rouge.t).toBeLessThanOrEqual(5000);
  });
  it('cotes et point de pose', () => {
    expect(T.o.tonneau.l.y).toBeCloseTo(0.8, 1);
    expect(T.o.tonneau.l.x).toBeCloseTo(0.84, 1);
    expect(T.o.tabouret_rouge.l.y).toBeCloseTo(0.76, 1);
    for (const n of ['tonneau', 'tabouret_rouge', 'bougie', 'bougie_haute', 'bougie_basse']) expect(Math.abs(T.o[n].min.y), n).toBeLessThan(0.006);
    for (const n of ['lanterne']) expect(Math.abs(T.o[n].max.y), n).toBeLessThan(0.01); // pend de son anneau
    expect(E.o.banniere_rouge.min.y).toBeLessThan(-2.2);
    expect(E.o.banniere_rouge.max.z).toBeLessThan(0.2);
  });
});

describe('la salle de la photo', () => {
  const B = new BatisseTaverne();
  const Y = SOL; // le plancher
  const F = new BatisseTaverne([...volumes(), volumePorte()]); // porte fermée
  // marche d'un point à l'autre comme le joueur : 5 cm à la fois, poussé hors des obstacles, posé sur le sol atteignable
  const marcher = (p, points, B = F) => {
    for (const [x, z] of points) {
      for (let i = 0; i < 600 && Math.hypot(x - p.x, z - p.z) > 0.12; i++) {
        const d = Math.hypot(x - p.x, z - p.z);
        p.x += ((x - p.x) / d) * 0.05;
        p.z += ((z - p.z) / d) * 0.05;
        B.pousser(p, 0.24, p.y);
        p.y = B.sol(p.x, p.z, p.y);
      }
    }
    return p;
  };
  it('toutes les matières attendues, 500 000 triangles au plus, morceaux légers', () => {
    const G = glb('public/modeles/taverne/salle.glb');
    const noms = new Set(Object.keys(G.o).map((n) => n.split('~')[0]));
    expect([...noms].sort()).toEqual(['ardoise', 'bois', 'braise', 'dalle', 'fer', 'feuille', 'ombre', 'pierre', 'tissu', 'uni', 'verre']);
    expect(Object.values(G.o).reduce((s, m) => s + m.t, 0)).toBeLessThan(5e5);
  });
  it('la lumière calculée correspond au plan', () => {
    const [a, b, c] = PLAN.lueurs.noeuds;
    expect(lire('public/modeles/taverne/lueurs.bin').length).toBe(a * b * c * 3 * 8);
  });
  it('on va du départ au comptoir, puis au feu', () => {
    let p = marcher({ x: -0.62, y: Y, z: -1.15 }, [[-1.2, -4.5], [-2.3, -8.7]]);
    expect([p.x, p.z].map((v) => +v.toFixed(0))).toEqual([-2, -9]);
    p = marcher(p, [[-3.9, -7.6], [-3.9, -5.2], [-6.75, -4.9]]);
    expect(p.x).toBeLessThan(-6.5);
  });
  it('l’escalier mène à la galerie, et le garde-corps retient', () => {
    const p = marcher({ x: -7.2, y: Y, z: -10.0 }, [[-8.3, -10.4], [-12.9, -11.4], [-13.5, -11.6]]);
    expect(p.y).toBeCloseTo(S.galerie, 1);
    marcher(p, [[-13.5, -12.55], [-6, -12.1], [-3.6, -10.5], [2.6, -10.5]]);
    expect(p.y).toBeCloseTo(S.galerie, 1);
    expect(p.x).toBeGreaterThan(2.3); // toute la galerie se parcourt
    marcher(p, [[2.6, -8]]);
    expect(p.y).toBeCloseTo(S.galerie, 1);
    expect(p.z).toBeLessThan(-10.1);
  });
  it('murs et comptoir arrêtent le joueur', () => {
    for (const [x, z] of [[-1, 6], [9, -5], [-3, -14]]) {
      const p = marcher({ x: -1.2, y: Y, z: -4.5 }, [[x, z]]);
      expect(p.x < S.x1 && p.z < S.z1 && p.z > S.z0, `${x} ${z}`).toBe(true);
    }
  });
  it('objets posés dans la salle, lanternes au-dessus des têtes', () => {
    for (const [nom, l] of Object.entries(PLAN.poses)) for (const [x, y, z] of l) {
      expect(x > S.xr && x < S.x1 && z > S.z0 && z < S.z1 && y < sousToit(z) + 0.4, `${nom} ${x} ${y} ${z}`).toBe(true);
    }
    for (const [x, y, z] of PLAN.poses.lanterne) expect(y - 0.48 - B.sol(x, z, y > 5 + Y ? S.galerie + 0.1 : Y), `${x} ${z}`).toBeGreaterThan(0.65); // celles qui sont basses pendent au-dessus d'un meuble ou contre un mur
  });
  it('de l’allée au comptoir : la porte fermée arrête, ouverte elle laisse passer', () => {
    const pas = (b) => {
      const p = { x: DEPART.x, y: 0, z: DEPART.z };
      for (let i = 0; i < 800; i++) {
        p.z -= 0.05;
        b.pousser(p, 0.24, p.y);
        p.y = b.sol(p.x, p.z, p.y);
        if (p.z < -7.5) break;
      }
      return p;
    };
    const [dehors, dedans] = [pas(F), pas(B)];
    expect(dehors.z).toBeGreaterThan(S.z1 - 0.1);
    expect(dehors.z).toBeLessThan(RUE + 0.6);
    expect(dedans.z).toBeLessThan(-7);
    expect(dedans.y).toBeCloseTo(SOL, 2);
    expect(Math.abs(dedans.x - PORTE.x)).toBeLessThan(0.3);
  });
  it('la caméra reste dans la salle', () => {
    for (let i = 0; i < 64; i++) {
      const [a, h] = [(i / 64) * Math.PI * 2, 0.1 + (i % 5) * 0.25];
      const d = [Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)];
      const t = F.libre([-1.2, 0.4 + Y, -4.5], d, 20);
      expect(B.dedans(-1.2 + d[0] * t, 0.4 + Y + d[1] * t, -4.5 + d[2] * t), String(a)).toBe(true);
    }
  });
});

describe('la maison et le jardin', () => {
  const B = new BatisseTaverne();
  it('toutes les matières attendues, 420 000 triangles au plus', () => {
    const { o } = glb('public/modeles/taverne/dehors.glb');
    const noms = new Set(Object.keys(o).map((n) => n.split('~')[0]));
    expect([...noms].sort()).toEqual(['ardoise', 'blanc', 'bois', 'dalle', 'enduit', 'fer', 'feuille', 'nappe', 'peint', 'pierre', 'seuil-bois', 'seuil-fer', 'seuil-pierre', 'seuil-vitre', 'terre', 'toile', 'tuile', 'uni', 'vitre']);
    expect(Object.values(o).reduce((s, m) => s + m.t, 0)).toBeLessThan(4.2e5);
    // fer forgé : une pièce de chaque, répétée par le jeu
    const f = glb('public/modeles/taverne/dehors-bistrot.glb').o;
    expect(Object.keys(f).sort()).toEqual(['chaise_bistrot', 'coussin_bistrot', 'table_bistrot']);
    expect(Object.entries(f).reduce((s, [n, m]) => s + m.t * MAISON.poses[n].length, 0)).toBeLessThan(2.2e5);
    expect(MAISON.poses.table_bistrot.length).toBe(MAISON.tables.length);
  });
  it('chaque plante semée est modelée, légère, et le jardin tient son budget', () => {
    const { o } = glb('public/modeles/taverne/jardin.glb');
    let total = 0;
    for (const [nom, l] of Object.entries(MAISON.plantes)) {
      const m = o[`${nom}-feuille`];
      expect(m, nom).toBeTruthy();
      expect(m.t, nom).toBeLessThan(1500);
      total += m.t * l.length;
    }
    expect(total).toBeLessThan(1e6);
    expect(Object.keys(MAISON.plantes).filter((n) => !n.startsWith('pre_')).length).toBeGreaterThan(15);
  });
  it('aucune plante ni objet du jardin dans la salle, ni sur l’allée', () => {
    for (const [nom, l] of [...Object.entries(MAISON.plantes), ...Object.entries(MAISON.poses)]) for (const [x, y, z] of l) {
      expect(B.dedans(x, y, z), `${nom} ${x} ${z}`).toBe(false);
      if (z > RUE + 2.6 && y < 1.2) expect(Math.abs(x - PORTE.x), `${nom} ${x} ${z}`).toBeGreaterThan(1.6);
    }
  });
  it('les pieds au sol : rien ne flotte dans le pré', () => {
    for (const [nom, l] of Object.entries(MAISON.plantes)) if (nom.startsWith('pre_')) for (const [, y] of l) expect(Math.abs(y), nom).toBeLessThan(0.1);
  });
  it('dehors, l’œil passe sous le porche et ne traverse pas la façade', () => {
    const t = B.libre([5, 1.6, 12], [0, 0, -1], 30);
    expect(12 - t).toBeGreaterThan(RUE - 0.1);
  });
});

describe('les habitants', () => {
  const B = new BatisseTaverne();
  // un corps debout (rayon r) est-il libre ?
  const libre = (x, z, r, y) => !B.solides.some((b) => b.y1 > y + 0.5 && b.y0 < y + 1.5 && Math.hypot(x - Math.min(b.x1, Math.max(b.x0, x)), z - Math.min(b.z1, Math.max(b.z0, z))) < r);
  it('Guilhem et Barnabé discutent dehors, hors des massifs et des pots', () => {
    for (const p of PLACES) {
      expect(p.z).toBeGreaterThan(RUE + 1);
      expect(libre(p.x, p.z, 0.3, 0)).toBe(true);
    }
  });
  it('clients assis dans la salle, chacun à une place à lui', () => {
    const places = [...TABOURETS.filter((t) => t.client).map((t) => [t.x, t.z]), ...TABLES.flatMap((t) => t.chaises.filter((c) => c.client).map((c) => [t.x + Math.sin(c.a) * t.place, t.z + Math.cos(c.a) * t.place])), [ECHECS.x, ECHECS.z]];
    places.forEach(([x, z], i) => {
      expect(B.dedans(x, SOL + 1, z), `${x} ${z}`).toBe(true);
      for (const [a, b] of places.slice(i + 1)) expect(Math.hypot(x - a, z - b), `${x} ${z}`).toBeGreaterThan(0.6);
    });
    for (const t of TABLES.filter((q) => q.debout)) for (const c of t.chaises) expect(libre(t.x + Math.sin(c.a) * t.place, t.z + Math.cos(c.a) * t.place, 0.12, SOL), String(c.a)).toBe(true);
  });
  it('on circule encore entre eux, de la porte au comptoir', () => {
    const plein = new BatisseTaverne([...volumes(), ...volumesHabitants()]);
    const p = { x: PORTE.x, y: SOL, z: -0.4 };
    for (let i = 0; i < 400 && p.z > -7.4; i++) {
      p.z -= 0.05;
      plein.pousser(p, 0.24, p.y);
    }
    expect(p.z).toBeLessThan(-7.3);
  });
});

describe('les terrasses', () => {
  const maison = new BatisseTaverne([...volumes(), volumePorte()]);
  const plein = new BatisseTaverne([...volumes(), volumePorte(), ...volumesHabitants()]);
  const marcher = (points) => {
    const p = { x: PORTE.x, y: 0, z: 12 };
    for (const [x, z] of points) {
      for (let i = 0; i < 900 && Math.hypot(x - p.x, z - p.z) > 0.12; i++) {
        const d = Math.hypot(x - p.x, z - p.z);
        p.x += ((x - p.x) / d) * 0.05;
        p.z += ((z - p.z) / d) * 0.05;
        plein.pousser(p, 0.24, p.y);
        p.y = plein.sol(p.x, p.z, p.y);
      }
      expect(Math.hypot(x - p.x, z - p.z), `arrêté en ${p.x.toFixed(2)} ${p.z.toFixed(2)} avant ${x} ${z}`).toBeLessThan(0.13);
    }
    return p;
  };
  it('de l’allée, on monte à pied sur les deux terrasses et on en fait le tour', () => {
    expect(marcher([[-1.2, 6.8], [5, 6.7], [7.2, 6.4], [7.2, 3.4], [6.8, 0.2], [6.8, -7.8]]).y).toBeCloseTo(SOL, 2);
    expect(marcher([[-2, 6.8], [-8, 6.7], [-13, 6.4], [-13.1, 3.4], [-13.8, 1], [-13.7, -4]]).y).toBeCloseTo(SOL, 2);
  });
  it('chacun assis à sa place, sur la terrasse, hors des poteaux ; la serveuse a la voie libre', () => {
    const places = TERRASSES.filter((t) => t.y === undefined).flatMap((t) => t.gens.map((a) => siege(t, a)));
    expect(places.length).toBeGreaterThanOrEqual(12);
    [...places, ...GUETTEURS].forEach((p, i, l) => {
      expect(maison.sol(p.x, p.z, SOL), `${p.x} ${p.z}`).toBeCloseTo(SOL, 2);
      expect(maison.dedans(p.x, SOL + 1, p.z)).toBe(false);
      for (const q of l.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z), `${p.x} ${p.z}`).toBeGreaterThan(0.6);
    });
    let ici = SERVICE.at(-1);
    for (const e of SERVICE) for (const [x, z] of [...e.par, [e.x, e.z]]) {
      const [ax, az] = Array.isArray(ici) ? ici : [ici.x, ici.z];
      for (let k = 0; k <= 20; k++) expect(plein.mur(ax + ((x - ax) * k) / 20, az + ((z - az) * k) / 20, 0.18, SOL), `serveuse ${x} ${z}`).toBe(null);
      ici = [x, z];
    }
  });
  it('devant, six tables à l’italienne : chacun a sa place au sol, et l’on passe entre elles', () => {
    expect(MAISON.tables.length).toBe(6);
    const assis = TERRASSES.filter((t) => t.y === 0).flatMap((t) => t.gens.map((a) => siege(t, a)));
    expect(assis.length).toBe(6);
    for (const p of assis) expect(maison.sol(p.x, p.z, 0), `${p.x} ${p.z}`).toBeCloseTo(0, 2);
    for (const t of MAISON.tables) {
      expect(Math.abs(t.x - PORTE.x), 'l’allée reste libre').toBeGreaterThan(3);
      expect(t.z, 'le chemin des terrasses aussi').toBeGreaterThan(8.8);
      expect(maison.dedans(t.x, 1, t.z)).toBe(false);
    }
    marcher([[-1.6, 10.7], [-5.3, 10.7], [-8.3, 10.6], [-10.6, 10.2], [-10.6, 7.6]]);
    marcher([[-1.6, 11.4], [2.2, 11.5], [4.9, 11.2], [6.8, 9.6], [7.6, 7.4]]);
  });
  it('la palissade reste presque nue', () => {
    const pres = Object.values(MAISON.plantes).flat().filter(([, , z]) => Math.abs(z - 19.5) < 2.2);
    expect(pres.length).toBeLessThanOrEqual(8);
  });
});

describe('sans ?taverne', () => {
  it('seulement avec ?taverne ; le bar d’essai ne connaît pas la taverne', () => {
    expect(lire('monde-blanc.html').toString()).toMatch(/has\('taverne'\)\) import\('\/src\/essais\/taverne\/main\.js'\);\s+else import\('\/src\/essais\/bar\/main\.js'\)/);
    expect(lire('src/essais/bar/main.js').toString()).not.toMatch(/taverne/i);
  });
});
