// Répliques de l'enfant face au golem : choix, délais, moments du combat, fichiers de voix.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { ChoixRepliques, SILENCE, TABLE } from '../src/gameplay/repliques.js';
import { MOMENTS, VoixEnfant } from '../src/gameplay/VoixEnfant.js';
import { VOIX_PLACE, ecouteVoix } from '../src/audio/voixPlace.js';
import VOIX from '../src/gameplay/voixEnfant.json';
import { VISAGES, VisageVivant } from '../src/entities/character/expressions.js';

const LIGNES = Object.values(TABLE).flatMap((e) => e.lignes);
const DT = 1 / 60;

describe('voix de l’enfant : textes et fichiers', () => {
  it('chaque réplique a ses deux textes, sa voix, son mouvement de bouche et une humeur connue', () => {
    expect(new Set(LIGNES.map((l) => l.id)).size).toBe(LIGNES.length);
    expect(Object.keys(VOIX).sort()).toEqual(LIGNES.map((l) => l.id).sort());
    for (const l of LIGNES) {
      expect(l.ja, l.id).toMatch(/[぀-ヿ]/);
      expect(l.dit, l.id).toMatch(/^[\u30a0-\u30ff'/、_？]+$/);
      expect(fs.readFileSync('scripts/audio/voix-enfant.py', 'utf8'), l.id).toContain(`'${l.jeu}': dict(`);
      expect(l.fr.length, l.id).toBeGreaterThan(3);
      expect(VISAGES[l.humeur], l.id).toBeTruthy();
      expect(fs.existsSync(`public/audio/voix/${l.id}.m4a`), l.id).toBe(true);
      expect(VOIX[l.id].bouche).toMatch(/^\d+$/);
      expect(Math.abs(VOIX[l.id].bouche.length / 20 - VOIX[l.id].duree)).toBeLessThan(0.06);
    }
  });

  it('le crédit de la voix, exigé par sa licence, est dans les réglages', () => {
    expect(fs.readFileSync('src/ui/settingsPanel.js', 'utf8')).toContain('VOICEVOX:白上虎太郎');
  });

  it('l’avertissement tient avant l’impact (1,6 s)', () => {
    for (const l of TABLE.arme.lignes) expect(VOIX[l.id].duree).toBeLessThan(1.2);
  });
});

describe('voix de l’enfant : choix et délais', () => {
  const durees = Object.fromEntries(LIGNES.map((l) => [l.id, 1]));

  it('jamais deux à la fois, un silence entre deux, le même événement se repose', () => {
    const c = new ChoixRepliques(durees);
    expect(c.demander('decouverte', 0)).toBeTruthy();
    expect(c.demander('pierre', 0.5)).toBeNull();
    expect(c.demander('pierre', 1 + SILENCE - 0.1)).toBeNull();
    expect(c.demander('pierre', 1 + SILENCE + 0.1)).toBeTruthy();
    expect(c.demander('pierre', 10)).toBeNull();
    expect(c.demander('pierre', 30)).toBeTruthy();
    expect(c.demander('inconnu', 100)).toBeNull();
  });

  it('un avertissement n’attend pas le silence ; seul un coup reçu coupe la parole', () => {
    const c = new ChoixRepliques(durees);
    c.demander('decouverte', 0);
    expect(c.demander('arme', 0.5)).toBeNull();
    expect(c.demander('arme', 1.3)).toBeTruthy();
    expect(c.demander('touche', 1.5).evenement).toBe('touche');
    expect(c.a(2).evenement).toBe('touche');
    expect(c.demander('touche', 2)).toBeNull();
  });

  it('ne redit jamais la même variante deux fois de suite', () => {
    const c = new ChoixRepliques(durees);
    let avant = null;
    for (let t = 0; t < 4000; t += 200) {
      const { id } = c.demander('decouverte', t).ligne;
      expect(id).not.toBe(avant);
      avant = id;
    }
  });
});

describe('voix de l’enfant : en jeu', () => {
  const jeu = (d = 30) => {
    const dits = [];
    const g = {
      dits,
      vie: { active: true, ko: false },
      player: { pos: { x: d, y: 0, z: 0 }, loco: { state: 'IDLE' } },
      golem: { charge: true, revers: null, obstacles: [{ x: 0, z: 0, r: 2 }], objet: { position: { x: 0, y: 0, z: 0 } } },
      audio: { ready: true, voixEnCours: null, parler: (id) => dits.push(id.replace(/\d$/, '')), taire() {} },
      ui: { sousTitre: { texte: null, montrer(l) { this.texte = l.fr; }, cacher() { this.texte = null; } } },
    };
    g.voix = new VoixEnfant(g);
    g.passer = (s) => { for (let t = 0; t < s; t += DT) g.voix.update(DT); };
    return g;
  };

  it('se tait de loin, s’étonne en approchant, hésite s’il reste là, sans radoter', () => {
    const g = jeu(80);
    g.passer(10);
    expect(g.dits).toEqual([]);
    g.player.pos.x = 30;
    g.passer(MOMENTS.regarde + 0.2);
    expect(g.dits).toEqual(['decouverte']);
    expect(g.ui.sousTitre.texte).toBeTruthy();
    g.player.pos.x = 18;
    g.passer(20);
    expect(g.dits).toEqual(['decouverte', 'hesitation']);
    expect(g.ui.sousTitre.texte).toBeNull();
    g.passer(60);
    expect(g.dits.length).toBe(3);
  });

  it('affiche le sous-titre même sans son', () => {
    const g = jeu(30);
    g.audio = null;
    g.passer(3);
    expect(g.ui.sousTitre.texte).toBeTruthy();
  });

  it('prévient, puis respire s’il a évité le bras', () => {
    const g = jeu(10);
    g.voix.golem({ type: 'arme' });
    g.passer(1.37);
    g.voix.golem({ type: 'siffle' });
    g.passer(2.5);
    expect(g.dits).toEqual(['arme', 'esquive']);
  });

  it('touché : se tait pendant l’envol, se plaint une seule fois au sol', () => {
    const g = jeu(10);
    g.voix.golem({ type: 'arme' });
    g.passer(1.37);
    g.voix.golem({ type: 'siffle' });
    g.passer(0.24);
    g.voix.golem({ type: 'touche' }, true);
    expect(g.ui.sousTitre.texte).toBeNull();
    g.player.loco.state = 'TRIP';
    g.player.pos.x = 60;
    g.passer(3);
    expect(g.dits).toEqual(['arme']);
    g.player.loco.state = 'FALLEN';
    g.passer(4);
    expect(g.dits).toEqual(['arme', 'touche']);
  });

  it('l’épée sur la pierre : attend la fin du cri pour le dire', () => {
    const g = jeu(3);
    g.voix.choix.dit.decouverte = { t: 0 };
    g.combat = { active: true, avant: { ok: true, pointe: [1.5, 1, 0] } };
    g.audio.voixEnCours = {};
    g.passer(0.3);
    g.combat.active = false;
    expect(g.dits).toEqual([]);
    g.audio.voixEnCours = null;
    g.passer(0.1);
    expect(g.dits).toEqual(['pierre']);
  });

  it('se tait en mode Création', () => {
    const g = jeu(30);
    g.vie.active = false;
    g.passer(20);
    expect(g.dits).toEqual([]);
  });
});

describe('voix de l’enfant : place dans le décor', () => {
  const devant = { x: 0, y: 0, z: -14 };

  it('de dos elle est voilée, de face elle est claire', () => {
    const face = ecouteVoix({ ...devant, dx: 0, dy: 0, dz: 1 });
    const dos = ecouteVoix({ ...devant, dx: 0, dy: 0, dz: -1 });
    expect(face.face).toBeCloseTo(1);
    expect(dos.face).toBeCloseTo(0);
    expect(dos.coupure).toBeLessThan(face.coupure * 0.6);
    expect(dos.coupure).toBeGreaterThan(5000); // on comprend toujours
  });

  it('de loin le lieu répond plus et les aigus se perdent ; une salle résonne davantage', () => {
    const pres = ecouteVoix({ x: 0, y: 0, z: -3 });
    const loin = ecouteVoix({ x: 0, y: 0, z: -60 });
    expect(loin.coupure).toBeLessThan(pres.coupure);
    expect(loin.echo).toBeCloseTo(VOIX_PLACE.echoLoin);
    expect(ecouteVoix(devant, true).echo).toBe(VOIX_PLACE.salle);
  });
});

describe('voix de l’enfant : bouche', () => {
  it('s’ouvre avec la voix et se referme quand il se tait', () => {
    const v = new VisageVivant(() => 0.5);
    const passer = (k) => {
      v.parler(k, 'pensif');
      for (let i = 0; i < 30; i++) v.update(DT, 'neutre', {});
      return v.etat.bas;
    };
    expect(passer(1)).toBeGreaterThan(0.01);
    expect(passer(0)).toBeLessThan(0.002);
    passer(1);
    expect(passer(null)).toBeLessThan(0.002);
  });
});
