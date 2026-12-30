// Les bottes : ce que l'ennemi verrouillé permet avec les boutons de toujours (motor.js, « Bottes »)
import { beforeAll, describe, expect, it } from 'vitest';
import { Duel, modele, nouveauBuffle } from './aides/duel.js';

let buffle;
beforeAll(async () => {
  buffle = nouveauBuffle(await modele());
}, 60000);

// le verrou du jeu (gameplay/Verrou.js), refait pour le simulateur
function viser(D) {
  const { b, m, I } = D;
  I.vise = Math.atan2(b.x - m.x, b.z - m.z);
  I.viseCoup = D.d < 6;
  I.proie = { x: b.x, z: b.z, cap: b.cap, d: D.d, libre: b.ouvert };
}
// buffle au repos, joueur à d mètres ; ordre(D, t) règle les appuis
function jouer({ d = 2.2, ang = 0, duree = 1.4, calme = true }, ordre) {
  const D = new Duel(buffle, 3);
  const C = D.b.cerveau;
  D.placer(0, d);
  C.geste = null;
  C.etat = 'combat';
  C.repit = 99;
  for (let i = 0; i < 30; i++) D.fige();
  D.placer(Math.sin(ang) * d, Math.cos(ang) * d);
  const vus = [];
  for (let t = 0; t < duree; t += 1 / 60) {
    if (calme) C.repit = 99;
    D.I.mag = 0;
    D.I.guard = D.I.technique = false;
    viser(D);
    ordre(D, t);
    D.pas();
    if (calme) D.b.x = D.b.z = 0;
    if (vus.at(-1)?.etat !== D.m.state) vus.push({ etat: D.m.state, coup: D.m.coup, t, d: D.d });
  }
  return { D, vus, etats: vus.map((v) => v.etat) };
}
const vers = (D, a = 0) => {
  const c = D.I.vise + a;
  D.I.dirX = Math.sin(c);
  D.I.dirZ = Math.cos(c);
  D.I.mag = 1;
};

describe('glissade entre ses jambes', () => {
  const roule = (D, t) => t === 0 && (vers(D), (D.I.roll = true));
  it('de près et de face, la roulade vers lui passe dessous et ressort dans son dos, tournée vers lui', () => {
    for (const d of [1.2, 2.2, 3.1]) {
      const { D, etats } = jouer({ d, duree: 1 }, roule);
      expect(etats[0]).toBe('PASSE');
      expect(D.m.z).toBeLessThan(-1.2);
      expect(D.m.z).toBeGreaterThan(-1.9);
      expect(Math.abs(Math.sin((D.I.vise - D.m.heading) / 2))).toBeLessThan(0.1);
    }
  });
  it('de loin, de côté, ou sans prise, c’est la roulade de toujours', () => {
    expect(jouer({ d: 4.5, duree: 0.2 }, roule).etats[0]).toBe('ROLL');
    expect(jouer({ d: 2.2, ang: Math.PI / 2, duree: 0.2 }, roule).etats[0]).toBe('ROLL');
    expect(jouer({ d: 2.2, duree: 0.2 }, (D, t) => { D.I.proie = null; roule(D, t); }).etats[0]).toBe('ROLL');
  });
  it('épée appuyée en glissant : la remontée part d’elle-même, touche, et s’enchaîne', () => {
    const { D, vus } = jouer({ d: 2.2, duree: 2.2 }, (D, t) => { roule(D, t); if (t > 0.3) D.I.attack = true; });
    expect(vus[1]).toMatchObject({ etat: 'SLASH', coup: 6 });
    expect(D.portes[0].coup).toBe(4);
    expect(D.portes.length).toBeGreaterThanOrEqual(3);
  });
  it('dessous, aucun coup ne l’atteint ; ressorti, il est de nouveau vulnérable', () => {
    const D = [];
    jouer({ d: 2.2, duree: 0.7 }, (E, t) => { roule(E, t); if (E.m.state === 'PASSE') D.push([E.m.t / E.m.duree, E.m.invincible]); });
    expect(D.filter(([u]) => u > 0.1 && u < 0.55).every(([, i]) => i)).toBe(true);
    expect(D.filter(([u]) => u > 0.65).some(([, i]) => i)).toBe(false);
  });
});

