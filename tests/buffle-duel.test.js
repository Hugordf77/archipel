// Les règles d'équité du guerrier buffle, et des duels entiers contre des joueurs artificiels (aides/duel.js). Graines fixes :
// mêmes résultats à chaque lancement. Le tableau des coups et les chiffres visés sont dans docs/combat-buffle.md.
import { describe, it, expect, beforeAll } from 'vitest';
import { DT, Duel, REPONSES, VIE_JOUEUR, choc, essai, fenetre, jouerDuel, modele, nouveauBuffle } from './aides/duel.js';
import { BUFFLE } from '../src/entities/buffle/cerveau.js';
import { ATTAQUES, COMBOS, TECHNIQUES, ouverture } from '../src/entities/buffle/gestes.js';
import { A_TERRE } from '../src/entities/combat/adversaire.js';

const REACTION = 0.3; // s : ce qu'un joueur ordinaire met à voir et à appuyer
let B;
beforeAll(async () => {
  B = nouveauBuffle(await modele());
});
const angle = (nom) => (nom === 'volteD' ? -2.4 : TECHNIQUES[nom].dos ? 2.4 : 0);
// distances où chaque coup s'ouvre
const distances = (nom) => {
  const [a, b] = TECHNIQUES[nom].portee;
  return TECHNIQUES[nom].saute && a > 2.5 ? [5, 7.5] : [Math.max(1.2, a), (Math.max(1.2, a) + b) / 2];
};
// la plus courte préparation qu'un enchaînement donne à chaque coup
const vites = {};
for (const T of Object.values(TECHNIQUES)) for (const s of [...(T.suites || []), ...(T.feintes || [])]) vites[s.nom] = Math.min(vites[s.nom] ?? 1, s.vite ?? 1);

