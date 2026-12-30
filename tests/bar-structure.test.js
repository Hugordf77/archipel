// Structure d'essai du bar (src/essais/bar) : le vrai Player et la vraie navigation la parcourent en entier. Aucun objet,
// rien de traversé, personne de coincé, la caméra du même côté des murs que le joueur, et aucune sauvegarde touchée.
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { setBati, setGroundProvider, setObstacles, groundAt } from '../src/world/navigation.js';
import { Player } from '../src/entities/Player.js';
import { CameraRig } from '../src/app/CameraRig.js';
import { Batisse, VueInterieure, TETE } from '../src/essais/bar/batisse.js';
import { COTES, SOL, MEZZ, COIN, ESCALIER, DEHORS, PIECES, DEPART, ECHECS, PLACES, sousToit, volumes, volumesEchecs } from '../src/essais/bar/plan.js';
import { brancherVue } from '../src/essais/bar/vue.js';
import { COUPS, debut, en, gestes, poser } from '../src/essais/bar/partie.js';
import { PartieEchecs, centre } from '../src/essais/bar/echecs.js';
import { Formes, geometriesMannequin } from '../src/essais/bar/mannequin.js';
import { CIBLE, COMPTOIR, corpsMobiles, DANSE, HAUT_TABOURET, TABLE, TABLES, TABOURETS, volumesMobilier } from '../src/essais/bar/mobilier.js';
import { BLANC, Blague, CHUTES, QUESTION, SOUFFLE } from '../src/essais/bar/blague.js';
import { Vie } from '../src/essais/bar/vie.js';
import { FENETRES, matierePinte } from '../src/essais/bar/pinte.js';
import { construireMaquette } from '../src/essais/bar/maquette.js';
import { LAMBRIS, matiereCuite, TUILES } from '../src/essais/bar/matieres.js';
import { durees, SonsBar } from '../src/essais/bar/sons.js';
import FICHE_SONS from '../src/essais/bar/sons.json';
import { GRAND, Porte, volumePorte, volumesVantail } from '../src/essais/bar/porte.js';
import { LocoFeedback } from '../src/entities/locomotion/feedback.js';
import { Discussion } from '../src/essais/bar/discussion.js';
import { B as BO } from '../src/models/personnage/commun.js';

