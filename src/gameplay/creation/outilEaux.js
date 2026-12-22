// Atelier du monde, mode « Lacs et rivières » du pinceau (OutilMonde.js ; docs/atelier-monde/PLAN.md, 3e) : poser un
// étang, un lac, un ruisseau, une rivière ou un fleuve, puis les régler en direct.
//
// - Étang, lac : un clic. L'eau se met au niveau naturel du lieu ; le curseur « Niveau » la monte ou la descend.
// - Ruisseau, rivière, fleuve : bouton tenu, on dessine le trajet, dans un sens ou dans l'autre. L'eau coule vers le
//   bas, creuse les bosses, rejoint la mer, un lac ou une autre rivière si le trait y arrive.
// - Clic sur une eau : choisie ; clic tenu : un lac se déplace, un cours d'eau se courbe. Suppr : retirée.
// - Une eau changée remet à niveau les cours d'eau qui y naissent ou s'y jettent, dans la même entrée d'historique.
// - Refusés, avec la raison : lac en mer, relief pas chargé, eau qui passerait sur un lieu ou un objet posé (les ponts,
//   jetées, bateaux et moulins à eau vont bien dans l'eau).
// - Historique : { t: 'eau', id, index, avant, apres }.
import { COUCHE } from '../../world/edition/terrain.js';
import { creerCouche, poserEau, unirBoites } from '../../world/edition/couche.js';
import {
  MODELES_EAU, RAYON_LAC, ALLONGE_LAC, LARGEUR, PROFONDEUR, LONG_LAC_MAX, EAUX_MAX, creerEau, nomEau, profondeurDe,
} from '../../world/edition/eauxDonnees.js';
import { solEaux, niveauEaux, eauSous, contourLac, traceCours, niveauLac, tracer, niveler, tirer } from '../../world/edition/eaux.js';
import { MOBILIER, PORT } from '../../world/depart.js';

const hasard = () => Math.floor(Math.random() * 1e9);
const fmt = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('fr-FR');
const borner = (v, [a, b]) => Math.max(a, Math.min(b, v));
// écart (m) au niveau naturel d'un lac
const ECART = 12;
// modèles qui vont dans l'eau ou au-dessus
export const DANS_EAU = /pont|jet[ée]e|bateau|barque|voilier|go[ée]lette|radeau|moulin[ _-]?[àa]?[ _-]?eau|n[ée]nuphar|roseau/i;
const REFUS = {
  court: 'Tiens le bouton et dessine le trajet : il est trop court.',
  mer: 'Ce trajet est entièrement en mer.',
  charge: 'Relief pas encore chargé partout ici : zoome ou attends un instant.',
  large: 'Trop près de la mer pour un lac. Ajoute d’abord de la terre (outil Terre).',
};

// raison de refuser une eau, ou null. objets : [[x, z, rayon, nom]] ; sol(x, z) : relief sans elle, null si pas chargé
export function refusEau(e, sol, objets) {
  if (e.t === 'lac') {
    const rive = [[e.x, e.z], ...contourLac(e, 48, 2)].map(([x, z]) => sol(x, z));
    if (rive.some((h) => h === null)) return REFUS.charge;
    if (rive[0] < 0.2 || rive.filter((h) => h < -0.3).length > 8) return REFUS.large;
  }
  for (const [x, z, r, nom] of objets) if (eauSous([e], x, z, r)) return `L’eau passerait sur : ${nom}. Déplace-la, ou retire d’abord l’objet.`;
  return null;
}

// cours d'eau à remettre à niveau quand l'eau `avant` devient `apres` (l'un des deux peut manquer)
export function coursRelies(eaux, avant, apres) {
  const ici = [avant, apres].filter(Boolean);
  const dedans = ([x, z]) => !!eauSous(ici, x, z, 1);
  const lac = ici[0]?.t === 'lac';
  return eaux.filter((c) => c.t === 'cours' && c.id !== ici[0]?.id && (lac ? c.pts.some(dedans) : dedans(c.pts[0]) || dedans(c.pts.at(-1))));
}

export class OutilEaux {
  constructor(outil) {
    this.o = outil;
    this.g = outil.g;
    this.type = 'lac';
    this.aPoser = true;
    this.neuves = Object.fromEntries(Object.entries(MODELES_EAU).map(([k, { nom, ...m }]) => [k, { ...m, rot: 0, dy: 0, p: m.p ?? profondeurDe(m.l) }]));
    this.graine = hasard();
    this.sel = null; // id de l'eau choisie
    this.ed = null; // réglage en cours : { id, index, avant, boite, vieilles }
    this.voulu = null; // changements à montrer à la prochaine image
    this.prise = null; // déplacement ou coude
    this.trait = null; // cours d'eau en train d'être dessiné : [[x, z]]
  }

