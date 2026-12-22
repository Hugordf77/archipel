// Atelier du monde, mode « Formes » du pinceau (OutilMonde.js ; docs/atelier-monde/PLAN.md, 3b) : poser une montagne,
// une chaîne, une colline, un plateau, une cuvette, un volcan, un piton ou des dunes, puis les régler en direct.
//
// - Un type choisi, un clic : la forme est posée et sélectionnée. Ses curseurs la refont à chaque image.
// - Clic sur une forme : sélectionnée ; clic tenu : déplacée. Suppr : retirée. R / F : plus large, plus étroite.
// - La forme contourne, en talus, les objets posés, les lieux et les bords de l'eau (`gardes`, formes.js). Un objet
//   posé après elle, dessus, n'y creuse pas de trou quand on la règle : il est signalé dans « À vérifier ».
// - Historique : { t: 'forme', id, index, avant, apres }, une entrée par pose, par déplacement ou par curseur lâché.
import { COUCHE } from '../../world/edition/terrain.js';
import { creerCouche, poserForme, unirBoites } from '../../world/edition/couche.js';
import { TYPES, HAUTEUR, RAYON_FORME, ALLONGE, LONG_MAX, FORMES_MAX, creerForme, boiteForme } from '../../world/edition/formesDonnees.js';
import { appliquerFormes, grouperGardes, fonduForme } from '../../world/edition/formes.js';
import { PORT } from '../../world/depart.js';

const tirer = () => Math.floor(Math.random() * 1e9);
const fmt = (v) => Math.round(v).toLocaleString('fr-FR');

export class OutilFormes {
  constructor(outil) {
    this.o = outil;
    this.g = outil.g;
    this.type = 'mont';
    this.aPoser = true;
    // réglages de la prochaine forme, par type
    this.neuves = Object.fromEntries(Object.entries(TYPES).map(([t, { h, r, a }]) => [t, { h, r, a, rot: 0 }]));
    this.sel = null; // id de la forme sélectionnée
    this.ed = null; // réglage en cours : { id, index, avant, boite, vieilles }
    this.voulu = null; // changements à montrer à la prochaine image
    this.prise = null; // déplacement : { x, y, z, fx, fz }
  }

  get forme() {
    return COUCHE.formes.find((f) => f.id === this.sel) || null;
  }

  // réglages montrés par les curseurs
  get reglages() {
    const f = this.forme;
    return f && !this.aPoser ? { ...f, ...this.voulu } : { t: this.type, ...this.neuves[this.type] };
  }

  choisir(t) {
    this.finir();
    this.type = t;
    this.aPoser = true;
    this.sel = null;
    this.o.majPanneau();
  }

  // forme sous un point : la sélectionnée d'abord, sinon la plus petite
  sous(p) {
    if (!p) return null;
    const dedans = COUCHE.formes.filter((f) => {
      const c = Math.cos(f.rot);
      const s = Math.sin(f.rot);
      const dx = p.x - f.x;
      const dz = p.z - f.z;
      return Math.hypot((dx * c + dz * s) / (f.r * f.a), (dz * c - dx * s) / f.r) < 0.95;
    });
    return dedans.find((f) => f.id === this.sel) || dedans.sort((a, b) => a.r * a.r * a.a - b.r * b.r * b.a)[0] || null;
  }

  // ---------------------------------------------------------------------------
  pointeurBas(p) {
    this.finir();
    this.o.c.captureGlisser = true;
    if (this.aPoser) return void this.poser(p);
    const f = this.sous(p);
    this.sel = f?.id || null;
    if (f) this.prise = { x: p.x, y: p.y, z: p.z, fx: f.x, fz: f.z };
    this.o.majPanneau();
  }

  pointeurHaut() {
    this.prise = null;
    this.o.c.captureGlisser = false;
    this.finir();
  }

  // déplacement : point du plan horizontal passant par le point saisi (viser le sol ferait courir la forme après elle-même)
  glisser(ptr) {
    const G = this.prise;
    const { origin: o, direction: d } = this.o.c.rayon(ptr.x, ptr.y);
    if (d.y > -0.01) return;
    const t = (G.y - o.y) / d.y;
    if (t <= 0 || t > 12000) return;
    const x = G.fx + o.x + d.x * t - G.x;
    const z = G.fz + o.z + d.z * t - G.z;
    if (this.ed || Math.hypot(x - G.fx, z - G.fz) > 2) this.regler({ x, z });
  }

  poser(p) {
    const isl = this.g.islands;
    if (isl.solDeBase(p.x, p.z) === null) return void this.g.ui?.toast('Relief pas encore chargé ici : zoome ou attends un instant.');
    if (COUCHE.formes.length >= FORMES_MAX) return void this.g.ui?.toast(`${FORMES_MAX} formes au plus.`);
    const id = `f-${Date.now().toString(36)}${tirer().toString(36).slice(0, 3)}`;
    this.ed = { id, index: COUCHE.formes.length, avant: null, boite: null, vieilles: COUCHE.formes };
    this.voulu = { t: this.type, ...this.neuves[this.type], x: p.x, z: p.z, graine: tirer() };
    this.sel = id;
    this.aPoser = false;
    this.appliquer();
    this.finir();
    this.g.audio?.pop?.(1);
  }