describe('équité', () => {
  it('chaque coup ouvert se voit venir plus longtemps qu’un temps de réaction ; un coup enchaîné garde de quoi appuyer', () => {
    for (const nom of ATTAQUES) {
      const T = TECHNIQUES[nom];
      if (!T.actif) continue;
      if (T.poids > 0) expect(T.actif[0], nom).toBeGreaterThan(REACTION + 0.15);
      expect(T.actif[0] * (vites[nom] ?? 1), `${nom} enchaîné`).toBeGreaterThan(REACTION);
      // et tel qu'il le joue vraiment, pressé, dans les deux phases
      const C = B.cerveau;
      for (const f of [1, 2]) for (const n of [0, 1]) {
        C.phase = f;
        C.schema.length = n;
        const { vite } = C.tempo(nom, T, { vite: n ? vites[nom] ?? 1 : 1 });
        expect(T.actif[0] * vite, `${nom} phase ${f} rang ${n}`).toBeGreaterThanOrEqual(BUFFLE.elanMin[n] - 1e-9);
      }
      C.phase = 1;
      C.schema.length = 0;
    }
  });

  it('chaque coup a une réponse avec les gestes actuels du joueur, au bon moment, même enchaîné au plus vite', () => {
    for (const nom of ATTAQUES) {
      if (!TECHNIQUES[nom].actif || TECHNIQUES[nom].lance) continue; // la hache lancée passe deux fois : essai suivant
      const ang = angle(nom);
      for (const vite of new Set([1, vites[nom] ?? 1]))
        for (const d of distances(nom)) {
          if (!choc(B, nom, d, { ang, vite })) continue;
          let large = 0;
          for (const r of nom === 'rase' ? ['saut', 'salto', 'droite', 'gauche'] : ['salto', 'droite', 'gauche']) if (large < 0.12) large = Math.max(large, fenetre(B, nom, d, r, { ang, vite })?.large || 0);
          expect(large, `${nom} à ${d.toFixed(1)} m, ×${vite}`).toBeGreaterThanOrEqual(0.12);
        }
    }
  }, 120000);

  it('la hache lancée passe deux fois, et chaque passage s’esquive', () => {
    // esquive du premier passage, puis du second ; rend le premier coup reçu
    const joue = (d, r1, t1, r2, t2) => {
      const D = new Duel(B, 7).epreuve('lance', d);
      while ((B.cerveau.geste || D.court) && D.t < 4 && !D.recus.length) {
        REPONSES[D.t < 1.4 ? r1 : r2](D, D.t, D.t < 1.4 ? t1 : t2);
        D.pas();
      }
      return D.recus[0];
    };
    for (const d of [5, 8, 12]) {
      const aller = choc(B, 'lance', d).t;
      for (const r1 of ['gauche', 'droite', 'salto']) {
        const retour = joue(d, r1, aller - 0.15, 'droite', 99);
        expect(retour?.t, `${r1} à ${d} m : le retour`).toBeGreaterThan(aller + 0.7);
        const large = Math.max(...['gauche', 'droite', 'salto'].map((r2) => {
          let n = 0;
          for (let t = retour.t - 0.4; t < retour.t; t += 1 / 40) if (!joue(d, r1, aller - 0.15, r2, t)) n++;
          return n / 40;
        }));
        expect(large, `retour après ${r1} à ${d} m`).toBeGreaterThanOrEqual(0.12);
      }
    }
  }, 30000);

  it('l’onde du séisme se saute, et laisse un creux entre la hache et elle', () => {
    expect(choc(B, 'seisme', 4)).toBe(null);
    expect(fenetre(B, 'seisme', 5.2, 'saut').large).toBeGreaterThan(0.15);
  });

  it('le ras de terre se saute', () => {
    expect(fenetre(B, 'rase', 3.6, 'saut').large).toBeGreaterThan(0.12);
  });

  it('la garde arrête la hache et la hampe ; elle amortit les coups qui écrasent ; la prise passe', () => {
    for (const nom of ['fauche', 'revers', 'manche', 'epaule']) expect(essai(B, nom, 1.9, 'garde', 0), nom).toBe(0);
    for (const nom of ['fend', 'cornes', 'moulinet']) {
      const d = nom === 'cornes' ? 1.6 : 2.6;
      const garde = essai(B, nom, d, 'garde', 0);
      expect(garde, nom).toBeGreaterThan(0);
      expect(garde, nom).toBeLessThan(choc(B, nom, d).degats);
    }
    expect(essai(B, 'empoigne', 2.2, 'garde', 0)).toBe(TECHNIQUES.empoigne.degats);
    // elle seule porte un signe
    expect(Object.keys(TECHNIQUES).filter((n) => TECHNIQUES[n].signe)).toEqual(['empoigne']);
  });

  it('rien ne touche hors de portée de la lame qu’on voit, ni dans son dos', () => {
    for (const nom of ['fauche', 'revers', 'fend', 'arrache', 'manche', 'epaule', 'cornes']) {
      expect(choc(B, nom, 6.5), `${nom} de loin`).toBe(null);
      // passé derrière lui une fois le coup engagé
      const D = new Duel(B, 7).epreuve(nom, 2.4);
      while (B.cerveau.geste.t < B.cerveau.geste.vise + DT) D.pas();
      D.placer(-Math.sin(B.cap) * 2.4 + B.x, -Math.cos(B.cap) * 2.4 + B.z);
      while (B.cerveau.geste) D.pas();
      expect(D.recus.length, `${nom} de dos`).toBe(0);
    }
  });

  it('passé l’engagement, il ne corrige plus sa visée', () => {
    for (const nom of ['fauche', 'fend', 'moulinet', 'empoigne']) {
      const D = new Duel(B, 7).epreuve(nom, 2.8);
      while (B.cerveau.geste.t < B.cerveau.geste.vise + 2 * DT) D.pas();
      D.placer(2.5, 0);
      D.pas();
      expect(B.cerveau.ordre.tour, nom).toBe(0);
    }
  });

  it('aucun coup ne tue à pleine vie, et un seul coup lourd ne coûte jamais la moitié', () => {
    for (const nom of ATTAQUES) if (TECHNIQUES[nom].degats) expect(TECHNIQUES[nom].degats, nom).toBeLessThan(VIE_JOUEUR / 2);
    expect(BUFFLE.chargeCoup.degats).toBeLessThan(VIE_JOUEUR / 2);
  });

  it('chaque coup laisse une ouverture s’il s’arrête là', () => {
    for (const nom of ATTAQUES) if (TECHNIQUES[nom].actif) expect(ouverture(nom), nom).toBeGreaterThan(0.4);
  });
});