  get eau() {
    return COUCHE.eaux.find((e) => e.id === this.sel) || null;
  }

  get reglages() {
    const e = this.eau;
    if (this.aPoser || !e) return this.neuves[this.type];
    return { ...e, dy: e.t === 'lac' ? this.ecart(e) : 0, ...this.voulu };
  }

  // relief sans l'eau `id` (null : pas chargé), et niveau des autres eaux. lacs : sans les cours d'eau (le niveau
  // naturel d'un lac ne dépend pas de la rivière qui en sort)
  autour(id, lacs = false) {
    const autres = COUCHE.eaux.filter((e) => e.id !== id && !(lacs && e.t === 'cours'));
    const isl = this.g.islands;
    const memoire = { manque: false };
    const lire = (x, z) => {
      const h = isl.solSansEau(x, z);
      return h === null ? null : solEaux(autres, x, z, h);
    };
    const sol = (x, z) => {
      const h = lire(x, z);
      if (h === null) memoire.manque = true;
      return h ?? 0;
    };
    const eau = (x, z) => Math.max(isl.eauGeneree(x, z), niveauEaux(autres, x, z));
    return { lire, sol, eau, memoire };
  }

  // écart d'un lac à son niveau naturel (relevé une fois par lac)
  ecart(e) {
    if (this.naturel?.e !== e) this.naturel = { e, dy: borner(e.y - niveauLac(e, this.autour(e.id, true).sol), [-ECART, ECART]) };
    return this.naturel.dy;
  }

  choisir(type) {
    this.finir();
    this.type = type;
    this.aPoser = true;
    this.sel = null;
    this.o.majPanneau();
  }

  dire(texte) {
    this.g.ui?.toast(texte);
  }

  // ---------------------------------------------------------------------------
  pointeurBas(p) {
    this.finir();
    this.o.c.captureGlisser = true;
    if (this.aPoser) {
      if (COUCHE.eaux.length >= EAUX_MAX) return void this.dire(`${EAUX_MAX} lacs et cours d’eau au plus.`);
      if (MODELES_EAU[this.type].t === 'lac') this.poserLac(p);
      else this.trait = [[p.x, p.z]];
      return;
    }
    const e = eauSous(COUCHE.eaux, p.x, p.z, 2);
    this.sel = e?.id || null;
    if (e) {
      this.prise = { x: p.x, y: p.y, z: p.z, e };
      if (e.t === 'cours') this.prise.k = e.pts.reduce((m, q, k) => (Math.hypot(q[0] - p.x, q[1] - p.z) < Math.hypot(e.pts[m][0] - p.x, e.pts[m][1] - p.z) ? k : m), 0);
    }
    this.o.majPanneau();
  }

  pointeurHaut() {
    this.o.c.captureGlisser = false;
    this.prise = null;
    const T = this.trait;
    this.trait = null;
    if (T) this.poserCours(T);
    this.finir();
  }

  neuve(e) {
    const id = `e-${Date.now().toString(36)}${hasard().toString(36).slice(0, 3)}`;
    this.ed = { id, index: COUCHE.eaux.length, avant: null, boite: null, vieilles: COUCHE.eaux };
    this.sel = id;
    this.aPoser = false;
    this.montrer(creerEau({ ...e, id }));
    if (this.finir()) this.g.audio?.pop?.(1);
    this.graine = hasard();
  }

  poserLac(p) {
    const { dy, ...m } = this.neuves[this.type];
    const L = creerEau({ ...m, id: 'essai', x: p.x, z: p.z, y: 1, graine: this.graine });
    const A = this.autour(null, true);
    const y = niveauLac(L, A.sol) + dy;
    if (A.memoire.manque) return void this.dire(REFUS.charge);
    this.neuve({ ...L, y });
  }

  poserCours(trait) {
    const { l, p } = this.neuves[this.type];
    const A = this.autour(null);
    const T = tracer(trait, { l, sol: A.sol, eau: A.eau });
    if (A.memoire.manque) return void this.dire(REFUS.charge);
    if (T.refus) return void this.dire(REFUS[T.refus]);
    this.neuve({ t: 'cours', l, p, plein: T.plein, pts: T.pts });
  }

