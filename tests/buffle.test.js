// Le guerrier buffle : son fichier, ses pas, ses décisions, son corps. Les règles d'équité et les duels simulés sont dans
// buffle-duel.test.js.
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { modele, nouveauBuffle } from './aides/duel.js';
import { Cerveau, BUFFLE } from '../src/entities/buffle/cerveau.js';
import { COMBOS, NOMS, TECHNIQUES, TENUE, MENACE, CANAUX, enCanaux } from '../src/entities/buffle/gestes.js';
import { Foulee, appui } from '../src/entities/buffle/foulee.js';
import { Courbe, rejoindre } from '../src/entities/combat/courbes.js';
import { Habitudes, graine, preparer } from '../src/entities/combat/decision.js';
import { BUFFLE_CAMP, DEPART } from '../src/world/depart.js';
import { obstacleAt } from '../src/world/navigation.js';

const GLB = path.resolve('public/modeles/buffle.glb');
const DT = 1 / 60;

function json() {
  const b = fs.readFileSync(GLB);
  return { poids: b.length, json: JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) };
}

describe('buffle : fichier', () => {
  const { json: j, poids } = json();
  const tri = (n) => j.accessors[j.meshes[j.nodes.find((o) => o.name === n).mesh].primitives[0].indices].count / 3;
  it('porte ses quatre maillages, dans le budget', () => {
    expect(j.nodes.filter((n) => n.mesh != null).map((n) => n.name).sort()).toEqual(['buffle_corps', 'buffle_cri', 'buffle_loin', 'buffle_tete']);
    expect(tri('buffle_corps') + tri('buffle_tete')).toBeLessThan(125000);
    expect(tri('buffle_loin')).toBeLessThan(20000);
    expect(poids).toBeLessThan(14e6);
    expect(j.skins[0].joints.length).toBe(31);
  });
});

describe('buffle : pas', () => {
  it('un pied posé ne glisse jamais, en marche comme en course', () => {
    for (const v of [1.35, 5.7, 11]) {
      const F = new Foulee(() => 0);
      F.poser(0, 0, 0);
      let z = 0;
      let pas = 0;
      for (let i = 0; i < 400; i++) {
        const avant = { D: { ...F.pieds.D }, G: { ...F.pieds.G } };
        z += v * DT;
        F.avancer(DT, 0, z, 0, 0, v);
        for (const c of ['D', 'G']) if (!avant[c].vol && !F.pieds[c].vol) expect(F.pieds[c].z).toBe(avant[c].z);
        pas += F.evenements.splice(0).length;
        if (i > 100) for (const c of ['D', 'G']) expect(Math.abs(F.pieds[c].z - z)).toBeLessThan(0.5 * appui(v) * (1.35 + 0.42 * v) + 0.6);
      }
      expect(pas).toBeGreaterThan(6);
    }
  });
});

describe('buffle : courbes', () => {
  const pose = enCanaux(MENACE);
  const nul = Object.fromEntries(NOMS.map((n) => [n, 0]));
  it('position et vitesse se suivent sans saut, dans chaque technique et à chaque enchaînement', () => {
    const C = new Courbe(CANAUX);
    const h = 1 / 1000;
    const [p0, v0, p1, v1] = [{}, {}, {}, {}];
    for (const [nom, T] of Object.entries(TECHNIQUES)) {
      for (const [depart, elan] of [[pose, nul], [enCanaux(TENUE), Object.fromEntries(NOMS.map((n) => [n, CANAUX[n].vMax * 0.3]))]]) {
        const g = preparer(nom, T);
        C.partir(T.cles, depart, elan, MENACE, g.instant);
        C.lire(0, p0, v0);
        for (const n of NOMS) expect(Math.abs(p0[n] - depart[n]), `${nom} ${n} au départ`).toBeLessThan(1e-6);
        const chocs = T.cles.filter((c) => c[2] === 'choc').map((c) => g.instant(c[0]));
        let pire = 0;
        let ou = '';
        for (let t = h; t < g.fin; t += h) {
          C.lire(t, p1, v1);
          const libre = !chocs.some((c) => Math.abs(c - t) < 0.12); // au choc, l'arrêt net est voulu
          for (const n of NOMS) {
            // la position avance de ce que dit la vitesse
            const e = libre ? Math.abs(p1[n] - p0[n] - ((v0[n] + v1[n]) / 2) * h) : 0;
            if (e > pire) {
              pire = e;
              ou = `${nom} ${n} à ${t.toFixed(3)}`;
            }
            p0[n] = p1[n];
            v0[n] = v1[n];
          }
        }
        expect(pire, ou).toBeLessThan(2e-3);
      }
    }
  });
  it('chaque combo composé ne lie que des coups faits pour se suivre, et finit sur un grand coup', () => {
    for (const { nom, coups, phase = 1 } of COMBOS) {
      expect(coups.length, nom).toBeGreaterThan(3);
      for (let i = 1; i < coups.length; i++) {
        const s = TECHNIQUES[coups[i - 1]].suites?.find((q) => q.nom === coups[i]);
        expect(s, `${nom} : ${coups[i - 1]} puis ${coups[i]}`).toBeTruthy();
        expect(Math.max(s.phase || 1, TECHNIQUES[coups[i]].phase || 1), nom).toBeLessThanOrEqual(phase);
      }
    }
  });
  it('un geste coupé rend la main sans à-coup, et sans rebond', () => {
    const p = { a: 1 };
    const v = { a: 3 };
    let avant = 1;
    for (let i = 0; i < 180; i++) {
      rejoindre(p, v, { a: 0 }, ['a'], 7, DT);
      expect(Math.abs(p.a - avant)).toBeLessThan(3.2 * DT + 0.02);
      expect(p.a).toBeGreaterThan(-1e-6);
      avant = p.a;
    }
    expect(p.a).toBeLessThan(0.01);
  });
});