  // curseur ou déplacement : montré à la prochaine image (update), envoyé au lâcher (finir)
  regler(q) {
    const f = this.forme;
    if (this.aPoser || !f) {
      Object.assign(this.neuves[this.type], q);
      return void this.o.majPanneau();
    }
    this.ed ||= { id: f.id, index: COUCHE.formes.indexOf(f), avant: f, boite: null, vieilles: COUCHE.formes };
    this.voulu = { ...this.voulu, ...q };
    this.o.majPanneau();
  }

  supprimer() {
    this.finir();
    const f = this.forme;
    if (!f) return;
    this.ed = { id: f.id, index: COUCHE.formes.indexOf(f), avant: f, boite: null, vieilles: COUCHE.formes };
    this.montrer(null);
    this.sel = null;
    this.finir();
  }

  appliquer() {
    const E = this.ed;
    const V = this.voulu;
    if (!E || !V) return;
    this.voulu = null;
    const f = COUCHE.formes.find((q) => q.id === E.id);
    const n = creerForme({ ...f, ...V, id: E.id, gardes: [] });
    // sol sous le centre, sans cette forme ni le pinceau (il s'ajoute par-dessus)
    if (!f || n.x !== f.x || n.z !== f.z) {
      const base = this.g.islands.solDeBase(n.x, n.z);
      n.y = base === null ? (f?.y ?? 0) : appliquerFormes(COUCHE.formes.slice(0, E.index), n.x, n.z, base);
    }
    n.gardes = this.gardes(n, E.avant);
    this.montrer(creerForme(n));
  }

  montrer(f) {
    const t0 = performance.now();
    const E = this.ed;
    const boite = poserForme(COUCHE, E.id, f, E.index);
    if (!boite) return;
    E.boite = unirBoites(E.boite, boite);
    this.apercu(boite, true);
    this.o.noter(t0);
  }

  apercu(boite, direct = false) {
    this.g.islands.apercuFormes(boite);
    this.o.salirLarge(boite);
    // pendant un réglage, les chênes suivent cinq fois par seconde, moins souvent sur une très grande forme
    // (reliefPret les repose à la fin)
    const t = performance.now();
    if (direct && t < (this.tChenes || 0)) return;
    this.g.chenes?.reposer(boite);
    const fin = performance.now();
    this.tChenes = fin + Math.max(200, (fin - t) * 15);
  }

  // objets, lieux et bords de l'eau que la forme contourne
  gardes(f, avant) {
    const m = fonduForme(f);
    const [x0, z0, x1, z1] = boiteForme(f);
    const b = [x0 - m, z0 - m, x1 + m, z1 + m];
    const surElle = (x, z) => avant && Math.abs(appliquerFormes([avant], x, z, avant.y) - avant.y) > 0.3;
    const objets = this.o.protections().filter(([x, z]) => !surElle(x, z));
    return grouperGardes([...objets, [PORT.ponton.x, PORT.ponton.z1, 70], ...this.g.islands.protegees(b)], b);
  }

  // curseur lâché, souris lâchée : au Worker, à l'historique, au fichier
  finir() {
    if (!this.ed) return;
    this.appliquer();
    const E = this.ed;
    this.ed = null;
    this.voulu = null;
    if (!E.boite) return;
    const apres = COUCHE.formes.find((f) => f.id === E.id) || null;
    this.envoyer(E.boite, E.vieilles);
    if (JSON.stringify(apres) !== JSON.stringify(E.avant)) {
      const nom = TYPES[(apres || E.avant).t].nom;
      this.o.c.pousser(!E.avant ? `Poser : ${nom}` : apres ? `Régler : ${nom}` : `Retirer : ${nom}`, [{ t: 'forme', id: E.id, index: E.index, avant: E.avant, apres }]);
    }
    this.o.majPanneau();
  }

  envoyer(boite, vieilles) {
    const vieille = creerCouche();
    vieille.carreaux = COUCHE.carreaux;
    vieille.formes = vieilles;
    vieille.eaux = COUCHE.eaux;
    this.o.envoyer([], boite, vieille, true);
  }

  // annuler ou refaire (Creation.executer)
  appliquerOp(op, annule) {
    const vieilles = COUCHE.formes;
    const q = annule ? op.avant : op.apres;
    const boite = poserForme(COUCHE, op.id, q && creerForme(q), op.index);
    if (!boite) return;
    this.apercu(boite);
    this.envoyer(boite, vieilles);
    this.o.majPanneau();
  }

  update(ptr) {
    if (this.prise && ptr) this.glisser(ptr);
    if (this.voulu) this.appliquer();
  }

  touche(code) {
    if (code === 'Delete' || code === 'Backspace') this.supprimer();
    else if (code === 'KeyR' || code === 'KeyF') {
      this.regler({ r: Math.max(RAYON_FORME[0], Math.min(RAYON_FORME[1], this.reglages.r * (code === 'KeyR' ? 1.1 : 1 / 1.1))) });
      this.finir();
    } else return false;
    return true;
  }

