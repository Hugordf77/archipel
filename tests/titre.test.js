// Écran-titre : menu (étapes, curseur, confirmation), thème au piano (partition et partiels), nouvelle partie, entrées
// clavier du titre, écran de chargement (src/ui/titreLogic.js, src/audio/pianoTitre.js, src/app/Titre.js,
// src/ui/chargement.js)
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  entreesMenu, creerMenu, entreesVisibles, eveiller, deplacer, choisir, valider, retour, etatNouvellePartie,
} from '../src/ui/titreLogic.js';
import { MESURES, ACCORDS, GAMME, TEMPO, TEMPS, evenements, partiels, hz } from '../src/audio/pianoTitre.js';
import { Titre, titreAPasser } from '../src/app/Titre.js';
import { createDefaultState } from '../src/core/state.js';
import { imageFluide } from '../src/ui/chargement.js';

describe('menu du titre', () => {
  it('propose Continuer seulement quand une partie existe', () => {
    expect(entreesMenu(true)).toEqual(['continuer', 'nouvelle', 'options']);
    expect(entreesMenu(false)).toEqual(['nouvelle', 'options']);
    expect(creerMenu({ sauvegarde: false }).etape).toBe('intro');
  });

  it('le premier appui ouvre le menu sur la première entrée', () => {
    const m = eveiller({ ...creerMenu({ sauvegarde: true }), etape: 'attente' });
    expect(m.etape).toBe('menu');
    expect(m.curseur).toBe(0);
    expect(m.action).toBe('eveil');
    // valider pendant l'intro vaut aussi un éveil
    expect(valider(creerMenu()).action).toBe('eveil');
    // déjà ouvert : rien
    expect(eveiller(m).action).toBe(null);
  });

  it('le curseur fait le tour, le survol ne joue de son que s’il bouge', () => {
    let m = eveiller(creerMenu({ sauvegarde: true }));
    m = deplacer(m, -1);
    expect(m.curseur).toBe(2);
    m = deplacer(m, 1);
    expect(m.curseur).toBe(0);
    expect(choisir(m, 0).action).toBe(null);
    expect(choisir(m, 1)).toMatchObject({ curseur: 1, action: 'curseur' });
    // avant le menu, ni déplacement ni survol
    expect(deplacer(creerMenu(), 1).curseur).toBe(0);
  });

  it('Continuer et Nouvelle partie (sans partie) lancent le départ', () => {
    const avec = eveiller(creerMenu({ sauvegarde: true }));
    expect(valider(avec)).toMatchObject({ etape: 'depart', action: 'continuer' });
    const sans = eveiller(creerMenu({ sauvegarde: false }));
    expect(valider(sans)).toMatchObject({ etape: 'depart', action: 'nouvelle' });
  });

  it('effacer une partie demande confirmation, Annuler sous le curseur', () => {
    let m = deplacer(eveiller(creerMenu({ sauvegarde: true })), 1);
    m = valider(m);
    expect(m).toMatchObject({ etape: 'confirmer', curseur: 1, action: 'confirmer' });
    expect(entreesVisibles(m)).toEqual(['recommencer', 'annuler']);
    // Annuler (ou Échap) : retour au menu, sur « Nouvelle partie »
    expect(valider(m)).toMatchObject({ etape: 'menu', curseur: 1, action: 'annuler' });
    expect(retour(m)).toMatchObject({ etape: 'menu', curseur: 1 });
    // Tout effacer
    expect(valider(deplacer(m, -1))).toMatchObject({ etape: 'depart', action: 'nouvelle' });
  });

  it('Options ouvre les réglages ; à leur fermeture, retour sur Options', () => {
    let m = deplacer(deplacer(eveiller(creerMenu({ sauvegarde: true })), 1), 1);
    m = valider(m);
    expect(m).toMatchObject({ etape: 'options', action: 'options' });
    expect(retour(m)).toMatchObject({ etape: 'menu', curseur: 2 });
    // sans partie, Options est la deuxième entrée
    const s = valider(deplacer(eveiller(creerMenu()), 1));
    expect(retour(s).curseur).toBe(1);
  });

  it('une nouvelle partie repart d’un monde vierge en gardant les réglages', () => {
    const ancien = createDefaultState();
    ancien.player.x = 812;
    ancien.launches = 14;
    ancien.settings.quality = 'high';
    ancien.settings.volumes = { ...ancien.settings.volumes, music: 0.2 };
    const neuf = etatNouvellePartie(ancien);
    const vierge = createDefaultState();
    expect(neuf.player.x).toBe(vierge.player.x);
    expect(neuf.launches ?? 0).toBe(vierge.launches ?? 0);
    expect(neuf.settings.quality).toBe('high');
    expect(neuf.settings.volumes.music).toBe(0.2);
    // copie, pas partage
    ancien.settings.quality = 'low';
    expect(neuf.settings.quality).toBe('high');
  });
});