  // clic tenu sur une eau : point du plan horizontal passant par le point saisi
  glisser(ptr) {
    const G = this.prise;
    const { origin: o, direction: d } = this.o.c.rayon(ptr.x, ptr.y);
    if (d.y > -0.01) return;
    const t = (G.y - o.y) / d.y;
    if (t <= 0 || t > 12000) return;
    const dx = o.x + d.x * t - G.x;
    const dz = o.z + d.z * t - G.z;
    if (!this.ed && Math.hypot(dx, dz) < 2) return;
    if (G.e.t === 'lac') this.regler({ x: G.e.x + dx, z: G.e.z + dz });
    else this.regler({ pts: tirer(G.e.pts, G.k, dx, dz, Math.max(60, G.e.l * 3, traceCours(G.e).long * 0.15)) });
  }

  // curseur, déplacement, coude : montré à la prochaine image (update), envoyé au lâcher (finir)
  regler(q) {
    const e = this.eau;
    if (this.aPoser || !e) {
      const N = this.neuves[this.type];
      if (q.l && q.p === undefined) q = { ...q, p: (N.p / profondeurDe(N.l)) * profondeurDe(q.l) };
      Object.assign(N, q);
      return void this.o.majPanneau();
    }
    this.ed ||= { id: e.id, index: COUCHE.eaux.indexOf(e), avant: e, boite: null, vieilles: COUCHE.eaux, dy: e.t === 'lac' ? this.ecart(e) : 0 };
    this.voulu = { ...this.voulu, ...q };
    this.o.majPanneau();
  }

  supprimer() {
    this.finir();
    const e = this.eau;
    if (!e) return;
    this.ed = { id: e.id, index: COUCHE.eaux.indexOf(e), avant: e, boite: null, vieilles: COUCHE.eaux };
    this.montrer(null);
    this.sel = null;
    this.finir();
  }

  appliquer() {
    const E = this.ed;
    const V = this.voulu;
    if (!E || !V) return;
    this.voulu = null;
    const e = COUCHE.eaux.find((q) => q.id === E.id);
    const A = this.autour(E.id, e.t === 'lac');
    if (V.dy !== undefined) E.dy = V.dy;
    const n = { ...e, ...V };
    if (e.t === 'lac') {
      const L = creerEau(n);
      const y = niveauLac(L, A.sol) + E.dy;
      // place pas chargée : le lac garde son niveau
      n.y = A.memoire.manque ? e.y : y;
    } else {
      if (V.l && V.p === undefined) n.p = (e.p / profondeurDe(e.l)) * profondeurDe(V.l);
      if (V.pts || V.l) {
        const T = niveler(n.pts, { l: n.l, sol: A.sol, eau: A.eau });
        if (!A.memoire.manque) Object.assign(n, { pts: T.pts, plein: T.plein });
      }
    }
    E.manque = A.memoire.manque;
    const eau = creerEau(n);
    if (eau.t === 'lac') this.naturel = { e: eau, dy: E.dy };
    this.montrer(eau);
  }

  montrer(e) {
    const t0 = performance.now();
    const E = this.ed;
    const boite = poserEau(COUCHE, E.id, e, E.index);
    if (!boite) return;
    E.boite = unirBoites(E.boite, boite);
    this.apercu(boite, true);
    this.o.noter(t0);
  }

  apercu(boite, direct = false) {
    this.g.islands.apercuFormes(boite, true);
    this.o.salirLarge(boite);
    // les chênes suivent quelques fois par seconde ; reliefPret les repose à la fin
    const t = performance.now();
    if (direct && t < (this.tChenes || 0)) return;
    this.g.chenes?.reposer(boite);
    const fin = performance.now();
    this.tChenes = fin + Math.max(200, (fin - t) * 15);
  }

  // lieux et objets sur lesquels l'eau ne passe pas : [[x, z, rayon, nom]]
  objets() {
    const out = [];
    for (const [id, v] of this.g.poses?.vues || []) {
      const nom = v.m?.nom || v.m?.id || id;
      if (!DANS_EAU.test(`${nom} ${v.m?.id || ''}`)) out.push([v.x, v.z, (v.r || 1) * 0.7, nom]);
    }
    for (const e of this.g.islands.entries.values()) {
      for (const p of e.plan?.pois || []) if (p.r) out.push([e.desc.x + p.x, e.desc.z + p.z, p.r * 0.85, p.label || p.type]);
    }
    for (const m of Object.values(MOBILIER)) for (const [x, z] of Array.isArray(m) ? m : [[m.x, m.z]]) out.push([x, z, 1, 'la place de départ']);
    out.push([PORT.ponton.x, PORT.ponton.z0, 4, 'le port']);
    return out;
  }