const personnage = () => ({ root: { position: new THREE.Vector3(), rotation: { y: 0 } }, pose: 'idle', busy: false, setPose(p) { this.pose = p; }, update() {}, bounce() {} });
const V = volumes();
const B = new Batisse(V);
const P = PIECES;
const milieu = (p) => [(p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2];
const porte = (nom) => COTES.portes[nom];

beforeAll(() => {
  setObstacles([]);
  setGroundProvider(() => 0);
  setBati(B);
});

// joueur, avec contrôle à chaque image : jamais dans un volume plein, jamais la tête dans un plafond
function visiteur(x, z, y = 0) {
  const p = new Player(personnage());
  p.pos.set(x, y, z);
  p._resync = true;
  const controle = () => {
    const { x: a, y: h, z: b } = p.pos;
    for (const s of B.solides) {
      const dx = a - Math.min(s.x1, Math.max(s.x0, a));
      const dz = b - Math.min(s.z1, Math.max(s.z0, b));
      if (Math.hypot(dx, dz) < 0.2 && s.y1 > h + 0.42 && s.y0 < h + TETE - 0.06) throw new Error(`dans « ${s.piece} » en ${a.toFixed(2)}, ${h.toFixed(2)}, ${b.toFixed(2)}`);
    }
  };
  const pas = (intent, s, chaque) => {
    for (let i = 0; i < Math.round(s * 60); i++) {
      p.update(1 / 60, typeof intent === 'function' ? intent(i) : intent);
      B.cogner(p);
      p.events.length = 0;
      controle();
      chaque?.(p);
    }
  };
  const aller = (ax, az, s = 6, chaque) => {
    p.goTo(ax, az, null, 0.15);
    pas(null, s, (q) => {
      chaque?.(q);
    });
    const d = Math.hypot(p.pos.x - ax, p.pos.z - az);
    expect(d, `atteindre ${ax.toFixed(1)}, ${az.toFixed(1)} (resté en ${p.pos.x.toFixed(2)}, ${p.pos.z.toFixed(2)})`).toBeLessThan(0.35);
  };
  return { p, pas, aller };
}

describe('le plan', () => {
  it('ne contient que de l’architecture', () => {
    const permis = new Set(['sol', 'coin', 'perron', 'mur', 'fenetre', 'cloison', 'plafond', 'mezzanine', 'solive', 'poutre', 'escalier', 'poteau', 'charpente', 'garde-corps']);
    expect(V.filter((b) => !permis.has(b.piece))).toEqual([]);
    // l'emplacement du futur comptoir reste vide, du plancher au plafond
    const K = COTES.comptoir;
    expect(V.filter((b) => b.y1 > SOL + 0.01 && b.y0 < SOL + 3 && b.x1 > K.x0 && b.x0 < K.x1 && b.z1 > K.z0 && b.z0 < K.z1)).toEqual([]);
  });

  it('laisse passer et tenir debout partout', () => {
    for (const b of V) for (const k of ['x', 'y', 'z']) expect(b[`${k}1`] - b[`${k}0`]).toBeGreaterThan(0.005);
    for (const p of Object.values(COTES.portes)) {
      expect(p.l).toBeGreaterThan(1);
      expect(p.h).toBeGreaterThan(2);
    }
    // sous la poutre la plus basse, puis au bord de la mezzanine, sous le toit
    expect(MEZZ - COTES.mezzanine.dalle - 0.26 - COIN).toBeGreaterThan(2.1);
    expect(sousToit(COTES.salle.z0) - MEZZ).toBeGreaterThan(2.1);
    expect(COTES.marche.h).toBeLessThan(0.35);
    // palier au pied de l'escalier
    expect(COTES.salle.z1 - ESCALIER.pied).toBeGreaterThan(1);
  });
});

describe('la visite', () => {
  it('entre par la rue, passe chaque porte et ressort par la cour', () => {
    const { p, aller } = visiteur(DEPART.x, DEPART.z);
    aller(porte('entree').a, COTES.salle.z1 - 1);
    expect(p.pos.y).toBeCloseTo(SOL, 2);
    aller(0, 1);
    aller(1.8, porte('salle').a);
    aller(4, porte('salle').a); // salle → arrière-salle
    expect(groundAt(p.pos.x, p.pos.z, p.pos.y).surface).toBe('stone');
    aller(porte('service').a, -1.2);
    aller(porte('service').a, 0.8); // arrière-salle → derrière le comptoir
    aller(6.4, 4.6);
    aller(porte('service').a, 0.8);
    aller(porte('service').a, -1.2);
    aller(porte('cour').a, -4.6);
    aller(porte('cour').a, DEHORS.z0 - 3); // la cour
    expect(p.pos.y).toBeCloseTo(0, 2);
  });

  it('monte l’escalier, fait le tour de la mezzanine et redescend', () => {
    const { p, aller } = visiteur(0, 1, SOL);
    const xe = (ESCALIER.x0 + ESCALIER.x1) / 2 - 0.03;
    aller(-5, 4.8);
    aller(xe, ESCALIER.pied + 0.6);
    let avant = p.pos.y;
    let bond = 0;
    const suivre = (q) => {
      bond = Math.max(bond, Math.abs(q.pos.y - avant));
      avant = q.pos.y;
    };
    aller(xe, ESCALIER.tete - 0.8, 6, suivre);
    expect(p.pos.y).toBeCloseTo(MEZZ, 2);
    expect(bond).toBeLessThan(0.17); // pas d'à-coup d'une image à l'autre
    for (const [x, z] of [[-4, -0.9], [-4, -5], [-7, -5]]) {
      aller(x, z);
      expect(p.pos.y).toBeCloseTo(MEZZ, 2);
    }
    aller(xe, ESCALIER.tete - 0.6);
    aller(xe, ESCALIER.pied + 0.6);
    expect(p.pos.y).toBeCloseTo(SOL, 2);
  });

  it('atteint les quatre coins de chaque pièce', () => {
    const m = 0.6;
    for (const [nom, q] of Object.entries(P)) {
      const [xm, zm] = milieu(q);
      const { p, aller } = visiteur(xm, zm, q.y);
      for (const [x, z] of [[q.x0 + m, q.z0 + m], [q.x1 - m, q.z0 + m], [q.x1 - m, q.z1 - m], [q.x0 + m, q.z1 - m]]) {
        // un coin pris par un poteau est sauté
        if (B.mur(x, z, 0.32, q.y)) continue;
        aller(xm, zm, 4);
        aller(x, z, 4);
        expect(p.pos.y, nom).toBeCloseTo(q.y, 2);
      }
    }
  });

  it('pousse, court et saute contre chaque mur sans rien traverser ni rester coincé', () => {
    for (const q of Object.values(P)) {
      const [xm, zm] = milieu(q);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.15;
        const move = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        const { p, pas } = visiteur(xm, zm, q.y);
        pas((i) => ({ move, sprint: k % 2 === 0, jump: i % 45 === 10, jumpHeld: true }), 2.5);
        // demi-tour : il repart toujours
        const [x0, z0] = [p.pos.x, p.pos.z];
        pas({ move: move.clone().negate() }, 1.2);
        expect(Math.hypot(p.pos.x - x0, p.pos.z - z0), `${q.nom}, direction ${k}`).toBeGreaterThan(0.8);
      }
    }
  });

  it('se cogne la tête sous un plafond bas au lieu de passer au travers', () => {
    const { p, pas } = visiteur(-5, -1.2, COIN);
    const sous = B.plafond(p.pos.x, p.pos.z, p.radius, COIN);
    let haut = 0;
    pas((i) => ({ move: null, jump: i === 5, jumpHeld: true }), 1.5, (q) => (haut = Math.max(haut, q.pos.y)));
    expect(haut).toBeGreaterThan(COIN + 0.3);
    expect(haut + TETE).toBeLessThanOrEqual(sous + 1e-3);
    expect(p.pos.y).toBeCloseTo(COIN, 2);
  });

  it('le garde-corps retient celui qui marche', () => {
    const { p, pas } = visiteur(-5, -3, MEZZ);
    pas({ move: new THREE.Vector3(1, 0, 0) }, 2);
    expect(p.pos.y).toBeCloseTo(MEZZ, 2);
    expect(p.pos.x).toBeLessThan(COTES.mezzanine.x1);
  });
});