describe('thème au piano', () => {
  const { evenements: E, duree } = evenements();

  it('une boucle d’environ 1 min 20, à 3/4 et noire à 72', () => {
    expect(TEMPO).toBe(72);
    expect(TEMPS).toBe(3);
    // 32 mesures de 2,5 s, quelques ralentis en fin de phrase
    expect(MESURES.length).toBe(32);
    expect(duree).toBeGreaterThan(80);
    expect(duree).toBeLessThan(84);
  });

  it('événements triés, dans la tessiture du piano, vélocités raisonnables, toujours les mêmes', () => {
    for (let i = 1; i < E.length; i++) expect(E[i].t).toBeGreaterThanOrEqual(E[i - 1].t);
    for (const e of E) {
      expect(e.midi).toBeGreaterThanOrEqual(21);
      expect(e.midi).toBeLessThanOrEqual(108);
      expect(e.vel).toBeGreaterThan(0.05);
      expect(e.vel).toBeLessThanOrEqual(1);
      expect(e.fin).toBeGreaterThan(e.t);
      expect(e.t).toBeLessThan(duree);
    }
    expect(evenements()).toEqual(evenements());
  });

  it('chaque mesure a sa basse et son arpège ; la mélodie tient dans la mesure', () => {
    expect(E.filter((e) => e.voix === 'basse').length).toBe(MESURES.length);
    expect(E.filter((e) => e.voix === 'arpege').length).toBe(MESURES.length * 5);
    for (const M of MESURES) {
      expect(ACCORDS[M.accord], M.accord).toBeTruthy();
      expect(ACCORDS[M.accord].arpege.length).toBe(5);
      for (const [b, d] of M.melodie || []) {
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b + d).toBeLessThanOrEqual(TEMPS + 1e-9);
      }
    }
  });

  it('tout est en mi bémol majeur, sauf l’accord de sol (dominante de do mineur)', () => {
    for (const M of MESURES) {
      const A = ACCORDS[M.accord];
      const notes = [A.basse, ...A.arpege, ...(M.melodie || []).map((n) => n[2])];
      for (const m of notes) {
        if (M.accord === 'Sol' && m % 12 === 11) continue;
        expect(GAMME, `${M.accord} : ${m}`).toContain(m % 12);
      }
    }
    // la boucle part et revient sur la tonique
    expect(ACCORDS[MESURES[0].accord].basse % 12).toBe(3);
    expect(ACCORDS[MESURES.at(-1).accord].basse % 12).toBe(3);
  });

  it('partiels de piano : étirés vers l’aigu, plus courts en haut', () => {
    for (const midi of [34, 60, 84]) {
      const P = partiels(midi, 0.6);
      expect(P[0].f).toBeCloseTo(hz(midi), 0);
      for (let k = 1; k < P.length; k++) {
        // inharmonicité : chaque partiel un peu au-dessus du multiple exact
        expect(P[k].f).toBeGreaterThan(P[k].n * hz(midi));
        expect(P[k].tau).toBeLessThan(P[k - 1].tau);
        expect(P[k].a).toBeGreaterThan(0);
      }
      for (const p of P) expect(p.f).toBeLessThan(9000);
    }
    expect(partiels(84)[0].tau).toBeLessThan(partiels(40)[0].tau);
    // jouer fort éclaire le son
    expect(partiels(60, 0.9)[3].a).toBeGreaterThan(partiels(60, 0.3)[3].a);
  });
});