  // curseur ou souris lâchés : vérifié, puis au Worker, à l'historique, au fichier. Faux si l'eau est refusée
  finir() {
    if (!this.ed) return true;
    this.appliquer();
    const E = this.ed;
    this.ed = null;
    this.voulu = null;
    if (!E.boite) return true;
    let apres = COUCHE.eaux.find((e) => e.id === E.id) || null;
    const refus = apres && (E.manque ? REFUS.charge : refusEau(apres, this.autour(E.id).lire, this.objets()));
    if (refus) {
      this.apercu(poserEau(COUCHE, E.id, E.avant, E.index));
      this.dire(refus);
      if (!E.avant) {
        this.sel = null;
        this.aPoser = true;
      }
      apres = E.avant;
    }
    const ops = [];
    if (JSON.stringify(apres) !== JSON.stringify(E.avant)) {
      ops.push({ t: 'eau', id: E.id, index: E.index, avant: E.avant, apres });
      for (const c of coursRelies(COUCHE.eaux, E.avant, apres)) {
        const A = this.autour(c.id);
        const T = niveler(c.pts, { l: c.l, sol: A.sol, eau: A.eau });
        const n = creerEau({ ...c, pts: T.pts, plein: T.plein });
        if (A.memoire.manque || JSON.stringify(n) === JSON.stringify(c)) continue;
        const index = COUCHE.eaux.indexOf(c);
        const b = poserEau(COUCHE, c.id, n, index);
        this.apercu(b);
        E.boite = unirBoites(E.boite, b);
        ops.push({ t: 'eau', id: c.id, index, avant: c, apres: n });
      }
    }
    if (ops.length) {
      this.envoyer(E.boite, E.vieilles);
      const nom = nomEau(apres || E.avant);
      this.o.c.pousser(!E.avant ? `Poser : ${nom}` : apres ? `Régler : ${nom}` : `Retirer : ${nom}`, ops);
    }
    this.o.majPanneau();
    return !refus;
  }

  envoyer(boite, vieilles) {
    const vieille = creerCouche();
    vieille.carreaux = COUCHE.carreaux;
    vieille.formes = COUCHE.formes;
    vieille.eaux = vieilles;
    this.o.envoyer([], boite, vieille, true);
    // bateau resté dans une eau retirée
    const S = this.g.sailing;
    if (S && niveauEaux(vieilles, S.pos.x, S.pos.z) > 0 && !niveauEaux(COUCHE.eaux, S.pos.x, S.pos.z)) this.o.degagerBateau(true);
  }

  // annuler ou refaire (Creation.executer)
  appliquerOp(op, annule) {
    const vieilles = COUCHE.eaux;
    const q = annule ? op.avant : op.apres;
    const boite = poserEau(COUCHE, op.id, q && creerEau(q), op.index);
    if (!boite) return;
    this.apercu(boite);
    this.envoyer(boite, vieilles);
    this.o.majPanneau();
  }

  update(ptr) {
    const p = this.o.point;
    if (this.trait && p) {
      const [x, z] = this.trait.at(-1);
      if (Math.hypot(p.x - x, p.z - z) > 2) this.trait.push([p.x, p.z]);
    }
    if (this.prise && ptr) this.glisser(ptr);
    if (this.voulu) this.appliquer();
  }

  touche(code) {
    if (code === 'Delete' || code === 'Backspace') this.supprimer();
    else if (code === 'KeyR' || code === 'KeyF') {
      const k = code === 'KeyR' ? 1.1 : 1 / 1.1;
      const R = this.reglages;
      this.regler(R.t === 'lac' ? { r: borner(R.r * k, RAYON_LAC) } : { l: borner(R.l * k, LARGEUR) });
      this.finir();
    } else return false;
    return true;
  }

