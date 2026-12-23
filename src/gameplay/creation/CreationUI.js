// Interface du mode Création (Creation.js) : bandeau du mode en haut de l'écran, panneau à droite
// (outils, vol, sélection, catalogue, palette des chemins, périmètres des PNJ, historique). DOM simple, styles en ligne.
import { STYLES, STYLE_IDS } from '../../world/chemins/autotile.js';
import { MATERIAUX, TUILES, PIERRE_CH, PLANCHE_CH, adoucir } from '../../models/kit/murs/appareils.js';
import { estMur } from '../poses.js';
import { ETENDUES } from '../faces.js';

const FOND = 'rgba(40,36,34,.88)';
const TEXTE = '#f4ecdc';
const MENTHE = '#9fdcc8';
const BEURRE = '#f6d78a';

const el = (tag, style = '', html = '') => {
  const d = document.createElement(tag);
  if (style) d.style.cssText = style;
  if (html) d.innerHTML = html;
  return d;
};
const bouton = (txt, onclick, style = '') => {
  const b = el('button', `cursor:pointer;border:0;border-radius:7px;padding:4px 8px;margin:2px 3px 2px 0;font:inherit;background:rgba(255,255,255,.12);color:${TEXTE};${style}`, txt);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    onclick();
    b.blur();
  });
  return b;
};
const actif = (b, on) => {
  b.style.background = on ? MENTHE : 'rgba(255,255,255,.12)';
  b.style.color = on ? '#2e3a36' : TEXTE;
};
const fmt = (v) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

// --- réglages d'une pièce de mur (STR-030 à STR-037) : matériau, longueur, hauteur, chaperon, couleurs ---
// Murs et remparts retirés du catalogue le 23/12/2026 (docs/menage-catalogue) : ces réglages et la « ligne de mur »
// (Creation.js) dorment en attendant un nouveau kit (étiquette « grille » de la fiche, estMur de poses.js).
const CHAPERONS = [[-1, 'Celui du matériau'], [0, 'Aucun'], [1, 'Tuiles'], [2, 'Dalles de pierre'], [3, 'Planche'], [4, 'Enduit arrondi']];
const HAUTEURS = { muret: [0.6, 0.8, 1, 1.2], pilier: [1, 1.5, 2, 2.5, 3], autre: [2, 2.5, 3] };
// couleurs réglables : paramètre, nom, couleur d'origine (selon le matériau et le chaperon)
function couleursMur(q, t) {
  const M = MATERIAUX[q.v | 0] || MATERIAUX[0];
  const c = q.c >= 0 ? q.c | 0 : M.chaperon;
  const ch = [null, TUILES[0], PIERRE_CH[0], PLANCHE_CH, MATERIAUX[5].pierres[0]][c];
  const out = [['cb', (q.v | 0) === 3 ? 'Poutres' : (q.v | 0) === 5 ? 'Enduit' : (q.v | 0) === 4 ? 'Planches' : 'Briques / pierres', M.pierres[0]]];
  out.push(['cj', (q.v | 0) === 3 ? 'Torchis' : (q.v | 0) === 5 ? 'Pisé (sous l’enduit)' : 'Joints', M.joint]);
  if (ch) out.push(['cc', 'Chaperon', ch]);
  if (t === 'mur_fenetre' && M.volet) out.push(['cv', 'Volets', M.volet]);
  return out;
}
const selectDe = (options, valeur, onchange) => {
  const s = el('select', 'flex:1;border-radius:6px;border:0;padding:2px;font:inherit');
  for (const [v, txt] of options) {
    const o = el('option');
    o.value = String(v);
    o.textContent = txt;
    s.append(o);
  }
  s.value = String(valeur);
  s.addEventListener('change', () => {
    onchange(s.value);
    s.blur();
  });
  return s;
};
// couleurs : case « personnalisée » et nuancier ; une couleur trop sombre est adoucie (DA : rien sous #3d3049)
function ajouterCouleurs(box, liste, q, changer) {
  const avec = (k, v) => changer({ ...q, [k]: v });
  for (const [k, nom, origine] of liste) {
    const perso = !!adoucir(q[k]);
    const caseP = el('input');
    caseP.type = 'checkbox';
    caseP.checked = perso;
    caseP.title = 'Couleur personnalisée';
    const nuancier = el('input', 'width:44px;height:22px;border:0;padding:0;background:none;cursor:pointer');
    nuancier.type = 'color';
    nuancier.value = perso ? adoucir(q[k]) : origine;
    nuancier.disabled = !perso;
    nuancier.style.opacity = perso ? '1' : '.45';
    caseP.addEventListener('change', () => {
      const r = { ...q };
      if (caseP.checked) r[k] = nuancier.value;
      else delete r[k];
      changer(r);
    });
    nuancier.addEventListener('change', () => avec(k, adoucir(nuancier.value) || nuancier.value));
    const d = el('label', 'display:flex;align-items:center;gap:6px;margin:3px 0;cursor:pointer');
    d.append(caseP, el('span', 'flex:1', nom), nuancier);
    box.append(d);
  }
}

