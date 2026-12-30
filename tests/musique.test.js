// Musique du jeu : fichiers et crédits, choix du moment, fondus, reprise, fin de piste, fichiers manquants.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { AFFRONTE, LIEUX, MOMENTS, MusiqueJeu, PISTES, affronte, choisirMoment } from '../src/audio/musique.js';

describe('musique : fichiers et crédits', () => {
  it('chaque piste a son fichier, sert à un moment et est créditée', () => {
    const credits = fs.readFileSync('public/audio/CREDITS.md', 'utf8');
    const reglages = fs.readFileSync('src/ui/settingsPanel.js', 'utf8');
    const utiles = Object.values(MOMENTS).flatMap((m) => m.pistes);
    expect([...utiles].sort()).toEqual(Object.keys(PISTES).sort());
    for (const [id, p] of Object.entries(PISTES)) {
      expect(fs.existsSync(`public/audio/musique/${id}.m4a`), id).toBe(true);
      expect(credits, id).toContain(`\`${id}.m4a\``);
      if (!p.auteur) expect(credits, id).toContain(`'${p.titre}' by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au`);
      // crédits lus par le joueur (Options, Son)
      expect(reglages, id).toContain(p.titre.replace("'", '’'));
      expect(reglages, id).toContain(p.auteur || 'Scott Buckley');
    }
    expect(credits).toContain('"At Rest" Kevin MacLeod (incompetech.com)');
    expect(credits).toContain('Past Tense by Savfk - www.youtube.com/@savfkmusic');
  });

  it('l’ancienne musique n’est plus appelée', () => {
    expect(fs.readFileSync('src/audio/AudioEngine.js', 'utf8')).not.toContain('Illumoria');
  });
});

describe('musique : choix du moment', () => {
  it('le golem passe avant le vol, la mer, la nuit, le jour', () => {
    expect(choisirMoment({ golem: true, vol: true, mer: true, night: 1 })).toBe('golem');
    expect(choisirMoment({ vol: true, mer: true, night: 1 })).toBe('vol');
    expect(choisirMoment({ mer: true, night: 1 })).toBe('mer');
    expect(choisirMoment({ night: 1 })).toBe('nuit');
    expect(choisirMoment({})).toBe('jour');
  });

  it('au crépuscule, pas d’aller-retour entre jour et nuit', () => {
    expect(choisirMoment({ night: 0.5 }, 'jour')).toBe('jour');
    expect(choisirMoment({ night: 0.5 }, 'nuit')).toBe('nuit');
  });

  it('château, sapins, ruines, longue marche : le lieu choisit, puis l’heure', () => {
    expect(choisirMoment({ chateau: 200 })).toBe('chateau');
    expect(choisirMoment({ chateau: 200, night: 1 })).toBe('chateauNuit');
    expect(choisirMoment({ chateau: 200, apres: true })).toBe('chateau');
    expect(choisirMoment({ apres: true, bois: 1, night: 1 })).toBe('apres');
    expect(choisirMoment({ bois: 1, night: 1 })).toBe('foret');
    expect(choisirMoment({ zone: 'ruines-gelees' })).toBe('ruines');
    expect(choisirMoment({ zone: 'plateau-vente' })).toBe('jour');
    expect(choisirMoment({ ville: 900 })).toBe('solitude');
    expect(choisirMoment({ ville: 900, night: 1 })).toBe('nuit');
  });

  it('en mer, le crépuscule et la nuit ont leur morceau', () => {
    for (const [heure, m] of [[12, 'mer'], [17, 'mer'], [18.5, 'merSoir'], [23, 'merSoir'], [3, 'merSoir'], [8, 'mer']]) {
      expect(choisirMoment({ mer: true, heure }), heure).toBe(m);
    }
  });

  it('sur une frontière, pas d’aller-retour', () => {
    const milieu = ({ entre, sort }) => (entre + sort) / 2;
    const cas = [['chateau', { chateau: milieu(LIEUX.chateau) }], ['foret', { bois: milieu(LIEUX.foret) }], ['solitude', { ville: milieu(LIEUX.solitude) }]];
    for (const [m, info] of cas) {
      expect(choisirMoment(info, 'jour')).toBe('jour');
      expect(choisirMoment(info, m)).toBe(m);
    }
  });

  it('on affronte le golem de près ou quand il arme, jusqu’à s’éloigner', () => {
    expect(affronte(false, { distance: 23 })).toBe(false); // sa ronde, vue du point de départ
    expect(affronte(false, { distance: AFFRONTE.entre - 1 })).toBe(true);
    expect(affronte(false, { distance: 23, arme: true })).toBe(true);
    expect(affronte(true, { distance: 30 })).toBe(true);
    expect(affronte(true, { distance: AFFRONTE.sort + 1 })).toBe(false);
    expect(affronte(true)).toBe(false);
  });
});

// contexte et balises factices : `refus` associe un morceau à l'erreur que rend play()
function banc(refus = {}) {
  const balises = [];
  const noeud = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const ctx = {
    currentTime: 0,
    createGain: () => ({ ...noeud(), gain: { value: 0, cible: 0, cancelScheduledValues() {}, setTargetAtTime(v) { this.cible = v; } } }),
    createMediaElementSource: noeud,
  };
  const creer = (src) => {
    const id = src.split('/').pop().replace('.m4a', '');
    const el = { id, currentTime: 0, duration: 200, joue: false, pause() { this.joue = false; }, load() {}, removeAttribute() {} };
    el.play = () => {
      if (refus[id]) return Promise.reject(Object.assign(new Error(id), { name: refus[id] }));
      el.joue = true;
      return Promise.resolve();
    };
    balises.push(el);
    return el;
  };
  const m = new MusiqueJeu(ctx, {}, { creer });
  const passer = async (s, info) => {
    for (let i = 0; i < s * 10; i++) m.update(0.1, info);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };
  return { m, balises, passer, refus };
}