describe('la caméra', () => {
  it('reste du même côté des murs que le joueur, dans tous les sens et dans toutes les pièces', () => {
    for (const q of Object.values(P)) {
      const m = 0.45;
      for (const [x, z] of [milieu(q), [q.x0 + m, q.z0 + m], [q.x1 - m, q.z1 - m], [q.x0 + m, q.z1 - m], [q.x1 - m, q.z0 + m]]) {
        if (B.mur(x, z, 0.3, q.y)) continue;
        for (let k = 0; k < 12; k++) {
          const rig = new CameraRig(new THREE.PerspectiveCamera(38, 1.7, 0.1, 500));
          const joueur = { pos: new THREE.Vector3(x, q.y, z) };
          const vue = brancherVue(rig, B);
          rig.yaw = rig.cur.yaw = (k / 12) * Math.PI * 2;
          rig.distance = rig.cur.distance = 14;
          for (const pitch of [0.56, -0.2]) {
            rig.pitch = rig.cur.pitch = pitch;
            rig.focus.set(x, q.y + 0.3, z);
            for (let i = 0; i < 90; i++) vue(joueur, 1 / 60);
            const c = rig.camera.position;
            // de la poitrine du joueur à la caméra : rien de plein entre les deux
            const o = [x, q.y + 0.6, z];
            const v = [c.x - o[0], c.y - o[1], c.z - o[2]];
            const L = Math.hypot(...v);
            const libre = B.libre(o, v.map((e) => e / L), L, 0.02);
            expect(libre, `${q.nom} ${x.toFixed(1)}, ${z.toFixed(1)}, sens ${k}, plongée ${pitch}`).toBeGreaterThan(L - 1e-3);
            if (pitch > 0) expect(L, `${q.nom} ${x.toFixed(1)}, ${z.toFixed(1)}, sens ${k} : recul`).toBeGreaterThan(1);
          }
        }
      }
    }
  });

  it('ne se colle pas au personnage en marchant : seulement le temps d’une porte, et il est alors caché', () => {
    const chemin = [[-0.5, 7], [-0.5, 4.3], [0, 1], [1.6, -3.4], [4.2, -3.4], [6.5, -1.4], [6.5, 0.8], [6.5, -1.4], [5.2, -4.4], [5.2, -8.5], [5.2, -4.4], [4, -3.4], [1.6, -3.4], [-2.5, 1], [-5, 4.8], [-6.88, 4.8], [-6.88, -1.1], [-3.8, -3], [-6.88, -0.9], [-6.88, 4.9]];
    let images = 0;
    let colle = 0;
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const { p, pas } = visiteur(DEPART.x, DEPART.z);
      const rig = new CameraRig(new THREE.PerspectiveCamera(38, 1.7, 0.1, 500));
      const vue = brancherVue(rig, B);
      rig.yaw = rig.cur.yaw = yaw;
      rig.distance = rig.cur.distance = 14;
      rig.focus.set(DEPART.x, 0.3, DEPART.z);
      let suite = 0;
      for (const [x, z] of chemin) {
        p.goTo(x, z, null, 0.15);
        pas(null, 5, () => {
          rig.followVelocity.copy(p.vel);
          rig.followSpeed = p.actualSpeed;
          const V = vue(p, 1 / 60);
          const pres = V.dansLeCorps(rig.camera.position);
          expect(p.character.root.visible).toBe(!pres);
          suite = pres ? suite + 1 : 0;
          images++;
          if (pres) colle++;
          if (suite > 30) throw new Error(`caméra dans le corps en ${p.pos.toArray().map((v) => v.toFixed(2))}, sens ${yaw.toFixed(1)}`);
        });
      }
    }
    expect(colle / images).toBeLessThan(0.015);
  });
});

describe('Guilhem et Barnabé devant l’entrée', () => {
  it('se parlent face à face, bras et têtes en mouvement, sans barrer la porte', () => {
    const scene = new THREE.Scene();
    const d = new Discussion(scene);
    try {
      expect(scene.children).toHaveLength(2);
      const e = porte('entree');
      for (const g of d.gens) {
        expect(g.z - g.r).toBeGreaterThan(DEHORS.z1);
        expect(Math.abs(g.x - e.a) - g.r).toBeGreaterThan(e.l / 2 + 0.6);
        // l'autre est devant lui
        const autre = d.gens.find((h) => h !== g);
        const l = g.pnj.root.worldToLocal(new THREE.Vector3(autre.x, 0, autre.z));
        expect(l.z).toBeGreaterThan(Math.abs(l.x));
      }
      const parle = new Set();
      const mains = d.gens.map(() => [9, -9]);
      for (let i = 0; i < 60 * 25; i++) {
        d.update(1 / 60, { x: 2.8, y: 0, z: 10 });
        parle.add(d.parle);
        d.gens.forEach((g, k) => {
          const os = g.pnj.bones[g.main > 0 ? BO.FORE_R : BO.FORE_L].rotation.x;
          mains[k] = [Math.min(mains[k][0], os), Math.max(mains[k][1], os)];
          if (!g.pnj.bones.every((b) => Number.isFinite(b.rotation.x + b.rotation.y + b.rotation.z))) throw new Error('os perdu');
        });
      }
      expect(parle.size).toBe(2);
      for (const [a, b] of mains) expect(b - a).toBeGreaterThan(0.7);
      // on ne les traverse pas, et on entre toujours
      const v = visiteur(2.8, 10.5);
      v.p.goTo(PLACES[0].x, PLACES[0].z);
      v.pas(null, 3);
      expect(Math.hypot(v.p.pos.x - PLACES[0].x, v.p.pos.z - PLACES[0].z)).toBeGreaterThan(0.6);
    } finally {
      setObstacles([]);
    }
  });
});