// réglages d'une pièce de rempart (STR-038 courtine, STR-039 tour, STR-040 porte) ; cotes proposées (m)
const H_REMPART = { courtine: [4, 6, 8, 10, 12], tour: [6, 8, 10, 12], porte: [6, 8, 10] };
const EPAISSEURS = [1.2, 1.6, 2, 2.4];
const DIAMETRES = [3, 4, 5, 6];
function reglagesRempart(m, q, changer) {
  const t = m.ref.slice(13);
  const box = el('div', 'margin:6px 0;padding:6px 8px;border-radius:8px;background:rgba(159,220,200,.1);border:1px solid rgba(159,220,200,.35)');
  box.className = 'creation-reglages-mur';
  const ligne = (nom, ctrl) => {
    const d = el('div', 'display:flex;align-items:center;gap:6px;margin:3px 0');
    d.append(el('span', 'min-width:74px;opacity:.85', nom), ctrl);
    return d;
  };
  const avec = (k, v) => changer({ ...q, [k]: v });
  const proche = (liste, v, def) => (liste.includes(+v) ? +v : def);
  box.append(el('div', 'font-weight:600;margin-bottom:2px', 'Réglages du rempart'));
  box.append(ligne('Matériau', selectDe([[1, 'Pierre de taille'], [2, 'Moellons']], +q.v === 2 ? 2 : 1, (v) => {
    const r = { ...q, v: Number(v) };
    delete r.cb;
    delete r.cj;
    changer(r);
  })));
  const hs = H_REMPART[t] || H_REMPART.courtine;
  box.append(ligne('Hauteur', selectDe(hs.map((h) => [h, `${fmt(h)} m`]), proche(hs, q.h, hs[Math.floor(hs.length / 2)]), (v) => avec('h', Number(v)))));
  if (t === 'courtine') box.append(ligne('Longueur', selectDe([[1, '1 m'], [2, '2 m']], +q.l === 1 ? 1 : 2, (v) => avec('l', Number(v)))));
  if (t !== 'tour') box.append(ligne('Épaisseur', selectDe(EPAISSEURS.map((e) => [e, `${fmt(e)} m`]), proche(EPAISSEURS, q.e, 1.6), (v) => avec('e', Number(v)))));
  if (t === 'tour') {
    box.append(ligne('Diamètre', selectDe(DIAMETRES.map((d) => [d, `${fmt(d)} m`]), proche(DIAMETRES, q.d, 4), (v) => avec('d', Number(v)))));
    box.append(ligne('Forme', selectDe([[0, 'Ronde'], [1, 'Carrée']], +q.f === 1 ? 1 : 0, (v) => avec('f', Number(v)))));
    box.append(ligne('Toit', selectDe([[0, 'Terrasse'], [1, 'Poivrière']], +q.toit === 1 ? 1 : 0, (v) => avec('toit', Number(v)))));
  }
  box.append(ligne('Sommet', selectDe([[0, 'Parapet plein'], [1, 'Créneaux'], [2, 'Créneaux sur mâchicoulis']], q.c ?? 1, (v) => avec('c', Number(v)))));
  const M = MATERIAUX[+q.v === 2 ? 2 : 1];
  const couleurs = [['cb', 'Pierres', M.pierres[0]], ['cj', 'Joints', M.joint]];
  if (t === 'tour' && +q.toit === 1) couleurs.push(['cc', 'Toit', '#8fa3c4']);
  ajouterCouleurs(box, couleurs, q, changer);
  box.append(bouton('Couleurs d’origine', () => {
    const r = { ...q };
    for (const k of ['cb', 'cj', 'cc']) delete r[k];
    changer(r);
  }));
  return box;
}