  // tracés à dessiner au sol : [{ pts: [[x, z]], ferme }] ; le premier est l'eau choisie ou à poser
  contours(p) {
    const out = [];
    const bord = (e) => {
      if (e.t === 'lac') return { pts: contourLac(e, 96), ferme: true };
      const { P, demi } = traceCours(e);
      const rive = (c) => P.map(([x, z], k) => {
        const a = P[Math.max(0, k - 1)];
        const b = P[Math.min(P.length - 1, k + 1)];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [x - ((b[1] - a[1]) / d) * demi[k] * c, z + ((b[0] - a[0]) / d) * demi[k] * c];
      });
      return { pts: [...rive(1), ...rive(-1).reverse()], ferme: true };
    };
    if (this.trait) {
      out.push({ pts: p ? [...this.trait, [p.x, p.z]] : this.trait, ferme: false });
      return out;
    }
    if (this.aPoser) {
      const m = this.neuves[this.type];
      if (!p) return out;
      // lac : sa vraie rive ; cours d'eau : un rond de sa largeur
      out.push({ pts: contourLac(creerEau({ id: 'essai', a: 1, y: 1, ...m, t: 'lac', r: m.t === 'lac' ? m.r : Math.max(RAYON_LAC[0], m.l / 2), p: 1, x: p.x, z: p.z, graine: this.graine }), 96), ferme: true });
      return out;
    }
    const e = this.eau;
    if (e) out.push(bord(e));
    const f = !this.prise && p && eauSous(COUCHE.eaux, p.x, p.z, 2);
    if (f && f.id !== this.sel) out.push(bord(f));
    return out;
  }