describe('la partie d’échecs', () => {
  it('rejoue une vraie partie jusqu’au mat, puis recommence', () => {
    const pieces = debut();
    COUPS.forEach((coup, i) => {
      const l = gestes(pieces, coup);
      expect(l.find((g) => g.prise === undefined).piece.camp, `coup ${i + 1}`).toBe(i % 2);
      l.forEach(poser);
      const occupees = pieces.filter((p) => p.prise === null).map((p) => p.c * 8 + p.r);
      expect(new Set(occupees).size).toBe(occupees.length);
    });
    // mat : la tour blanche en d8, le fou en g5
    expect(en(pieces, 3, 7)).toMatchObject({ camp: 0, type: 'T' });
    expect(en(pieces, 6, 4)).toMatchObject({ camp: 0, type: 'F' });
    expect(en(pieces, 4, 7)).toMatchObject({ camp: 1, type: 'R' });
  });

  it('la main touche toujours la pièce, sans à-coup, et chaque pièce finit sur sa case', () => {
    const scene = new THREE.Scene();
    const p = new PartieEchecs(scene, new Formes(scene, geometriesMannequin()));
    const main = new THREE.Vector3();
    let ecart = 0;
    let bond = 0;
    const avant = p.pieces.map((q) => q.maille.position.clone());
    let recommence = false;
    for (let i = 0; i < 60 * 260 && !recommence; i++) {
      const n = p.coup;
      p.update(1 / 60);
      recommence = p.coup < n;
      if (recommence) break;
      if (p.phase === 'porte') {
        ecart = Math.max(ecart, p.joueurs[p.camp].mainMonde(-1, main).sub(p.groupe.position).distanceTo(p.file[0].piece.maille.position));
      }
      p.pieces.forEach((q, k) => {
        bond = Math.max(bond, q.maille.position.distanceTo(avant[k]));
        avant[k].copy(q.maille.position);
      });
      if (p.phase === 'reflechit') for (const q of p.pieces) if (q.prise === null && q.maille.position.distanceTo(centre(q.c, q.r)) > 1e-6) throw new Error(`pièce mal posée au coup ${p.coup}`);
    }
    expect(recommence).toBe(true);
    expect(ecart).toBeLessThan(0.14);
    expect(bond).toBeLessThan(0.05);
  });

  it('on en fait le tour sans les traverser, ni les déranger depuis la mezzanine', () => {
    const plein = new Batisse([...V, ...volumesEchecs()]);
    setBati(plein);
    try {
      const { p, pas, aller } = visiteur(-4.5, -2.9, COIN);
      p.goTo(ECHECS.x, ECHECS.z);
      pas(null, 3);
      expect(p.pos.x).toBeGreaterThan(ECHECS.x + ECHECS.table + 0.25);
      aller(-5.6, -4.6);
      aller(-5.6, -1);
      const haut = visiteur(-5, -4.6, MEZZ);
      haut.aller(ECHECS.x, ECHECS.z);
      expect(haut.p.pos.y).toBeCloseTo(MEZZ, 2);
    } finally {
      setBati(B);
    }
  });
});

describe('le bar animé', () => {
  it('le serveur sert et débarrasse, les clients boivent, les fléchettes touchent la cible', () => {
    const vie = new Vie(new THREE.Scene(), corpsMobiles());
    const loin = new THREE.Vector3(0, 0, 20);
    const servis = new Set();
    let lancers = 0;
    let bond = 0;
    const objets = [...vie.fleches, ...vie.bar.map((b) => b.sonVerre)];
    const avant = objets.map((o) => o.position.clone());
    const ou = vie.fleches.map((f) => f.ou);
    for (let i = 0; i < 60 * 150; i++) {
      const vol = vie.fleches.map((f) => f.ou === 'vol');
      vie.update(1 / 60, loin);
      vie.bar.forEach((b, k) => b.gorgees >= 3 && servis.add(k));
      vie.fleches.forEach((f, k) => {
        if (f.ou === 'cible' && ou[k] === 'vol') {
          lancers++;
          expect(Math.hypot(f.position.x - CIBLE.x, f.position.y - SOL - CIBLE.h)).toBeLessThan(CIBLE.r);
        }
        ou[k] = f.ou;
      });
      // rien ne se téléporte (une fléchette en vol fait 0,2 m par image)
      objets.forEach((o, k) => {
        if (o.ou !== 'vol' && !vol[k]) bond = Math.max(bond, o.position.distanceTo(avant[k]));
        avant[k].copy(o.position);
      });
      // le serveur reste derrière son comptoir, le buste jamais couché
      if (vie.serveur.m.pos.x < COMPTOIR.x1 + 0.1) throw new Error('serveur dans le comptoir');
      for (const p of vie.gens) if (p.m.penche > 0.75) throw new Error(`penché de ${p.m.penche.toFixed(2)} (${vie.gens.indexOf(p)})`);
    }
    expect(servis.size).toBe(2);
    expect(lancers).toBeGreaterThan(8);
    expect(bond).toBeLessThan(0.12);
    for (const { gens } of vie.tables) for (const p of gens) expect(p.gorgees).toBeGreaterThan(2);
  });

  it('l’ambiance : on trinque au milieu de la table, on rit, on salue, on fête, on danse', () => {
    const vie = new Vie(new THREE.Scene(), corpsMobiles());
    const J = new THREE.Vector3(0, SOL, 20);
    const [max, tchin] = [new Map(), vie.tables.map(() => 9)];
    let gestes = 0;
    for (let i = 0; i < 60 * 150; i++) {
      if (i === 60 * 5) J.set(-0.5, SOL, 2.4); // il entre
      vie.update(1 / 60, J);
      if (i === 60 * 5 + 1) gestes = [...vie.bar, ...vie.tables.flatMap((t) => t.gens)].filter((p) => p.interlude).length;
      vie.tables.forEach((t, k) => {
        if (t.ronde) tchin[k] = Math.min(tchin[k], Math.max(...t.gens.map((p) => Math.hypot(p.verre().position.x - t.t.x, p.verre().position.z - t.t.z))));
        for (const p of t.gens) max.set(p, Math.max(max.get(p) ?? 0, p.m.rit));
      });
      // les mains des danseurs restent jointes, et ils ne sortent pas de leur rond
      const [a, b] = vie.danse.duo;
      expect(Math.hypot(a.pos.x - DANSE.x, a.pos.z - DANSE.z)).toBeLessThan(DANSE.r - 0.15);
      if (i > 60) expect(a.mainMonde(-1).distanceTo(b.mainMonde(1))).toBeLessThan(0.2);
    }
    expect(gestes).toBeGreaterThan(4);
    for (const t of vie.tables) expect(t.tchins).toBeGreaterThan(2);
    for (const d of tchin) expect(d).toBeLessThan(0.1); // les verres se touchent
    for (const r of max.values()) expect(r).toBeGreaterThan(0.8);
    expect(vie.ovations).toBeGreaterThan(1);
    expect(vie.danse.tours).toBeGreaterThan(10);
  }, 20000);

  it('le joueur circule entre les tables, passe chaque porte et derrière le comptoir ; personne ne lui marche dessus', () => {
    const corps = corpsMobiles();
    const vie = new Vie(new THREE.Scene(), corps);
    const plein = new Batisse([...V, ...volumesEchecs(), ...volumesMobilier(), ...Object.values(corps)]);
    setBati(plein);
    try {
      const { p, aller } = visiteur(DEPART.x, DEPART.z);
      const avec = (x, z, s = 7) => aller(x, z, s, () => {
        vie.update(1 / 60, p.pos);
        for (const c of Object.values(corps)) if (Math.hypot(p.pos.x - (c.x0 + c.x1) / 2, p.pos.z - (c.z0 + c.z1) / 2) < 0.3) throw new Error('quelqu’un marche sur le joueur');
      });
      const T = TABLES[0];
      for (const [x, z] of [[-0.5, 4.3], [-0.5, 2.2], [0.3, 0.7], [3.4, 0.7], [3.5, 1.4], [3.5, 4.8], [3.5, 0.6], [1.7, -1.6], [1.9, -3.4], [4.2, -3.4], [6.5, -1.4], [6.5, 0.6], [6.2, 5.1], [6.2, 0.6], [6.5, -1.4], [4.2, -3.4], [1.7, -3.4], [T.x, T.z - 1.5], [-2.2, -1.6], [-2, 0.4], [-2.78, 2.3], [-2.78, 4.1], [-5, 4.3], [-6.88, 4.8], [-6.88, -1]]) avec(x, z);
      expect(p.pos.y).toBeCloseTo(MEZZ, 2);
    } finally {
      setBati(B);
    }
  });
});