// panneau de réglages ; m : fiche, q : paramètres (défauts compris), changer(params) : nouveaux paramètres
function reglagesMur(m, q, changer) {
  if (m.ref.startsWith('part:rempart_')) return reglagesRempart(m, q, changer);
  const t = m.ref.slice(5);
  const box = el('div', 'margin:6px 0;padding:6px 8px;border-radius:8px;background:rgba(159,220,200,.1);border:1px solid rgba(159,220,200,.35)');
  box.className = 'creation-reglages-mur';
  const ligne = (nom, ctrl) => {
    const d = el('div', 'display:flex;align-items:center;gap:6px;margin:3px 0');
    d.append(el('span', 'min-width:74px;opacity:.85', nom), ctrl);
    return d;
  };
  const avec = (k, v) => changer({ ...q, [k]: v });
  box.append(el('div', 'font-weight:600;margin-bottom:2px', 'Réglages du mur'));
  box.append(ligne('Matériau', selectDe(MATERIAUX.map((M, i) => [i, M.nom]), q.v | 0, (v) => {
    // un autre matériau repart de ses couleurs d'origine
    const r = { ...q, v: Number(v) };
    for (const k of ['cb', 'cj', 'cv']) delete r[k];
    changer(r);
  })));
  if (m.defaults && 'l' in m.defaults) box.append(ligne('Longueur', selectDe([[1, '1 m'], [2, '2 m']], +q.l === 1 ? 1 : 2, (v) => avec('l', Number(v)))));
  const hs = HAUTEURS[t] || HAUTEURS.autre;
  box.append(ligne('Hauteur', selectDe(hs.map((h) => [h, `${fmt(h)} m`]), hs.includes(+q.h) ? +q.h : hs[Math.floor(hs.length / 2)], (v) => avec('h', Number(v)))));
  box.append(ligne('Chaperon', selectDe(t === 'mur_chaperon' ? CHAPERONS.slice(2) : CHAPERONS, q.c ?? -1, (v) => {
    const r = { ...q, c: Number(v) };
    delete r.cc;
    changer(r);
  })));
  ajouterCouleurs(box, couleursMur(q, t), q, changer);
  box.append(bouton('Couleurs d’origine', () => {
    const r = { ...q };
    for (const k of ['cb', 'cj', 'cc', 'cv']) delete r[k];
    changer(r);
  }));
  return box;
}
const deg = (r) => `${Math.round(((((r * 180) / Math.PI) % 360) + 360) % 360)}°`;

export class CreationUI {
  constructor(c) {
    this.c = c;
    this.bandeau = null;
    this.panneau = null;
  }

  // bandeau du mode : en Création, permanent ; en revenant à l'Aventure, affiché 3 s
  afficherBandeau(creation) {
    clearTimeout(this.tBandeau);
    this.bandeau?.remove();
    const couleurs = creation ? `background:${BEURRE};color:#4a3b2c` : `background:${MENTHE};color:#2e3a36`;
    const b = el('div', `position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:60;padding:6px 14px;border-radius:999px;font:600 13px/1.3 system-ui,sans-serif;letter-spacing:.02em;pointer-events:none;box-shadow:0 3px 12px rgba(40,30,30,.25);${couleurs}`);
    b.className = 'creation-bandeau';
    b.textContent = creation ? 'MODE CRÉATION · sauvegarde de l’aventure verrouillée · K : revenir' : 'MODE AVENTURE';
    document.body.append(b);
    this.bandeau = b;
    if (!creation) {
      this.tBandeau = setTimeout(() => {
        b.remove();
        if (this.bandeau === b) this.bandeau = null;
      }, 3000);
    }
  }