describe('appui sur lui', () => {
  const saute = (D, t) => { D.I.guard = true; if (t === 0) { vers(D); D.I.jump = true; } };
  it('garde et saut vers lui : un pied sur son torse, un tour, et il retombe à portée', () => {
    const { D, vus, etats } = jouer({ d: 1.9, duree: 1.3 }, saute);
    expect(etats.slice(0, 2)).toEqual(['APPUI', 'GUARD']);
    expect(vus[1].d).toBeGreaterThan(1.4);
    expect(D.m.y).toBeCloseTo(0, 3);
  });
  it('épée en l’air : la lame s’abat et touche, de tout son poids', () => {
    const { D, etats } = jouer({ d: 1.9, duree: 1.3 }, (E, t) => { saute(E, t); if (t > 0.4) E.I.attack = true; });
    expect(etats.slice(0, 3)).toEqual(['APPUI', 'LEAP', 'SLAM']);
    expect(D.portes[0].coup).toBe(5);
  });
  it('s’il se dérobe, le pied ne trouve rien : simple saut', () => {
    const { etats } = jouer({ d: 1.9, duree: 0.6 }, (E, t) => { saute(E, t); if (t > 0.1) E.I.proie.d = 5; });
    expect(etats).toContain('FALL');
  });
});

describe('riposte', () => {
  it('épée pendant une esquive ou un salto : l’estoc revient sur lui dès les pieds au sol', () => {
    for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const { D, vus } = jouer({ d: 1.8, duree: 1.6 }, (E, t) => { E.I.guard = true; if (t === 0) { vers(E, a); E.I.jump = true; } if (t > 0.2 && t < 0.24) E.I.attack = true; });
      expect(vus[1], String(a)).toMatchObject({ etat: 'SLASH', coup: 7 });
      expect(D.portes[0]?.coup, String(a)).toBe(3);
    }
  });
});

describe('suites : carré, carré, triangle', () => {
  // appuis : [instant (s), 'c' carré ou 't' triangle], comme à la manette, sans toucher au stick
  const taper = (appuis) => {
    const reste = [...appuis];
    return (D, t) => {
      while (reste.length && t >= reste[0][0]) D.I[reste.shift()[1] === 'c' ? 'attack' : 'technique'] = true;
    };
  };
  const noms = (vus) => vus.map((v) => (v.etat === 'SLASH' ? v.coup : v.etat));
  // les coups d'un enchaînement se suivent sans changer d'état : on relève aussi le numéro
  const suite = (appuis, o = {}) => {
    const faits = [];
    let id = -1;
    const ordre = taper(appuis);
    const r = jouer({ d: 1.6, duree: 2.6, ...o }, (D, t) => {
      if (D.m.coupId !== id) {
        id = D.m.coupId;
        faits.push(D.m.state === 'SLASH' ? D.m.coup : D.m.state);
      }
      if (o.flanc) D.I.proie.cap = D.I.vise + Math.PI / 2; // il reste de profil
      ordre(D, t);
    });
    return { ...r, faits: faits.slice(1) };
  };
  it('□ □ △ : deux coups, puis la glissade entre ses jambes, à tout rythme ; □ enchaîne dans son dos', () => {
    for (const p of [0.12, 0.2, 0.3, 0.4]) {
      const { D, faits } = suite([[0, 'c'], [p, 'c'], [2 * p, 't'], [2 * p + 0.35, 'c']]);
      expect(faits.slice(0, 4), `un appui toutes les ${p} s`).toEqual([1, 2, 'PASSE', 6]);
      expect(D.m.z).toBeLessThan(-0.6);
    }
  });
  it('△ : estoc ; □ △ : balayage ; □ □ □ △ : appui, et la lame retombe seule', () => {
    expect(suite([[0, 't']], { d: 3.4 }).faits[0]).toBe(7);
    expect(suite([[0, 'c'], [0.25, 't'], [0.6, 'c']]).faits.slice(0, 3)).toEqual([1, 'DODGE', 7]);
    const { D, faits } = suite([[0, 'c'], [0.3, 'c'], [0.6, 'c'], [0.9, 't']]);
    expect(faits.slice(0, 5)).toEqual([1, 2, 3, 'APPUI', 'LEAP']);
    expect(D.portes.at(-1).coup).toBe(5);
  });
  it('de côté, la glissade devient le balayage : △ répond toujours ; sans ennemi, il ne fait rien', () => {
    expect(suite([[0, 'c'], [0.3, 'c'], [0.6, 't']], { flanc: true }).faits.slice(0, 3)).toEqual([1, 2, 'DODGE']);
    const { vus } = jouer({ d: 2.2, duree: 0.3 }, (D, t) => { D.I.proie = null; if (t === 0) D.I.technique = true; });
    expect(noms(vus)).toEqual(['IDLE']);
  });
});