describe('entrées du titre', () => {
  afterEach(() => vi.unstubAllGlobals());

  const titre = (sauvegarde = true) => {
    const journal = [];
    const game = {
      audio: { resume() {}, jouerTheme: () => journal.push('theme'), menu: (k) => journal.push(`son:${k}`) },
      openSettings: () => journal.push('reglages'),
    };
    const T = new Titre(game, { sauvegarde });
    T.ecran = { etape() {}, majMenu() {}, montrerLogo() {} };
    T.partir = (mode) => journal.push(`partir:${mode}`);
    return { T, journal };
  };

  it('une touche ouvre le menu et lance le thème ; les raccourcis du navigateur passent', () => {
    const { T, journal } = titre();
    expect(T.touche('F5', {})).toBe(false);
    expect(T.touche('KeyR', { metaKey: true })).toBe(false);
    expect(T.touche('ShiftLeft', {})).toBe(false);
    expect(T.menu.etape).toBe('intro');
    expect(T.touche('KeyA', {})).toBe(true);
    expect(T.menu.etape).toBe('menu');
    expect(journal).toContain('theme');
  });

  it('flèches, ZQSD, Entrée et Échap ; une touche maintenue ne valide pas deux fois', () => {
    const { T, journal } = titre();
    T.touche('Space', {});
    T.touche('KeyS', {});
    expect(T.menu.curseur).toBe(1);
    T.touche('Enter', { repeat: true });
    expect(T.menu.etape).toBe('menu');
    T.touche('Enter', {});
    expect(T.menu.etape).toBe('confirmer');
    T.touche('Escape', {});
    expect(T.menu).toMatchObject({ etape: 'menu', curseur: 1 });
    T.touche('ArrowUp', {});
    T.touche('NumpadEnter', {});
    expect(journal).toContain('partir:continuer');
    // la partie n'a pas commencé : les autres touches ne vont pas au jeu
    expect(T.touche('KeyV', {})).toBe(true);
  });

  it('?titre=0 ou une nouvelle partie qui recharge la page : le titre est passé, une seule fois', () => {
    const store = new Map();
    const session = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    vi.stubGlobal('sessionStorage', session);
    vi.stubGlobal('location', { search: '?titre=0' });
    expect(titreAPasser()).toBe(true);
    vi.stubGlobal('location', { search: '' });
    expect(titreAPasser()).toBe(false);
    session.setItem('archipel:sans-titre', '1');
    expect(titreAPasser()).toBe(true);
    expect(titreAPasser()).toBe(false);
  });
});

describe('écran de chargement', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  // images simulées : durées données (ms), puis 16 ms
  const derouler = async (durees, options) => {
    const file = [];
    vi.stubGlobal('requestAnimationFrame', (f) => file.push(f));
    let fini = false;
    imageFluide(options).then(() => (fini = true));
    let t = 0;
    let n = 0;
    while (!fini && n < 500 && file.length) {
      file.shift()((t += durees[n] ?? 16));
      n++;
      await Promise.resolve();
      await Promise.resolve();
    }
    return { n, t, fini };
  };

  it('ne se lève qu’après une suite d’images fluides, pas pendant les saccades du démarrage', async () => {
    const lisse = await derouler([]);
    expect(lisse).toMatchObject({ n: 13, fini: true });
    const saccade = await derouler([16, 16, 900, 16, 16, 16, 400]);
    expect(saccade.fini).toBe(true);
    expect(saccade.n).toBe(7 + 12);
  });

  it('se lève quand même sur une machine lente ou un onglet caché', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', () => {});
    let fini = false;
    imageFluide({ max: 8000 }).then(() => (fini = true));
    await vi.advanceTimersByTimeAsync(7900);
    expect(fini).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(fini).toBe(true);
  });
});