describe('buffle : mémoire', () => {
  it('voit avec un temps de réaction humain, et retient les esquives trop tôt', () => {
    const H = new Habitudes();
    let t = 0;
    while (H.etat !== 'garde') {
      H.voir(DT, 'garde', 0, null);
      t += DT;
    }
    expect(t).toBeGreaterThan(0.25);
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < 30; i++) H.voir(DT, 'esquive', 0, 0.6);
      for (let i = 0; i < 30; i++) H.voir(DT, 'libre', 0, null);
    }
    expect(H.tot).toBeGreaterThan(0.8);
  });
});

describe('buffle : décisions', () => {
  const vu = (o) => ({ x: 0, z: 0, cap: 0, d: 10, ang: 0, dy: 0, touchable: true, libre: true, mur: false, etat: 'libre', recul: 0, ...o });
  let C;
  beforeEach(() => {
    C = new Cerveau({ x: 0, z: 0, hasard: graine(3) });
  });
  const jusqua = (o, cond, max = 20) => {
    for (let t = 0; t < max; t += DT) {
      const r = C.penser(vu(o), DT);
      if (cond(r)) return t;
    }
    return null;
  };

  it('garde son camp, puis crie avant de se battre', () => {
    expect(jusqua({ d: 60 }, () => C.etat !== 'garde', 5)).toBe(null);
    expect(jusqua({ d: 15 }, (r) => r.faits.includes('cri'))).not.toBe(null);
    expect(jusqua({ d: 15 }, () => C.etat === 'combat')).toBeGreaterThan(1.4);
  });
  it('ne voit pas dans son dos, mais entend tout près', () => {
    C.penser(vu({ d: 15, ang: 3 }), DT);
    expect(C.etat).toBe('garde');
    C.penser(vu({ d: 6, ang: 3 }), DT);
    expect(C.etat).toBe('geste');
  });
  it('une charge dans un mur le sonne', () => {
    C.etat = 'charge';
    C.chargeS = 0.4;
    C.penser(vu({ d: 8, mur: true }), DT);
    expect(C.geste.nom).toBe('chancelle');
  });
  it('change de visage à mi-vie : aucun coup ne saute ce moment, et il y est presque intouchable', () => {
    C.etat = 'combat';
    C.pv = BUFFLE.pv / 2 + 1;
    expect(C.recevoir(5)).toBe('rage');
    expect(C.pv).toBe(BUFFLE.pv / 2);
    expect(C.phase).toBe(2);
    C.recevoir(1);
    expect(C.pv).toBeGreaterThan(BUFFLE.pv / 2 - 0.5);
  });
  it('sa posture cède sous les coups répétés, et il est alors à découvert', () => {
    C.etat = 'combat';
    C.phase = 2;
    const r = [];
    for (let i = 0; i < 30 && r.at(-1) !== 'rompu'; i++) r.push(C.recevoir(4));
    expect(r.at(-1)).toBe('rompu');
    expect(r.length).toBeLessThan(8);
    const t = C.geste.fin;
    expect(t).toBeGreaterThan(2);
    const avant = C.pv;
    C.recevoir(1);
    expect(avant - C.pv).toBe(BUFFLE.rompuDegats);
  });
  it('un coup lourd tient bon sous les petits coups, et cela se voit', () => {
    C.etat = 'combat';
    C.lancer('fend', []);
    expect(C.recevoir(1)).toBe('tient');
    C.lancer('fauche', []);
    expect(C.recevoir(1)).toBe('touche');
  });
  it('meurt, puis revient quand on est loin', () => {
    C.etat = 'combat';
    C.phase = 2;
    C.pv = 1;
    expect(C.recevoir(1)).toBe('mort');
    expect(C.recevoir(1)).toBe(null);
    expect(jusqua({ d: 10 }, () => C.etat !== 'mort', BUFFLE.revient + 5)).toBe(null);
    C.penser(vu({ d: 90 }), DT);
    expect(C.etat).toBe('garde');
    expect(C.pv).toBe(BUFFLE.pv);
    expect(C.phase).toBe(1);
  });
  it('renonce quand le joueur est hors d’atteinte', () => {
    C.etat = 'combat';
    const t = jusqua({ touchable: false }, () => C.etat !== 'combat');
    expect(C.etat).toBe('retour');
    expect(t).toBeGreaterThan(BUFFLE.patience - 0.1);
  });
  it('ne frappe pas un joueur à terre ; debout, celui-ci voit le coup s’armer avant qu’il ne porte', () => {
    C.etat = 'combat';
    expect(jusqua({ d: 2.6, touchable: false }, () => C.etat === 'geste', 3)).toBe(null);
    const part = jusqua({ d: 2.6 }, () => C.etat === 'geste' && !!C.geste.actif);
    expect(part + C.geste.actif[0] - C.geste.t).toBeGreaterThan(BUFFLE.elanMin[0]);
  });
});