describe('le son', () => {
  it('les bruits du visage quittent leur file : la page ne se fige pas (24/12/2026)', () => {
    expect(fs.readFileSync(path.resolve('src/essais/bar/main.js'), 'utf8')).toMatch(/audio: sons/);
    const { p } = visiteur(DEPART.x, DEPART.z);
    const sons = ['baille', 'renifle'];
    p.character.visage = { vivant: { sons } };
    const monde = { audio: new SonsBar(), player: p, character: p.character, scene: new THREE.Scene(), state: { settings: {} }, ui: {} };
    new LocoFeedback(monde).update(1 / 60);
    expect(sons).toEqual([]);
  });

  // moteur sans navigateur : on note ce qui devait sonner
  function ecoute() {
    const s = new SonsBar();
    const notes = [];
    s.ctx = { currentTime: 0, state: 'running' };
    s.tampons = { voix: {}, bruits: {} };
    s.oreille = s.cloisons = s.birdSong = () => {};
    const g = { gain: { setTargetAtTime() {} } };
    s.fond_ = g;
    s.tablees = [g, g, g];
    s.emettre = (ruban, nom, ou, o = {}) => {
      if (!FICHE_SONS[ruban][nom]) throw new Error(`son absent : ${ruban} ${nom}`);
      for (const k of ['x', 'y', 'z']) if (!Number.isFinite(ou[k])) throw new Error(`${nom} : place perdue`);
      const n = { nom, t: s.ctx.currentTime, fin: s.ctx.currentTime + FICHE_SONS[ruban][nom][1], taire() { this.coupe = s.ctx.currentTime; }, p: {}, ...o };
      notes.push(n);
      return n;
    };
    s.bouger = () => {};
    s.couperMusique = () => { s.air = null; };
    s.jouerMusique = () => { s.air = { debut: 0, t0: 0 }; };
    s.caler = () => {};
    s.tampons.musique = {};
    return { s, notes };
  }

  it('chaque bruit a son geste, et tout se tait quand la porte saute', () => {
    const { s, notes } = ecoute();
    const vie = new Vie(new THREE.Scene(), corpsMobiles());
    vie.durees = durees;
    const joueur = { pos: new THREE.Vector3(0, 0, 20) };
    const jouer = (d) => {
      for (let i = 0; i < d * 60; i++) {
        s.ctx.currentTime += 1 / 60;
        vie.update(1 / 60, joueur.pos);
        s.update(1 / 60, { joueur, vie });
      }
    };
    jouer(100);
    const entendus = new Set(notes.map((n) => n.nom.replace(/\d+$/, '').replace(/^.*-/, '')));
    for (const n of ['rire', 'sante', 'tchin', 'pose', 'lance', 'cible', 'piece', 'table', 'pas', 'sert']) expect(entendus, n).toContain(n);
    expect(notes.length / 100).toBeLessThan(12); // par seconde : la salle reste lisible
    vie.enfoncee();
    const [t0, n0] = [s.ctx.currentTime, notes.length];
    const S = vie.silence;
    const humain = (n) => /rire|sante|salut|mille|ovation|hilarite/.test(n.nom);
    jouer(S.finChute - 0.05);
    expect(s.air).toBeNull();
    // plus un rire, plus un appel : seul le conteur parle, à l'heure dite
    for (const n of notes.slice(0, n0)) if (humain(n) && n.fin > t0 + 0.2) expect(n.coupe, n.nom).toBeLessThan(t0 + 0.2);
    const dits = notes.slice(n0);
    expect(dits.filter(humain)).toEqual([]);
    const paroles = dits.filter((n) => /^(question|chute\d)$/.test(n.nom));
    expect(paroles.map((n) => n.nom)).toEqual(['question', S.chute.cle]);
    expect(paroles[0].t - t0).toBeCloseTo(S.debut, 1);
    expect(paroles[1].t).toBeGreaterThan(paroles[0].t + 1);
    // puis toute la salle rit, et la musique repart
    jouer(0.3);
    expect(notes.some((n) => n.nom === 'hilarite')).toBe(true);
    jouer(3);
    expect(s.air).not.toBeNull();
    expect(vie.silence).toBeNull();
  });

  it('les fichiers existent, tiennent en 6 Mo, la fiche reste dans leurs bornes et la voix commande le rythme de la blague', () => {
    const noms = [...Object.keys(FICHE_SONS.boucles), 'voix', 'bruits'];
    expect(noms).toEqual(['foule', 'tables', 'danse', 'auberge', 'conte', 'voix', 'bruits']);
    const poids = noms.map((n) => fs.statSync(path.resolve(`public/audio/bar/${n}.m4a`)).size);
    expect(poids.reduce((a, b) => a + b)).toBeLessThan(6e6);
    for (const r of ['voix', 'bruits']) for (const [t, d] of Object.values(FICHE_SONS[r])) expect(t > 0 && d > 0.05).toBe(true);
    for (const r of [QUESTION, ...CHUTES]) expect(Math.abs(FICHE_SONS.voix[r.cle][1] - r.dure), r.cle).toBeLessThan(1);
  });
});