  // contours à dessiner : forme sélectionnée ou à poser, puis celle qui est sous la souris
  contours(p) {
    const out = [];
    const R = this.reglages;
    if (this.aPoser) {
      if (p) out.push({ ...R, x: p.x, z: p.z });
    } else if (this.forme) out.push({ ...R });
    const f = !this.aPoser && !this.prise && this.sous(p);
    if (f && f.id !== this.sel) out.push(f);
    return out;
  }

  // ---------------------------------------------------------------------------
  // Panneau
  zone(racine, { el, curseur, log, exp }) {
    const ui = (this.ui = { racine: el('div') });
    const grille = el('div', 'display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:4px 0');
    ui.types = Object.entries(TYPES).map(([t, { nom }]) => {
      const b = el('button', 'cursor:pointer;border:0;border-radius:7px;padding:5px 2px;font:inherit;font-size:12px', nom);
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
    const largeur = RAYON_FORME;
    ui.curseurs = [
      curseur('Hauteur', () => log(HAUTEUR, this.reglages.h), (t) => this.regler({ h: exp(HAUTEUR, t) }), () => `${fmt(this.reglages.h)} m`, ui.racine, fini),
      curseur('Largeur', () => log(largeur, this.reglages.r), (t) => this.regler({ r: exp(largeur, t) }), () => `${fmt(this.reglages.r * 2)} m`, ui.racine, fini),
      curseur('Longueur', () => (this.reglages.a - ALLONGE[0]) / (ALLONGE[1] - ALLONGE[0]), (t) => this.regler({ a: ALLONGE[0] + t * (ALLONGE[1] - ALLONGE[0]) }), () => `${fmt(Math.min(LONG_MAX, this.reglages.r * this.reglages.a) * 2)} m`, ui.racine, fini),
      curseur('Rotation', () => this.reglages.rot / (Math.PI * 2), (t) => this.regler({ rot: Math.min(t, 0.999) * Math.PI * 2 }), () => `${fmt((this.reglages.rot * 180) / Math.PI)}°`, ui.racine, fini),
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
    };
    action('Autre dessin', 'Même place, même taille, autre relief', () => {
      this.regler({ graine: tirer() });
      this.finir();
    });
    action('Retirer', 'Retirer cette forme (Suppr)', () => this.supprimer());
    ui.racine.append(ligne);
    racine.append(ui.racine);
  }

  majPanneau(visible, allumer) {
    const { ui } = this;
    if (!ui) return;
    ui.racine.style.display = visible ? '' : 'none';
    if (!visible) return;
    const f = this.aPoser ? null : this.forme;
    for (const [b, t] of ui.types) allumer(b, this.aPoser && t === this.type);
    ui.titre.textContent = f ? `Forme sélectionnée : ${TYPES[f.t].nom}` : this.aPoser ? `À poser : ${TYPES[this.type].nom}` : 'Aucune forme sélectionnée';
    const R = this.reglages;
    const reglable = this.aPoser || !!f;
    ui.curseurs.forEach((maj, k) => {
      maj();
      maj.ligne.style.opacity = reglable ? '1' : '0.35';
      maj.ligne.style.pointerEvents = reglable ? '' : 'none';
      if (k === 0) maj.nom.textContent = R.t === 'cuvette' ? 'Profondeur' : 'Hauteur';
    });
    ui.actions.style.display = f ? 'grid' : 'none';
  }

  info() {
    if (this.aPoser) return `Clique pour poser : ${TYPES[this.type].nom.toLowerCase()}. Tu pourras la régler et la déplacer ensuite.`;
    const f = this.forme;
    if (!f) return COUCHE.formes.length ? 'Clique sur une forme pour la choisir, ou prends un type à poser.' : 'Choisis un type à poser.';
    const y = this.extreme(f);
    const ou = f.t === 'cuvette' ? `Fond vers ${fmt(y)} m${y < 0 ? ' : la mer y entre' : ''}` : `Sommet vers ${fmt(y)} m`;
    return `${ou}.${f.gardes.length ? ' Elle contourne des objets, des lieux ou de l’eau.' : ''}`;
  }

  // altitude du sommet (du fond d'une cuvette), contournements compris : ils peuvent la rogner de moitié
  extreme(f) {
    if (this.mesure?.f === f) return this.mesure.y;
    const [x0, z0, x1, z1] = boiteForme(f);
    let y = f.y;
    for (let j = 1; j < 64; j++) {
      for (let i = 1; i < 64; i++) {
        const h = appliquerFormes([f], x0 + ((x1 - x0) * i) / 64, z0 + ((z1 - z0) * j) / 64, f.y);
        if (f.t === 'cuvette' ? h < y : h > y) y = h;
      }
    }
    this.mesure = { f, y };
    return y;
  }

  get aide() {
    return this.aPoser ? 'Clic : poser' : 'Clic : choisir · Clic tenu : déplacer · Suppr : retirer';
  }
}