describe('buffle : dans le monde', () => {
  let B;
  beforeAll(async () => {
    B = nouveauBuffle(await modele());
  });
  beforeEach(() => {
    B.poser({ x: 0, z: 0, rot: 0, rayon: 5 }, () => 0);
    B.evenements.length = 0;
  });

  it('ses os et sa lame restent des nombres finis, et son fer ne saute jamais, pendant chaque geste', () => {
    const o = [0, 0, 0];
    const vus = {}; // les gestes de côté : une fois par sens
    for (const n of [...Object.keys(TECHNIQUES), 'roue', 'ecart']) {
      B.revenir();
      B.cerveau.sensTour = (vus[n] = -(vus[n] || -1));
      B.cerveau.etat = 'combat';
      B.cerveau.repit = 99;
      const j = { x: 0, y: 0, z: 3 };
      for (let i = 0; i < 30; i++) B.update(j, DT, true);
      B.cerveau.lancer(n, []);
      B.cerveau.geste.a = B.cerveau.geste.aFeinte = undefined;
      let avant = null;
      let vAvant = null;
      while (B.cerveau.geste?.nom === n) {
        B.update(j, DT, false);
        for (const os of Object.values(B.os)) expect(Number.isFinite(os.quaternion.x + os.quaternion.w), n).toBe(true);
        if (B.gel > 0 || !B.lame) continue;
        const p = B.lame.pointe;
        if (avant) {
          // l'élan monte et descend par degrés ; seul le sol l'arrête net
          const v = Math.hypot(p[0] - avant[0], p[1] - avant[1], p[2] - avant[2]) / DT;
          expect(v, n).toBeLessThan(85);
          if (vAvant !== null) expect(v - vAvant, `${n} à ${B.cerveau.geste?.t.toFixed(2)}`).toBeLessThan(16);
          vAvant = v;
        }
        avant = [...p];
      }
      B.partie('main', o);
      expect(o.every(Number.isFinite)).toBe(true);
    }
  });
  it('en marchant, ses pieds restent au sol', () => {
    B.cerveau.penser = () => ({ v: 1.35, dir: 0, cap: 0, tour: 3, faits: [] });
    for (let i = 0; i < 240; i++) B.update({ x: 0, y: 0, z: B.z + 20 }, DT, false);
    for (const c of ['D', 'G']) if (!B.foulee.pieds[c].vol) expect(B.P[`pied_${c}`].y).toBeLessThan(B.repos[`pied_${c}`].p.y + 0.3);
    expect(B.z).toBeGreaterThan(4);
    delete B.cerveau.penser;
  });
  it('pendant un coup, un pied posé ne glisse pas', () => {
    for (const n of Object.keys(TECHNIQUES).filter((k) => TECHNIQUES[k].actif)) {
      B.revenir();
      B.cerveau.etat = 'combat';
      B.cerveau.repit = 99;
      const j = { x: 0, y: 0, z: 2.8 };
      for (let i = 0; i < 40; i++) B.update(j, DT, true);
      B.cerveau.lancer(n, []);
      B.cerveau.geste.a = B.cerveau.geste.aFeinte = undefined;
      const P = B.foulee.pieds;
      while (B.cerveau.geste?.nom === n) {
        const a = { D: [P.D.x, P.D.z, !!P.D.vol], G: [P.G.x, P.G.z, !!P.G.vol] };
        B.update(j, DT, false);
        for (const c of ['D', 'G']) if (!a[c][2] && !P[c].vol) expect(Math.hypot(P[c].x - a[c][0], P[c].z - a[c][1]), `${n} ${c}`).toBeLessThan(1e-6);
      }
    }
  });
  it('mort, il ne bloque plus le passage', () => {
    B.update({ x: 0, y: 0, z: 8 }, DT, false);
    expect(obstacleAt(B.x, B.z, 0.3, null, 0)).toBeTruthy();
    for (let i = 0; i < 60 && B.cerveau.etat !== 'mort'; i++) B.recevoir({ coup: 5 });
    for (let i = 0; i < 30; i++) B.update({ x: 0, y: 0, z: 8 }, DT, false);
    expect(B.evenements.some((e) => e.type === 'mort')).toBe(true);
    expect(obstacleAt(B.x, B.z, 0.3, null, 0)).toBeFalsy();
  });
});

describe('buffle : son camp', () => {
  it('ne surprend personne au départ', () => {
    expect(Math.hypot(BUFFLE_CAMP.x - DEPART.x, BUFFLE_CAMP.z - DEPART.z)).toBeGreaterThan(BUFFLE.vue + BUFFLE_CAMP.rayon + 20);
  });
});