describe('le jeu normal', () => {
  it('le monde blanc ne touche ni la sauvegarde, ni la grande carte', () => {
    const vus = new Set();
    const lire = (f) => {
      if (vus.has(f)) return;
      vus.add(f);
      if (!f.endsWith('.js')) return;
      for (const [, s] of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?['"](\.[^'"?]+)/g)) lire(path.resolve(path.dirname(f), s));
    };
    lire(path.resolve('src/essais/bar/main.js'));
    const l = [...vus].map((f) => path.relative(process.cwd(), f));
    expect(l).toContain('src/entities/Player.js');
    for (const f of ['src/core/db.js', 'src/core/state.js', 'src/app/Game.js', 'src/world/World.js', 'src/world/islands/IslandManager.js']) expect(l).not.toContain(f);
  });

  it('n’est pas dans la carte : aucun fichier du jeu ne l’appelle', () => {
    const parcourir = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'essais' || e.name === 'graphify-out' ? [] : parcourir(path.join(d, e.name))) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
    expect(parcourir('src').filter((f) => /essais\/bar/.test(fs.readFileSync(f, 'utf8')) && !f.endsWith('CameraRig.js'))).toEqual([]);
  });
});

describe('les objets de Blender', () => {
  // nœuds d'un .glb : nom, taille et triangles, lus sans navigateur
  const lire = (lot) => {
    const b = fs.readFileSync(path.resolve(`public/modeles/bar/${lot}.glb`));
    const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    return Object.fromEntries(j.nodes.map((n) => {
      const p = j.meshes[n.mesh].primitives[0];
      const { min, max } = j.accessors[p.attributes.POSITION];
      return [n.name, { min, max, triangles: j.accessors[p.indices].count / 3, attributs: Object.keys(p.attributes) }];
    }));
  };
  const o = Object.assign({}, ...['tables', 'sieges', 'jeux', 'pinte'].map(lire));

  it('chaque objet a les cotes du mobilier et pose à plat', () => {
    const haut = { table: TABLE.h, table_haute: TABLES.find((t) => t.debout).h, table_echecs: ECHECS.plateau, tabouret: HAUT_TABOURET, tabouret_bas: 0.44, echiquier: 0.0254 };
    for (const [nom, h] of Object.entries(haut)) {
      expect(o[nom].max[1], nom).toBeCloseTo(h, 2);
      expect(Math.abs(o[nom].min[1]), nom).toBeLessThan(0.002);
    }
    expect(o.table.max[0]).toBeCloseTo(TABLE.r, 1);
    expect(o.cible.max[0]).toBeCloseTo(CIBLE.r, 3);
    expect(o.chaise.max[1]).toBeGreaterThan(0.88); // dossier
    expect(o.chaise.min[2]).toBeLessThan(-0.24); // dossier en −z, on s'assied face à +z
    // pièces : dans leur case, de la plus petite à la plus grande
    const h = [...'PTCFDR'].map((t) => {
      for (const c of [0, 1]) expect(o[t + c].max[0] - o[t + c].min[0]).toBeLessThan(0.05);
      return o[`${t}0`].max[1];
    });
    expect(h).toEqual([...h].sort((a, b) => a - b));
  });

  it('les objets à images ont leurs coordonnées, et le mobilier entier reste sous 150 000 triangles', () => {
    for (const [nom, { attributs }] of Object.entries(o)) if (!['verre', 'mousse'].includes(nom)) expect(attributs, nom).toContain('TEXCOORD_0');
    const n = (nom, k) => o[nom].triangles * k;
    const chaises = TABLES.filter((t) => !t.debout).reduce((s, t) => s + t.chaises.length, 0);
    const pieces = [0, 1].reduce((s, c) => s + n(`P${c}`, 8) + ['T', 'C', 'F'].reduce((q, t) => q + n(t + c, 2), 0) + n(`D${c}`, 1) + n(`R${c}`, 1), 0);
    const total = n('chaise', chaises) + n('tabouret', TABOURETS.length) + n('tabouret_bas', 3) + n('table', 2) + n('table_haute', 1) + n('table_echecs', 1) + n('echiquier', 1) + n('cible', 1) + n('flechette', 3) + pieces + 9 * (o.verre.triangles + o.mousse.triangles);
    expect(total).toBeLessThan(150000);
  });

  it('la matière de la pinte s’accroche au matériau du jeu, et le bar vit avec les objets', () => {
    expect(matierePinte().fragmentShader).toContain('mousseP');
    const mat = new THREE.MeshBasicMaterial();
    const faux = Object.fromEntries([...Object.keys(o), 'pinte'].map((nom) => [nom, { geo: new THREE.BoxGeometry(0.1, 0.1, 0.1), mat }]));
    const scene = new THREE.Scene();
    const vie = new Vie(scene, corpsMobiles(), faux);
    for (let i = 0; i < 600; i++) vie.update(1 / 60, new THREE.Vector3(0, 0, 20));
    const lots = Object.fromEntries(scene.children.filter((c) => c.isInstancedMesh).map((c) => [c.name, c.count]));
    expect(lots).toMatchObject({ tabourets: 3, 'tabourets bas': 3, tables: 2, 'tables hautes': 1, cible: 1, 'formes-fleche': 3 });
    expect(lots.chaises).toBe(TABLES.filter((t) => !t.debout).reduce((s, t) => s + t.chaises.length, 0));
  });

  it('murs et sol : planches au bon sens et à l’échelle, lambris en bas des murs seulement, rien de perdu', () => {
    const blanc = new THREE.MeshBasicMaterial();
    const bois = Object.fromEntries(Object.keys(TUILES).map((nom) => [nom, new THREE.MeshBasicMaterial({ name: nom })]));
    const g = construireMaquette(V, blanc, bois);
    const aire = (groupe, garde = () => true) => groupe.children.reduce((somme, m) => {
      const p = m.geometry.attributes.position;
      const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      for (let i = 0; i < p.count; i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, i + k));
        if (garde(m)) somme += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2;
      }
      return somme;
    }, 0);
    // découper les murs ajoute seulement les deux faces de chaque coupe
    const [sans, avec] = [aire(construireMaquette(V, blanc)), aire(g)];
    expect(avec).toBeGreaterThanOrEqual(sans - 0.01);
    expect(avec).toBeLessThan(sans * 1.05);
    for (const m of g.children) {
      const nom = m.material.name;
      const { position: p, normal: n, uv } = m.geometry.attributes;
      const [L, H] = TUILES[nom];
      for (let i = 0; i < p.count; i += 3) {
        // une longueur du monde vaut la même longueur d'image : ni étirée, ni tassée
        const d = [p.getX(i + 1) - p.getX(i), p.getY(i + 1) - p.getY(i), p.getZ(i + 1) - p.getZ(i)];
        const q = [(uv.getX(i + 1) - uv.getX(i)) * L, (uv.getY(i + 1) - uv.getY(i)) * H];
        if (Math.abs(Math.hypot(...d) - Math.hypot(...q)) > 1e-3) throw new Error(`image étirée : ${m.name}`);
        const mur = Math.abs(n.getY(i)) < 1e-3;
        if (nom === 'lambris' && mur && p.getY(i) < SOL + 2) expect(p.getY(i)).toBeLessThan(SOL + LAMBRIS + 1e-3);
      }
    }
    const plancher = g.children.find((m) => m.name === 'bar-plancher-ombre');
    expect(plancher).toBeTruthy();
  });

  it('les reflets de la pinte montrent les fenêtres du plan, et les images existent', () => {
    expect(FENETRES).toHaveLength(Object.keys(COTES.fenetres).length - 1);
    for (const f of FENETRES) expect(f.mur).toBeGreaterThanOrEqual(0);
    const t = new THREE.Texture();
    expect(matiereCuite(t, t, t).fragmentShader).toContain('boisC = 0.0');
    for (const nom of Object.keys(TUILES)) for (const k of ['couleur', 'relief', 'masques']) expect(fs.existsSync(`public/textures/matieres/interieur/${nom}-${k}.jpg`), nom).toBe(true);
  });
});