describe('duels', () => {
  const R = {};
  const duels = (profil, n, o) => (R[profil] ||= Array.from({ length: n }, (_, i) => jouerDuel(B, profil, i + 1, { max: 180, ...o })));
  const moyenne = (l, f) => l.reduce((s, r) => s + f(r), 0) / l.length;

  // il ne souffle que vidé ou brisé (demande du 30/12/2026) : l'expert y laisse la moitié de sa vie, et tombe parfois
  it('l’expert gagne le plus souvent, mais il en sort éprouvé', () => {
    const l = duels('expert', 20);
    expect(l.filter((r) => r.gagne).length).toBeGreaterThanOrEqual(15);
    expect(moyenne(l, (r) => r.perdus)).toBeGreaterThan(3);
    expect(moyenne(l, (r) => r.perdus)).toBeLessThan(6.5);
    expect(l.some((r) => r.perdus <= 1)).toBe(true);
    expect(moyenne(l, (r) => r.duree)).toBeGreaterThan(35);
    expect(moyenne(l, (r) => r.duree)).toBeLessThan(110);
    const n = moyenne(l, (r) => r.rompus);
    expect(n).toBeGreaterThan(0.8);
    expect(n).toBeLessThan(3);
  }, 120000);

  it('le combat montre tout le répertoire, les deux phases, et ne se répète pas', () => {
    const l = duels('expert', 20);
    const vues = new Set([...l, ...duels('hatif', 30), ...duels('garde', 12), ...duels('immobile', 3)].flatMap((r) => [...r.techniques]));
    for (const nom of ATTAQUES) if (TECHNIQUES[nom].actif) expect(vues.has(nom), nom).toBe(true);
    expect(moyenne(l, (r) => r.techniques.size)).toBeGreaterThan(7);
    for (const r of l) {
      expect(Math.max(...r.suites.map((s) => s.rang))).toBeLessThanOrEqual(BUFFLE.longueur[1] + 1);
      // deux séquences de suite ne s'ouvrent jamais pareil
      const ouvre = r.suites.filter((s) => s.rang === 1 && TECHNIQUES[s.nom].actif).map((s) => TECHNIQUES[s.nom].alias || s.nom);
      for (let i = 1; i < ouvre.length; i++) if (ouvre[i] === ouvre[i - 1]) r.pareil = (r.pareil || 0) + 1;
    }
    expect(moyenne(l, (r) => r.pareil || 0)).toBeLessThan(0.5);
  }, 120000);

  it('il joue ses combos composés jusqu’au bout, et n’enchaîne jamais deux coups qui ne vont pas ensemble', () => {
    const l = duels('expert', 20);
    let entiers = 0;
    for (const r of l) {
      const noms = r.suites.map((s) => s.nom);
      for (const { coups } of COMBOS) for (let i = 0; i + coups.length <= noms.length; i++) if (coups.every((c, k) => noms[i + k] === c)) entiers++;
    }
    expect(entiers).toBeGreaterThan(5);
    const C = B.cerveau.constructor.prototype; // chaque duel lui refait un cerveau
    const vrai = C.poursuivre;
    let mal = '';
    C.poursuivre = function (vu, faits) {
      const avant = this.geste.nom;
      const ok = vrai.call(this, vu, faits);
      if (ok && !TECHNIQUES[avant].suites.some((s) => s.nom === this.geste.nom)) mal ||= `${avant} puis ${this.geste.nom}`;
      return ok;
    };
    for (let i = 1; i < 7; i++) jouerDuel(B, 'expert', 200 + i, { max: 90 });
    C.poursuivre = vrai;
    expect(mal).toBe('');
  }, 120000);

  it('esquiver trop tôt ou frapper sans regarder ne suffit pas ; fuir reste possible', () => {
    // un quart des duels au plus ; 30 duels, car 12 donnaient de 2 à 5 victoires selon la graine
    expect(duels('hatif', 30).filter((r) => r.gagne).length).toBeLessThanOrEqual(7);
    expect(duels('immobile', 3).some((r) => r.gagne)).toBe(false);
    expect(moyenne(duels('immobile', 3), (r) => r.recus.length)).toBeGreaterThan(2.5);
    expect(moyenne(duels('fuyard', 3), (r) => r.perdus)).toBeLessThan(2);
  }, 120000);

  it('un joueur à terre n’est jamais touché, et a le temps de se relever', () => {
    for (const profil of ['immobile', 'hatif'])
      for (const r of duels(profil, profil === 'hatif' ? 30 : 3))
        for (let i = 1; i < r.recus.length; i++) {
          expect(A_TERRE.has(r.recus[i].etat)).toBe(false);
          // couché, il a le temps de se relever ; resté debout (blessé), il peut déjà esquiver le coup suivant
          expect(r.recus[i].t - r.recus[i - 1].t, `${profil} ${r.recus[i].nom}`).toBeGreaterThan(r.recus[i - 1].debout ? 0.45 : 1.5);
        }
  }, 120000);
});