  // ---------------------------------------------------------------------------
  // Panneau
  zone(racine, { el, curseur, log, exp }) {
    const ui = (this.ui = { racine: el('div') });
    const grille = el('div', 'display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin:4px 0');
    ui.types = Object.entries(MODELES_EAU).map(([t, { nom }], k) => {
      const b = el('button', `grid-column:span ${k < 2 ? 3 : 2};cursor:pointer;border:0;border-radius:7px;padding:5px 2px;font:inherit;font-size:12px`, nom);
      b.title = k < 2 ? `${nom} : un clic` : `${nom} : bouton tenu, dessine le trajet`;
      b.addEventListener('click', () => {
        this.choisir(t);
        b.blur();
      });
      grille.append(b);
      return [b, t];
    });
    ui.titre = el('div', 'font-weight:700;margin-top:6px');
    ui.racine.append(grille, ui.titre);
    const fini = () => this.finir();
    const lac = (maj) => Object.assign(maj, { pour: 'lac' });
    const cours = (maj) => Object.assign(maj, { pour: 'cours' });
    const R = () => this.reglages;
    // valeur neutre quand le curseur n'est pas montré (il ne concerne pas l'eau choisie)
    const v = (nom, defaut) => R()[nom] ?? defaut;
    const c = (nom, lire, ecrire, texte) => curseur(nom, lire, ecrire, texte, ui.racine, fini);
    ui.curseurs = [
      lac(c('Largeur', () => log(RAYON_LAC, v('r', 90)), (t) => this.regler({ r: exp(RAYON_LAC, t) }), () => `${fmt(v('r', 90) * 2)} m`)),
      lac(c('Longueur', () => (v('a', 1) - 1) / (ALLONGE_LAC[1] - 1), (t) => this.regler({ a: 1 + t * (ALLONGE_LAC[1] - 1) }), () => `${fmt(Math.min(LONG_LAC_MAX, v('r', 90) * v('a', 1)) * 2)} m`)),
      lac(c('Rotation', () => v('rot', 0) / (Math.PI * 2), (t) => this.regler({ rot: Math.min(t, 0.999) * Math.PI * 2 }), () => `${fmt((v('rot', 0) * 180) / Math.PI)}°`)),
      lac(c('Niveau', () => (v('dy', 0) + ECART) / (2 * ECART), (t) => this.regler({ dy: Math.abs(t - 0.5) < 0.012 ? 0 : (t * 2 - 1) * ECART }), () => {
        const d = v('dy', 0);
        return Math.abs(d) < 0.05 ? 'naturel' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 1)} m`;
      })),
      cours(c('Largeur', () => log(LARGEUR, v('l', 14)), (t) => this.regler({ l: exp(LARGEUR, t) }), () => `${fmt(v('l', 14))} m`)),
      c('Profondeur', () => log(PROFONDEUR, v('p', 2)), (t) => this.regler({ p: exp(PROFONDEUR, t) }), () => `${fmt(v('p', 2), 1)} m`),
    ];
    const ligne = (ui.actions = el('div', 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px'));
    const action = (nom, titre, f) => {
      const b = el('button', 'cursor:pointer;border:0;border-radius:7px;padding:5px 4px;font:inherit;background:rgba(255,255,255,.12);color:#f4ecdc', nom);
      b.title = titre;
      b.addEventListener('click', () => {
        f();
        b.blur();
      });
      ligne.append(b);
      return b;
    };
    ui.rive = action('Autre rive', 'Même place, même taille, autre contour', () => {
      this.regler({ graine: hasard() });
      this.finir();
    });
    action('Retirer', 'Retirer cette eau (Suppr)', () => this.supprimer());
    ui.racine.append(ligne);
    racine.append(ui.racine);
  }

  majPanneau(visible, allumer) {
    const { ui } = this;
    if (!ui) return;
    ui.racine.style.display = visible ? '' : 'none';
    if (!visible) return;
    const e = this.aPoser ? null : this.eau;
    for (const [b, t] of ui.types) allumer(b, this.aPoser && t === this.type);
    ui.titre.textContent = e ? `Choisi : ${nomEau(e)}` : this.aPoser ? `À poser : ${MODELES_EAU[this.type].nom}` : 'Aucune eau choisie';
    const { t } = this.reglages;
    const reglable = this.aPoser || !!e;
    for (const maj of ui.curseurs) {
      const montre = !maj.pour || maj.pour === t;
      maj.ligne.style.display = montre ? 'flex' : 'none';
      maj.ligne.style.opacity = reglable ? '1' : '0.35';
      maj.ligne.style.pointerEvents = reglable ? '' : 'none';
      if (montre) maj();
    }
    ui.actions.style.display = e ? 'grid' : 'none';
    ui.rive.style.display = e?.t === 'lac' ? '' : 'none';
  }

  info() {
    if (this.trait) return 'Dessine le trajet, puis relâche. Pour finir en mer, continue jusque dans l’eau.';
    if (this.aPoser) {
      return MODELES_EAU[this.type].t === 'lac'
        ? 'Clique pour poser. Tu pourras le régler et le déplacer ensuite.'
        : 'Tiens le bouton et dessine le trajet, du haut vers le bas ou l’inverse : l’eau coule toujours vers le bas.';
    }
    const e = this.eau;
    if (!e) return COUCHE.eaux.length ? 'Clique sur un lac ou un cours d’eau pour le choisir, ou prends un modèle à poser.' : 'Choisis un modèle à poser.';
    if (e.t === 'lac') return `Surface à ${fmt(e.y, 1)} m d’altitude, ${fmt(e.p, 1)} m d’eau au plus profond.${this.deborde(e) ? ' Il déborde sur un côté : baisse le niveau, ou éloigne-le du creux voisin.' : ''}`;
    return this.portrait(e);
  }

  // rive plus basse que l'eau quelque part (près d'une rivière d'origine, la digue s'efface) ; pas pendant un réglage
  deborde(L) {
    if (this.ed) return false;
    return contourLac(L, 48, 5).filter(([x, z]) => {
      const h = this.g.islands.heightAt(x, z);
      return h !== null && h < L.y - 0.15 && !niveauEaux(COUCHE.eaux, x, z);
    }).length > 1;
  }

  // cours d'eau en une phrase : longueur, dénivelé, arrivée, gorge
  portrait(e) {
    if (this.vu?.e === e && this.vu.liste === COUCHE.eaux) return this.vu.texte;
    const A = this.autour(e.id);
    const { P, long } = traceCours(e);
    const [x, z, y] = P.at(-1);
    const fin = y < 0 ? 'se jette dans la mer' : A.eau(x, z) > 0 ? 'rejoint une autre eau' : 's’arrête sans rejoindre d’eau : prolonge-le en dessinant depuis son bout';
    const gorge = Math.max(...P.filter((q) => q[2] > 0).map((q) => A.sol(q[0], q[1]) - q[2]), 0);
    const texte = `${fmt(long)} m de long, ${fmt(P[0][2] - Math.max(0, y))} m de descente ; ${fin}.${gorge > 12 ? ` Il creuse une gorge de ${fmt(gorge)} m.` : ''}`;
    this.vu = { e, liste: COUCHE.eaux, texte };
    return texte;
  }

  get aide() {
    if (!this.aPoser) return 'Clic : choisir · Clic tenu : déplacer ou courber · Suppr : retirer';
    return MODELES_EAU[this.type].t === 'lac' ? 'Clic : poser' : 'Clic tenu : dessiner le trajet';
  }
}