  ouvrir() {
    this.afficherBandeau(true);
    const p = el('div', `position:fixed;top:52px;right:12px;z-index:55;width:310px;max-height:calc(100vh - 70px);overflow:auto;padding:10px 12px;border-radius:12px;background:${FOND};color:${TEXTE};font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 22px rgba(30,20,20,.3)`);
    p.className = 'creation-panneau';
    // le panneau garde la souris : pas de clic ni de glisser dans le monde à travers lui
    for (const ev of ['pointerdown', 'wheel']) p.addEventListener(ev, (e) => e.stopPropagation());
    const titre = el('div', 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px');
    // depuis la carte 3D (Atelier) : le pinceau seul, ni autres outils ni vol
    const carte = !!this.c.game.carte3d?.actif;
    if (carte) this.bandeau?.remove();
    titre.append(el('div', 'font-weight:700', carte ? 'Atelier du monde' : 'Mode Création'), bouton(carte ? 'Revenir à la carte (K)' : 'Revenir à l’aventure (K)', () => this.c.sortir(), `background:${MENTHE};color:#2e3a36`));
    p.append(titre);
    // outils
    const outils = el('div', 'margin:4px 0 8px');
    this.btnOutils = {};
    for (const [id, nom] of [['selection', '1 · Sélection'], ['pose', '2 · Pose'], ['chemins', '3 · Chemins'], ['pnj', '4 · PNJ'], ['ciel', '5 · Ciel'], ['monde', '6 · Monde']]) {
      const b = bouton(nom, () => this.c.choisirOutil(id));
      this.btnOutils[id] = b;
      outils.append(b);
    }
    p.append(outils);
    // vol
    const vol = el('div', 'padding:6px 0;border-top:1px solid rgba(255,255,255,.12)');
    const ligneV = el('div', 'display:flex;align-items:center;gap:8px');
    this.curseurV = el('input');
    this.curseurV.type = 'range';
    this.curseurV.min = '0';
    this.curseurV.max = '1';
    this.curseurV.step = '0.001';
    this.curseurV.style.flex = '1';
    // échelle logarithmique de 1 à 200 m/s
    this.curseurV.addEventListener('input', () => this.c.regler({ vitesse: Math.exp(Math.log(200) * Number(this.curseurV.value)) }));
    this.txtV = el('span', 'min-width:62px;text-align:right');
    ligneV.append(el('span', '', 'Vitesse'), this.curseurV, this.txtV);
    const coll = el('label', 'display:flex;align-items:center;gap:6px;margin-top:4px;cursor:pointer');
    this.caseColl = el('input');
    this.caseColl.type = 'checkbox';
    this.caseColl.addEventListener('change', () => this.c.regler({ collisions: this.caseColl.checked }));
    coll.append(this.caseColl, el('span', '', 'Collisions (sol et murs)'));
    vol.append(ligneV, coll, el('div', 'opacity:.7;font-size:12px;margin-top:3px', 'ZQSD voler · Espace monter · C descendre · Maj turbo · Alt lent · Page ↑↓ vitesse'));
    p.append(vol);
    // contenu de l'outil
    if (carte) outils.style.display = vol.style.display = 'none';
    this.zone = el('div', 'padding:6px 0;border-top:1px solid rgba(255,255,255,.12)');
    p.append(this.zone);
    // historique
    const histo = el('div', 'padding-top:6px;border-top:1px solid rgba(255,255,255,.12);display:flex;align-items:center;gap:4px;flex-wrap:wrap');
    this.btnAnnuler = bouton('Annuler (Ctrl+Z)', () => this.c.annuler());
    this.btnRefaire = bouton('Rétablir (Ctrl+Maj+Z)', () => this.c.refaire());
    histo.append(this.btnAnnuler, this.btnRefaire);
    p.append(histo);
    document.body.append(p);
    this.panneau = p;
    this.majVol();
    this.majHisto();
    this.majOutil();
  }

  fermer() {
    this.panneau?.remove();
    this.panneau = null;
    this.infoSel = this.infoSurvol = this.infoPose = this.infoPnj = null;
    this.afficherBandeau(false);
  }

  majVol() {
    if (!this.panneau) return;
    this.curseurV.value = String(Math.log(this.c.vitesse) / Math.log(200));
    this.txtV.textContent = `${fmt(this.c.vitesse)} m/s`;
    this.caseColl.checked = this.c.collisions;
  }

  majHisto() {
    if (!this.panneau) return;
    const a = this.c.pile[this.c.pile.length - 1];
    const r = this.c.refaites[this.c.refaites.length - 1];
    this.btnAnnuler.disabled = !a;
    this.btnRefaire.disabled = !r;
    this.btnAnnuler.style.opacity = a ? '1' : '.45';
    this.btnRefaire.style.opacity = r ? '1' : '.45';
    this.btnAnnuler.textContent = a ? `Annuler : ${a.nom} (Ctrl+Z) · ${this.c.pile.length}` : 'Annuler (Ctrl+Z)';
  }

  majOutil() {
    if (!this.panneau) return;
    for (const [id, b] of Object.entries(this.btnOutils)) actif(b, id === this.c.outil);
    this.infoSel = this.infoSurvol = this.infoPose = this.infoPnj = null;
    this.zone.replaceChildren();
    if (this.c.outil === 'selection') this.zoneSelection();
    else if (this.c.outil === 'pose') this.zonePose();
    else if (this.c.outil === 'pnj') this.zonePnj();
    else if (this.c.outil === 'ciel') this.c.ciel.zone(this.zone);
    else if (this.c.outil === 'monde') this.c.monde.zone(this.zone);
    else this.zoneChemins();
  }

  // --- Sélection ---
  zoneSelection() {
    this.infoSurvol = el('div', 'opacity:.75;min-height:18px');
    this.infoSel = el('div', 'margin-top:4px');
    this.zone.append(this.infoSurvol, this.infoSel, el('div', 'opacity:.7;font-size:12px;margin-top:6px', 'Survol : surbrillance · clic : sélectionner · Suppr : supprimer · G : déplacer · H : dupliquer · R : tourner (pose) · Échap : lâcher'));
    this.majSelection();
  }

  majSurvol() {
    if (!this.infoSurvol) return;
    const d = this.c.decrire(this.c.survol);
    this.infoSurvol.textContent = d ? `Survol : ${d.id} · ${d.nom}` : 'Survol : —';
  }

  majSelection() {
    if (!this.infoSel) return;
    const d = this.c.decrire(this.c.selection);
    this.infoSel.replaceChildren();
    if (this.c.port) {
      this.infoSel.append(el('div', `color:${BEURRE};font-weight:600`, `${this.c.port.mode === 'deplacer' ? 'Déplacer' : 'Dupliquer'} : ${this.c.port.modele}`), el('div', 'opacity:.8', 'Clic : poser ici · R : tourner · Échap : lâcher'));
      return;
    }
    if (!d) {
      this.infoSel.append(el('div', 'opacity:.6', 'Rien de sélectionné.'));
      return;
    }
    const box = el('div', `padding:6px 8px;border-radius:8px;background:rgba(246,215,138,.14);border:1px solid ${BEURRE}`);
    box.className = 'creation-selection';
    box.append(
      el('div', 'font-weight:700', `${d.id} · ${d.nom}`),
      el('div', 'opacity:.75;font-size:12px', d.genre),
      el('div', '', `Position : ${fmt(d.x)} ; ${fmt(d.y)} ; ${fmt(d.z)}`),
      el('div', '', `Rotation : ${d.rot === null ? '—' : deg(d.rot)}`),
    );
    const actions = el('div', 'margin-top:4px');
    actions.append(bouton('Déplacer (G)', () => this.c.porter('deplacer')), bouton('Dupliquer (H)', () => this.c.porter('dupliquer')), bouton('Supprimer (Suppr)', () => this.c.supprimer(), 'background:#f4a28c;color:#3d2a26'));
    box.append(actions);
    // pièce de mur posée : ses réglages se changent sur place (Ctrl+Z les remet)
    const s = this.c.selection;
    const P = this.c.game.poses;
    const pose = s?.type === 'pose' ? P.poses.find((q) => q.id === s.id) : null;
    const m = pose && P.reg?.BY_ID.get(pose.modele);
    if (m && estMur(m)) box.append(reglagesMur(m, { ...P.reg.defaultParams(m), ...pose.params }, (r) => this.c.reglerSelection(r)));
    // bâtiment ou objet posé (ou lieu généré) : mode Faces
    else if (s?.type === 'pose' || s?.type === 'lieu') box.append(this.zoneFaces(pose));
    this.infoSel.append(box);
  }

  // --- Mode Faces : chaque face de la pose sélectionnée ---
  zoneFaces(pose) {
    const F = this.c.faces;
    const z = el('div', 'margin-top:6px;padding-top:6px;border-top:1px solid rgba(246,215,138,.35)');
    z.className = 'creation-faces';
    const b = bouton(F.actif ? 'Faces (F) : actif' : (pose ? 'Modifier les faces (F)' : 'Personnaliser les faces (F)'), () => this.c.basculerFaces());
    actif(b, F.actif);
    z.append(b);
    if (!F.actif) {
      z.append(el('div', 'opacity:.7;font-size:12px', pose ? 'Choisir une face du bâtiment et changer sa couleur ou l’habiller d’un matériau en relief.' : 'Le lieu devient une pose au même endroit (Ctrl+Z le remet), puis ses faces se règlent une à une.'));
      return z;
    }
    if (!F.sel || !pose) {
      z.append(el('div', 'opacity:.8;margin-top:4px', 'Survol : la face en menthe · clic : la choisir · Échap : finir.'));
      return z;
    }
    const e = this.c.entreeFace() || {};
    const ligne = (nom, ctrl) => {
      const d = el('div', 'display:flex;align-items:center;gap:6px;margin:3px 0');
      d.append(el('span', 'min-width:74px;opacity:.85', nom), ctrl);
      return d;
    };
    const regler = (r) => this.c.reglerFace(r);
    const base = () => {
      const r = { ...e };
      delete r.o;
      delete r.t;
      delete r.m;
      return r;
    };
    // étendue de la face : face, pièce entière, toute la couleur
    const et = el('div', 'margin:4px 0');
    const m0 = e.m ?? F.etendue;
    ETENDUES.forEach((nom, i) => {
      const bt = bouton(nom, () => {
        F.etendue = i;
        if (e.o !== undefined) regler(base());
        else this.majSelection();
      });
      actif(bt, i === m0);
      et.append(bt);
    });
    z.append(el('div', 'font-weight:600;margin-top:4px', 'Face choisie'), et);
    // couleur de la face (sans habillage)
    const nuancier = (k, defaut, onc) => {
      const perso = !!e[k];
      const c = el('input');
      c.type = 'checkbox';
      c.checked = perso;
      const n = el('input', 'width:44px;height:22px;border:0;padding:0;background:none;cursor:pointer');
      n.type = 'color';
      n.value = e[k] || defaut;
      n.disabled = !perso;
      n.style.opacity = perso ? '1' : '.45';
      c.addEventListener('change', () => onc(c.checked ? n.value : null));
      n.addEventListener('change', () => onc(n.value));
      const d = el('span', 'display:flex;align-items:center;gap:6px');
      d.append(c, n);
      return d;
    };
    const avec = (k, val) => {
      const r = base();
      if (val) r[k] = val;
      else delete r[k];
      regler(r);
    };
    const v = e.v >= 0 ? e.v : -1;
    z.append(ligne('Matériau', selectDe([[-1, 'Aucun (couleur seule)'], ...MATERIAUX.map((M, i) => [i, `${M.nom} en relief`])], v, (val) => {
      const r = base();
      if (Number(val) >= 0) {
        r.v = Number(val);
        delete r.c;
      } else {
        delete r.v;
        delete r.cb;
        delete r.cj;
      }
      regler(r);
    })));
    if (v < 0) z.append(ligne('Couleur', nuancier('c', '#f2dfba', (val) => avec('c', val))));
    else {
      const M = MATERIAUX[v];
      z.append(ligne(v === 3 ? 'Poutres' : v === 4 ? 'Planches' : v === 5 ? 'Enduit' : 'Blocs', nuancier('cb', M.pierres[0], (val) => avec('cb', val))));
      z.append(ligne(v === 3 ? 'Torchis' : 'Joints', nuancier('cj', M.joint, (val) => avec('cj', val))));
      z.append(el('div', 'opacity:.7;font-size:12px', 'Relief sur les murs seulement (toits et sols : couleur des joints) ; fenêtres et poutres posées devant restent visibles.'));
    }
    z.append(bouton('Face d’origine', () => regler({}), 'background:#f4a28c;color:#3d2a26'));
    return z;
  }

  // --- Pose (catalogue) ---
  zonePose() {
    const P = this.c.game.poses;
    const filtre = el('input', 'width:100%;box-sizing:border-box;margin-bottom:6px;padding:4px 6px;border-radius:6px;border:0');
    filtre.type = 'search';
    filtre.placeholder = 'Filtrer (BAT-025, manoir…)';
    const liste = el('select', 'width:100%;border-radius:6px;border:0;padding:2px');
    liste.size = 9;
    this.infoPose = el('div', 'margin:6px 0;opacity:.9');
    const remplir = () => {
      const f = filtre.value.trim().toLowerCase();
      liste.replaceChildren();
      for (const m of P.reg?.MODELS || []) {
        if (m.status === 'retire' || !m.build) continue;
        const txt = `${m.id} · ${m.name}`;
        if (f && !txt.toLowerCase().includes(f)) continue;
        const o = el('option');
        o.value = m.id;
        o.textContent = txt;
        liste.append(o);
      }
      liste.value = P.modele;
    };
    filtre.addEventListener('input', remplir);
    liste.addEventListener('change', () => {
      // d'une pièce de mur à une autre : matériau, chaperon et couleurs sont gardés
      const avant = P.reg?.BY_ID.get(P.modele);
      const apres = P.reg?.BY_ID.get(liste.value);
      const garde = {};
      if (estMur(avant) && estMur(apres)) for (const k of ['v', 'c', 'cb', 'cj', 'cc', 'cv']) if (P.params[k] !== undefined) garde[k] = P.params[k];
      P.choisir(liste.value, garde);
      if (!estMur(apres)) this.c.basculerLigneMur(false);
      liste.blur();
      this.majReglagesPose();
      this.majPose();
    });
    this.zoneMur = el('div');
    P.registre().then(() => {
      remplir();
      this.majReglagesPose();
    });
    this.aidePose = el('div', 'opacity:.7;font-size:12px');
    this.zone.append(filtre, liste, this.infoPose, this.zoneMur, this.aidePose);
    this.majPose();
  }

  // réglages de la pièce de mur choisie (fantôme), aimant à la grille, ligne de mur
  majReglagesPose() {
    if (!this.zoneMur) return;
    const P = this.c.game.poses;
    const m = P.reg?.BY_ID.get(P.modele);
    this.zoneMur.replaceChildren();
    if (!estMur(m)) return;
    this.zoneMur.append(reglagesMur(m, { ...P.reg.defaultParams(m), ...P.params }, (r) => {
      P.choisir(P.modele, r);
      this.majReglagesPose();
      this.majPose();
    }));
    const caseA = el('input');
    caseA.type = 'checkbox';
    caseA.checked = P.aimant;
    caseA.addEventListener('change', () => {
      P.aimant = caseA.checked;
      P.choisir(P.modele, P.params);
      this.majPose();
    });
    const caseL = el('input');
    caseL.type = 'checkbox';
    caseL.checked = this.c.ligneMur.actif;
    caseL.addEventListener('change', () => this.c.basculerLigneMur(caseL.checked));
    this.caseLigneMur = caseL;
    const lab = (c, txt) => {
      const d = el('label', 'display:flex;align-items:center;gap:6px;margin:3px 0;cursor:pointer');
      d.append(c, el('span', '', txt));
      return d;
    };
    this.zoneMur.append(lab(caseA, 'Aimanter à la grille (1 m, quarts de tour)'), lab(caseL, m.ref.startsWith('part:rempart_') ? 'Ligne de rempart (L)' : 'Ligne de mur (L)'));
    if (m.ref.startsWith('part:rempart_')) {
      const R = this.c.rempart;
      const d = el('div', 'display:flex;align-items:center;gap:6px;margin:3px 0');
      d.append(el('span', 'min-width:74px;opacity:.85', 'Tours'), selectDe([[0, 'Aux coins et aux bouts'], [6, 'Tous les 6 m'], [8, 'Tous les 8 m'], [12, 'Tous les 12 m'], [16, 'Tous les 16 m']], R.espacement, (v) => {
        R.espacement = Number(v);
      }));
      const caseG = el('input');
      caseG.type = 'checkbox';
      caseG.checked = R.gauche;
      caseG.addEventListener('change', () => {
        R.gauche = caseG.checked;
      });
      this.zoneMur.append(d, lab(caseG, 'Créneaux à gauche du tracé (sinon à droite)'));
    }
  }

  majPose() {
    if (!this.infoPose) return;
    const P = this.c.game.poses;
    const m = P.reg?.BY_ID.get(P.modele);
    this.infoPose.textContent = `${m ? `${m.id} ${m.name}` : P.modele} · ${deg(P.rot)} · ${P.poses.length} pose(s), ${P.retraits.length + P.lieux.length} retrait(s)`;
    if (this.caseLigneMur) this.caseLigneMur.checked = this.c.ligneMur.actif;
    if (!this.aidePose) return;
    const L = this.c.ligneMur;
    this.aidePose.textContent = L.actif && P.aimante
      ? (L.debut ? `Ligne de mur depuis ${L.debut[0]} ; ${L.debut[1]} · clic : poser jusqu'au nœud visé (puis on repart de là) · Échap : finir` : 'Ligne de mur · clic : nœud de départ')
      : P.aimante ? 'Clic : poser (nœud de la grille) · R / Maj+R : quart de tour · L : ligne de mur · Ctrl+Z : annuler'
        : 'Clic : poser · R / Maj+R : tourner de 15° · Ctrl+Z : annuler';
  }

  // --- Chemins ---
  zoneChemins() {
    const ch = this.c.chemin;
    const styles = el('div', 'display:grid;grid-template-columns:1fr 1fr;gap:4px');
    const bStyles = {};
    for (const id of STYLE_IDS) {
      const S = STYLES[id];
      const pastille = `<span style="display:inline-block;width:22px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:6px;background:linear-gradient(90deg,${S.pierres[0]} 0 40%,${S.joint} 40% 50%,${S.pierres[1]} 50% 80%,${S.bord?.couleurs[0] || S.joint} 80%)"></span>`;
      const b = bouton(`${pastille}${S.nom}`, () => {
        ch.style = id;
        for (const [k, x] of Object.entries(bStyles)) actif(x, k === id);
      }, 'text-align:left;margin:0');
      bStyles[id] = b;
      actif(b, id === ch.style);
      styles.append(b);
    }
    const groupe = (nom, options, cle) => {
      const d = el('div', 'margin-top:6px;display:flex;align-items:center;flex-wrap:wrap');
      d.append(el('span', 'min-width:70px', nom));
      const bs = [];
      for (const [v, txt] of options) {
        const b = bouton(txt, () => {
          ch[cle] = v;
          this.c.ligneDebut = null;
          bs.forEach(([vv, bb]) => actif(bb, vv === v));
        });
        bs.push([v, b]);
        actif(b, ch[cle] === v);
        d.append(b);
      }
      return d;
    };
    this.zone.append(
      el('div', 'font-weight:600;margin-bottom:4px', 'Style'),
      styles,
      groupe('Outil', [['pinceau', 'Pinceau'], ['ligne', 'Ligne'], ['gomme', 'Gomme (E)']], 'mode'),
      groupe('Largeur', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], 'largeur'),
      groupe('Case', [[0.5, '0,5 m'], [1, '1 m'], [2, '2 m']], 'taille'),
      el('div', 'opacity:.7;font-size:12px;margin-top:6px', 'Pinceau : clic-glisser peindre · clic droit glisser : effacer. Gomme : clic-glisser effacer (bordures refaites, herbe rendue) · E : gomme / pinceau. Ligne : deux clics, enchaînés (un L en trois clics) · clic droit : arrêter. Ctrl+Z annule. Bouton du milieu : tourner la caméra.'),
    );
  }