describe('la vieille porte', () => {
  const D = 1 / 60;
  function scene() {
    const [ferme, vantail] = [volumePorte(), volumesVantail()];
    const bati = new Batisse([...V, ferme, ...vantail]);
    const entree = new Porte({ scene: new THREE.Scene(), ferme, vantail });
    const p = new Player({ ...personnage(), bones: Array.from({ length: 24 }, () => new THREE.Bone()) });
    p.pos.set(DEPART.x, 0, DEPART.z);
    p.facing = Math.PI;
    p._resync = true;
    const vu = { vie: { ebranlee: () => (vu.tetes = (vu.tetes ?? 0) + 1), enfoncee: () => (vu.saute = (vu.saute ?? 0) + 1) } };
    const jouer = (s, intent = {}) => {
      for (let i = 0; i < s * 60; i++) {
        const dt = D * entree.rythme(D);
        entree.avant(dt, p, vu);
        p.update(dt, { move: new THREE.Vector3(), ...intent });
        entree.apres(p);
        entree.update(dt);
        for (const k of ['x', 'y', 'z']) if (!Number.isFinite(p.pos[k])) throw new Error('position perdue');
      }
    };
    return { bati, entree, p, vu, jouer };
  }
  const nord = (sprint) => ({ move: new THREE.Vector3(0, 0, -1), sprint });

  it('arrête le joueur, tremble au premier coup, saute au second, puis laisse passer', () => {
    const { bati, entree, p, vu, jouer } = scene();
    setBati(bati);
    try {
      expect(entree.frapper(p)).toBe(false); // trop loin
      jouer(5, { ...nord(false), walk: true });
      expect(p.pos.z).toBeGreaterThan(COTES.salle.z1 + 0.2);
      expect(entree.enfoncee).toBe(false);
      expect(entree.frapper(p)).toBe(true);
      expect(entree.frapper(p)).toBe(false); // un coup à la fois
      jouer(1.6);
      expect([entree.coups, entree.enfoncee, vu.tetes, vu.saute]).toEqual([1, false, 1, undefined]);
      expect(entree.angle).toBeLessThan(0.05);
      expect(entree.frapper(p)).toBe(true);
      jouer(4);
      expect([entree.enfoncee, vu.saute]).toEqual([true, 1]);
      expect(entree.angle).toBeGreaterThan(1.4);
      expect(entree.angle).toBeLessThanOrEqual(GRAND);
      expect(entree.frapper(p)).toBe(false);
      jouer(4, nord(false));
      expect(p.pos.z).toBeLessThan(3);
      entree.refermer();
      expect([entree.angle, entree.enfoncee, entree.coups]).toEqual([0, false, 0]);
      expect(bati.mur(-0.5, COTES.salle.z1 + 0.3, 0.3, SOL)).not.toBeNull();
    } finally {
      setBati(B);
    }
  });

  it('cède d’un coup d’épaule à qui arrive en courant', () => {
    const { bati, entree, p, vu, jouer } = scene();
    setBati(bati);
    try {
      jouer(3.5, nord(true));
      expect([entree.enfoncee, vu.saute]).toEqual([true, 1]);
      expect(p.pos.z).toBeLessThan(COTES.salle.z1);
    } finally {
      setBati(B);
    }
  });

  it('tout le bar se tait et regarde celui qui entre, puis chacun reprend où il en était', () => {
    const vie = new Vie(new THREE.Scene(), corpsMobiles());
    const J = new THREE.Vector3(-0.5, SOL, 5);
    for (let i = 0; i < 60 * 14; i++) vie.update(D, new THREE.Vector3(0, 0, 20));
    const verres = [...vie.bar.map((b) => b.sonVerre), ...vie.tables.flatMap((t) => t.gens.map((p) => p.verre()))];
    vie.enfoncee();
    for (let i = 0; i < 60 * 2.2; i++) {
      if (i > 70) J.z -= 0.01; // il avance : les têtes le suivent
      vie.update(D, J);
    }
    const tous = [...vie.gens.map((p) => p.m), ...vie.danse.duo, vie.guitariste.m, ...vie.echecs.joueurs];
    expect(tous.length).toBeGreaterThan(15);
    const tete = new THREE.Vector3(J.x, J.y + 1.35, J.z);
    const ecarts = tous.map((m) => {
      const v = m.teteMonde().sub(tete).negate();
      const e = Math.atan2(v.x, v.z) - (m.cap + m.regard.l);
      return Math.abs(Math.atan2(Math.sin(e), Math.cos(e)));
    });
    // un cou et un buste ont leurs limites : dos à la porte sur une chaise, on regarde par-dessus l'épaule
    expect(ecarts.filter((e) => e < 0.35).length).toBeGreaterThanOrEqual(tous.length - 3);
    for (const e of ecarts) expect(e).toBeLessThan(1.15);
    for (const m of tous) expect(m.rire).toBe(0);
    const avant = verres.map((v) => v.position.clone());
    let bond = 0;
    for (let i = 0; i < 60 * 30; i++) {
      vie.update(D, J);
      verres.forEach((v, k) => {
        bond = Math.max(bond, v.position.distanceTo(avant[k]));
        avant[k].copy(v.position);
      });
    }
    expect(vie.silence).toBeNull();
    expect(bond).toBeLessThan(0.14); // aucun verre ne saute d'une place à l'autre
    for (const p of vie.gens) expect(p.fige ?? null).toBeNull();
    expect(vie.tables.some((t) => t.gens.some((p) => p.m.rit > 0.05 || p.parle || p.occupe))).toBe(true);
  });

  it('un client casse le malaise : court silence, question, blague, toute la salle rit, et la soirée repart', () => {
    const vie = new Vie(new THREE.Scene(), corpsMobiles());
    const J = new THREE.Vector3(-0.4, SOL, 5);
    const D = 1 / 60;
    for (let i = 0; i < 600; i++) vie.update(D, J);
    const vues = [];
    for (let n = 0; n < 4; n++) {
      vie.enfoncee();
      const S = vie.silence;
      const dits = new Map();
      let [t, rieurs] = [0, 0];
      for (; vie.silence && t < 12; t += D) {
        const r = S.replique;
        if (r && !dits.has(r.texte)) dits.set(r.texte, t);
        vie.update(D, J);
        if (S.rire) rieurs = Math.max(rieurs, vie.gens.filter((p) => p.m.rit > 0.5).length);
      }
      const [[question, t1], [chute, t2]] = [...dits];
      expect(question).toMatch(/c’est qui, ce garçon/i);
      expect(t1).toBeLessThan(1); // plus de long malaise
      expect(t2).toBeLessThan(3.2);
      expect(rieurs).toBeGreaterThan(8);
      expect(t).toBeLessThan(8.5);
      vues.push(chute);
      for (let i = 0; i < 300; i++) vie.update(D, J);
    }
    expect(new Set(vues).size).toBe(CHUTES.length); // une blague différente à chaque fois, puis on recommence
    expect(new Blague(0, { question: 2 }).debutChute).toBeCloseTo(BLANC + 2 + SOUFFLE, 5); // la vraie voix commande le rythme
  });
});