describe('musique : lecture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('un moment bref ne change rien ; un moment qui dure entre en fondu et rend l’ancienne balise', async () => {
    const { m, balises, passer } = banc();
    await passer(1, {});
    expect(m.voix.id).toBe('amberlight');
    expect(m.voix.gain.gain.cible).toBe(PISTES.amberlight.gain);
    await passer(1, { mer: true });
    await passer(1, {});
    expect(balises).toHaveLength(1);
    const ancienne = m.voix;
    await passer(4, { mer: true });
    expect(m.voix.id).toBe('beautiful-oblivion');
    expect(ancienne.gain.gain.cible).toBe(0);
    expect(balises[0].joue).toBe(true);
    vi.advanceTimersByTime(10000);
    expect(balises[0].joue).toBe(false);
    expect(balises[1].joue).toBe(true);
  });

  it('un morceau quitté reprend où il en était', async () => {
    const { m, passer } = banc();
    await passer(1, {});
    m.voix.el.currentTime = 83;
    await passer(1, { golem: true });
    expect(m.voix.id).toBe('pathfinder');
    await passer(6, {});
    expect(m.voix.id).toBe('amberlight');
    expect(m.voix.el.currentTime).toBe(83);
  });

  it('en fin de piste : la suivante le jour, la même depuis le début en mer', async () => {
    const { m, passer } = banc();
    const finir = async (info) => {
      const v = m.voix;
      v.el.currentTime = 196;
      v.el.ontimeupdate();
      v.el.ontimeupdate();
      await passer(0.1, info);
      expect(m.voix).not.toBe(v);
      return m.voix;
    };
    await passer(1, {});
    expect((await finir({})).id).toBe('reawakening');
    expect((await finir({})).id).toBe('amberlight');
    expect(m.voix.el.currentTime).toBe(0);
    await passer(5, { mer: true });
    const v = await finir({ mer: true });
    expect([v.id, v.el.currentTime]).toEqual(['beautiful-oblivion', 0]);
  });

  it('son retenu par le navigateur : repart au geste suivant', async () => {
    const { m, passer, refus } = banc({ amberlight: 'NotAllowedError' });
    await passer(1, {});
    expect(m.voix).toBe(null);
    delete refus.amberlight;
    m.reprendre();
    await passer(0.1, {});
    expect(m.voix.id).toBe('amberlight');
  });

  it('fichier illisible : un autre le remplace ; tous illisibles : en panne, sans boucler', async () => {
    const a = banc({ amberlight: 'NotSupportedError' });
    await a.passer(1, {});
    await a.passer(0.1, {});
    expect(a.m.voix.id).toBe('reawakening');
    expect(a.m.enPanne).toBe(false);
    const b = banc(Object.fromEntries(Object.keys(PISTES).map((id) => [id, 'NotSupportedError'])));
    for (let i = 0; i < 12; i++) await b.passer(0.1, {});
    expect(b.m.enPanne).toBe(true);
    expect(b.balises).toHaveLength(Object.keys(PISTES).length);
  });

  it('golem combattu puis quitté : un morceau entier, un autre la fois suivante ; simple passage : rien', async () => {
    const { m, passer } = banc();
    await passer(1, { golem: true });
    await passer(6, {});
    expect(m.voix.id).toBe('amberlight');
    await passer(1, { golem: true, arme: true });
    await passer(20, {});
    expect(m.voix.id).toBe('echoes');
    // fin du morceau : le jour revient, sans enchaîner un deuxième deuil
    m.voix.el.currentTime = 196;
    m.voix.el.ontimeupdate();
    await passer(5, {});
    expect(m.voix.id).toBe('amberlight');
    await passer(1, { golem: true, arme: true });
    await passer(1, {});
    expect(m.voix.id).toBe('mort-d-ase');
    // l'envol l'interrompt pour de bon
    await passer(2, { vol: true });
    await passer(6, {});
    expect(m.voix.id).toBe('amberlight');
  });

  it('écran-titre : son morceau, puis le silence, puis la musique du jeu', async () => {
    const { m, balises, passer } = banc();
    m.jouerTitre(() => {});
    await passer(0);
    expect(m.voix.id).toBe('a-kind-of-hope');
    m.taire(3);
    expect(m.voix).toBe(null);
    vi.advanceTimersByTime(5000);
    expect(balises[0].joue).toBe(false);
    await passer(1, {});
    expect(m.voix.id).toBe('amberlight');
  });

  it('morceau du titre illisible : le thème au piano prend le relais', async () => {
    const { m, balises, passer } = banc({ 'a-kind-of-hope': 'NotSupportedError' });
    const piano = vi.fn();
    m.jouerTitre(piano);
    await passer(0);
    expect(piano).toHaveBeenCalledTimes(1);
    expect(balises).toHaveLength(1);
    expect(m.moment).toBe(null);
  });
});