  // --- PNJ : périmètre des bourgs ---
  zonePnj() {
    const H = this.c.game.habitants;
    if (!H) {
      this.zone.append(el('div', 'opacity:.6', 'Pas d’habitants dans ce monde.'));
      return;
    }
    const liste = el('div', 'display:grid;grid-template-columns:1fr 1fr;gap:4px');
    this.btnBourgs = {};
    for (const b of H.bourgs) {
      const x = bouton(b.nom || b.id, () => this.c.choisirBourg(b.id), 'text-align:left;margin:0');
      this.btnBourgs[b.id] = x;
      liste.append(x);
    }
    const ligneR = el('div', 'display:flex;align-items:center;gap:8px;margin-top:8px');
    this.curseurR = el('input');
    this.curseurR.type = 'range';
    this.curseurR.min = '4';
    this.curseurR.max = '120';
    this.curseurR.step = '1';
    this.curseurR.style.flex = '1';
    this.curseurR.addEventListener('input', () => this.c.reglerBourg({ rayon: Number(this.curseurR.value) }));
    this.curseurR.addEventListener('change', () => this.c.reglerBourg({ rayon: Number(this.curseurR.value) }, 'Périmètre des PNJ'));
    this.txtR = el('span', 'min-width:48px;text-align:right');
    ligneR.append(el('span', '', 'Rayon'), this.curseurR, this.txtR);
    this.infoPnj = el('div', 'margin-top:6px');
    const actions = el('div', 'margin-top:4px');
    actions.append(
      bouton('Aller au bourg', () => this.c.allerAuBourg()),
      bouton('Valeurs par défaut', () => {
        const b = this.c.bourgChoisi();
        if (b) this.c.reglerBourg({ ...b.defaut }, 'Périmètre par défaut');
      }),
    );
    this.zone.append(
      el('div', 'font-weight:600;margin-bottom:4px', 'Bourg'),
      liste,
      ligneR,
      this.infoPnj,
      actions,
      el('div', 'opacity:.7;font-size:12px;margin-top:6px', 'Les habitants se promènent dans le cercle de leur bourg (beurre : le bourg choisi). Clic au sol : y poser le centre · curseur : rayon · Ctrl+Z annule. Enregistré dans src/world/bourgs.json.'),
    );
    this.majPnj();
  }

  // complet : boutons et texte ; false : texte seul (pendant qu'on tire le curseur)
  majPnj(complet = true) {
    if (!this.infoPnj) return;
    const b = this.c.bourgChoisi();
    if (!b) return;
    if (complet) {
      for (const [id, x] of Object.entries(this.btnBourgs)) actif(x, id === b.id);
      this.curseurR.value = String(Math.round(b.rayon));
    }
    this.txtR.textContent = `${fmt(b.rayon)} m`;
    const noms = b.liste?.map((h) => h.nom) || [];
    this.infoPnj.replaceChildren(
      el('div', '', `Centre : ${fmt(b.x)} ; ${fmt(b.z)}`),
      el('div', 'opacity:.8;font-size:12px', noms.length ? `${noms.length} habitant(s) : ${noms.join(', ')}` : `${b.genomes.length} habitant(s), pas encore apparus (trop loin)`),
    );
  }
}
