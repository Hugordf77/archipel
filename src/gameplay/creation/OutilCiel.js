// Mode Création, outil « 5 · Ciel » : poser, régler, déplacer et supprimer des îles flottantes et leurs
// cascades (données : src/world/ciel.json ; rendu et sol : world/ciel/IlesPosees.js, relief.js, posees.js).
//
// - Nouvelle île : un fantôme (contour de l'île à son altitude, fil d'aplomb jusqu'au sol) suit le point visé
//   sur le plan de l'altitude de pose ; clic : l'île est posée, avec les réglages de la dernière île choisie.
// - Clic sur une île : sélection (contour beurre) ; réglages dans le panneau (nom, altitude, rayon, forme,
//   orientation, dessous et épaisseur, relief et ampleur, végétation et densité, couleurs, autre tirage) ;
//   G déplacer (même fantôme), Suppr supprimer (avec ses cascades).
// - Ajouter une cascade : clic sur le bord de l'île choisie (repère au bord visé) ; réglages : bord, largeur,
//   débit, hauteur de chute (0 : jusqu'en bas), ce qu'il y a en bas (écume, brume, rien) ; Suppr la retire.
// - Historique : op { t: 'ciel', id, avant, apres } (état d'une île et de ses cascades, null : absente),
//   rejouée par Creation.executer ; un curseur tiré ne fait qu'une entrée, au lâcher.
import * as THREE from 'three';
import { groundAt, getGroundRef, setGroundRef, pickGround } from '../../world/navigation.js';
import { cielContext, rayonAt } from '../../world/ciel/relief.js';
import { FORMES, DESSOUS, RELIEFS, BAS, VEGETATIONS, PALETTES, ILE_DEFAUT, CASCADE_DEFAUT, BORNES, descripteur, nouvelId, angle as angleNorm } from '../../world/ciel/posees.js';
import { adoucir } from '../../models/ouvrages/murs/appareils.js';

const TEXTE = '#f4ecdc';
const MENTHE = '#9fdcc8';
const COUL = { survol: 0x9fdcc8, selection: 0xf6d78a, fantome: 0x9fdcc8, cascade: 0xa9dcf0 };
const N = 96;
const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('fr-FR');
const deg = (a) => `${Math.round(((((a * 180) / Math.PI) % 360) + 360) % 360)}°`;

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
const ligne = (nom, ...ctrls) => {
  const d = el('div', 'display:flex;align-items:center;gap:6px;margin:3px 0');
  d.append(el('span', 'min-width:78px;opacity:.85', nom), ...ctrls);
  return d;
};
const choix = (options, valeur, onchange) => {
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
// curseur : input pendant qu'on le tire (aperçu), change au lâcher (entrée d'historique)
function curseur(nom, v, [min, max, pas], texte, tirer, lacher) {
  const r = el('input', 'flex:1;min-width:0');
  r.type = 'range';
  r.min = String(min);
  r.max = String(max);
  r.step = String(pas);
  r.value = String(v);
  const t = el('span', 'min-width:58px;text-align:right', texte(v));
  r.addEventListener('input', () => {
    t.textContent = texte(+r.value);
    tirer(+r.value);
  });
  r.addEventListener('change', () => {
    lacher(+r.value);
    r.blur();
  });
  return ligne(nom, r, t);
}

// hauteur du sol ou de la mer sous un point, sans les îles du ciel
function solSous(x, z) {
  const ref = getGroundRef();
  setGroundRef(-1e4);
  const y = groundAt(x, z).y;
  setGroundRef(ref);
  return Math.max(0, y);
}

export class OutilCiel {
  constructor(creation) {
    this.c = creation;
    this.g = creation.game;
    this.mode = null; // null | 'poser' | 'deplacer' | 'cascade'
    this.sel = null;
    this.cascSel = null;
    this.survol = null;
    this.fantome = null;
    this.visee = null;
    this.avant = null;
    this.enAttente = null;
    this.tAttente = 0;
    this.gabarit = { ...ILE_DEFAUT };
    this._v = new THREE.Vector3();
    const ov = this.g.overlayScene;
    const lignes = (c, n, op) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setDrawRange(0, 0);
      const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: op, depthTest: false }));
      l.renderOrder = 19;
      l.frustumCulled = false;
      l.visible = false;
      ov.add(l);
      return l;
    };
    this.lSel = lignes(COUL.selection, 4 * N + 8, 0.95);
    this.lSurvol = lignes(COUL.survol, 2 * N, 0.7);
    this.lFantome = lignes(COUL.fantome, 4 * N + 16, 0.95);
  }

  get P() {
    return this.g.cielPose;
  }

  activer(on) {
    // en prenant l'outil : relu au serveur (îles posées depuis un autre onglet)
    if (on) {
      this.P.charger().then(() => {
        if (this.sel && !this.P.ile(this.sel)) this.sel = null;
        this.majZone();
      });
      return;
    }
    this.mode = null;
    this.survol = null;
    this.cacher();
  }

  cacher() {
    this.lSel.visible = this.lSurvol.visible = this.lFantome.visible = false;
  }

  // ---------------------------------------------------------------------------
  // Historique
  pousser(nom, id, avant, apres) {
    if (JSON.stringify(avant) === JSON.stringify(apres)) return;
    this.c.pousser(nom, [{ t: 'ciel', id, avant, apres }]);
    this.P.enregistrer();
  }

  appliquerOp(op, annuler) {
    this.enAttente = null;
    this.avant = null;
    this.P.fixer(op.id, annuler ? op.avant : op.apres);
    if (this.sel && !this.P.ile(this.sel)) this.sel = null;
    if (this.cascSel && !this.P.cascades.some((c) => c.id === this.cascSel)) this.cascSel = null;
    this.majZone();
  }

  // ---------------------------------------------------------------------------
  // Actions
  nouvelle() {
    this.mode = this.mode === 'poser' ? null : 'poser';
    if (this.mode) {
      // altitude de pose : un peu sous le joueur qui vole (au moins 40 m)
      this.gabarit.alt = Math.round(THREE.MathUtils.clamp(this.g.player.pos.y - 20, 40, BORNES.alt[1]));
    }
    this.majZone();
  }

  deplacer() {
    if (!this.sel) return false;
    this.mode = this.mode === 'deplacer' ? null : 'deplacer';
    this.majZone();
    return true;
  }

  ajouterCascade() {
    if (!this.sel) return;
    this.mode = this.mode === 'cascade' ? null : 'cascade';
    this.majZone();
  }

  supprimer() {
    const P = this.P;
    if (this.cascSel && this.sel) {
      const avant = P.etat(this.sel);
      const apres = { ...avant, cascades: avant.cascades.filter((c) => c.id !== this.cascSel) };
      P.fixer(this.sel, apres);
      this.pousser('Cascade supprimée', this.sel, avant, P.etat(this.sel));
      this.cascSel = null;
    } else if (this.sel) {
      const avant = P.etat(this.sel);
      P.fixer(this.sel, null);
      this.pousser('Île du ciel supprimée', this.sel, avant, null);
      this.sel = null;
    } else return false;
    this.g.audio?.pop(0.9);
    this.majZone();
    return true;
  }

  echap() {
    if (this.mode) this.mode = null;
    else if (this.cascSel) this.cascSel = null;
    else if (this.sel) this.sel = null;
    else return false;
    this.majZone();
    return true;
  }

  choisir(id) {
    this.sel = id;
    this.cascSel = null;
    const d = this.P.ile(id);
    // la prochaine île posée reprend les réglages de celle-ci
    if (d) {
      const { id: _i, nom: _n, x: _x, z: _z, ...reste } = d;
      Object.assign(this.gabarit, reste);
    }
    this.majZone();
  }

  aller(id) {
    const d = this.P.ile(id);
    if (!d) return;
    const pos = this.g.player.pos;
    pos.set(d.x, d.alt + Math.max(20, d.r * 0.6), d.z + d.r * 1.6);
    this.c.vel.set(0, 0, 0);
    this.g.player.sync();
  }

  async clic(x, y) {
    const P = this.P;
    const g = this.g;
    if (this.mode === 'poser' && this.fantome) {
      const f = this.fantome;
      const id = nouvelId('ile');
      const n = P.iles.length + 1;
      const ile = { ...this.gabarit, id, nom: `Île du ciel ${n}`, x: f.x, z: f.z, alt: f.alt };
      P.fixer(id, { ile, cascades: [] });
      this.pousser('Île du ciel', id, null, P.etat(id));
      this.mode = null;
      this.sel = id;
      this.cascSel = null;
      g.audio?.pop(1.2);
      this.majZone();
      return;
    }
    if (this.mode === 'deplacer' && this.fantome && this.sel) {
      const avant = P.etat(this.sel);
      P.fixer(this.sel, { ...avant, ile: { ...avant.ile, x: this.fantome.x, z: this.fantome.z } });
      this.pousser('Île du ciel déplacée', this.sel, avant, P.etat(this.sel));
      this.mode = null;
      g.audio?.pop(1.2);
      this.majZone();
      return;
    }
    if (this.mode === 'cascade' && this.visee) {
      const { id, angle } = this.visee;
      const avant = P.etat(id);
      const casc = { ...CASCADE_DEFAUT, ...(this.dernierCascade || {}), id: nouvelId('cascade'), ile: id, angle };
      P.fixer(id, { ...avant, cascades: [...avant.cascades, casc] });
      this.pousser('Cascade', id, avant, P.etat(id));
      this.mode = null;
      this.sel = id;
      this.cascSel = casc.id;
      g.audio?.pop(1.3);
      this.majZone();
      return;
    }
    const v = P.viser(this.c.rayon(x, y));
    if (v) {
      this.choisir(v.id);
      g.audio?.pop(1.3);
    } else if (this.sel) {
      this.sel = null;
      this.cascSel = null;
      this.majZone();
    }
  }

  // réglage de l'île choisie (patch de ses données) ou de sa cascade choisie ; final : au lâcher (historique,
  // fichier), sinon aperçu (appliqué au plus toutes les 80 ms)
  regler(patch, final, cascade = false) {
    const P = this.P;
    if (!this.sel) return;
    const avant = this.avant || P.etat(this.sel);
    if (!avant) return;
    const cur = this.enAttente || P.etat(this.sel);
    let etat;
    if (cascade) {
      if (!this.cascSel) return;
      etat = { ...cur, cascades: cur.cascades.map((c) => (c.id === this.cascSel ? { ...c, ...patch } : c)) };
      const c = etat.cascades.find((q) => q.id === this.cascSel);
      if (c) {
        const { id: _i, ile: _l, angle: _a, ...reste } = c;
        this.dernierCascade = reste;
      }
    } else {
      etat = { ...cur, ile: { ...cur.ile, ...patch } };
      const { id: _i, nom: _n, x: _x, z: _z, ...reste } = etat.ile;
      Object.assign(this.gabarit, reste);
    }
    if (!final) {
      this.avant = avant;
      this.enAttente = etat;
      return;
    }
    this.enAttente = null;
    this.avant = null;
    P.fixer(this.sel, etat);
    this.pousser(cascade ? 'Réglage de cascade' : 'Réglage d’île du ciel', this.sel, avant, P.etat(this.sel));
    // un choix (forme, dessous…) change les curseurs affichés
    if (!Object.keys(patch).every((k) => typeof patch[k] === 'number')) this.majZone();
    else this.majTriangles();
  }

  // ---------------------------------------------------------------------------
  // Chaque image : aperçu des réglages, fantôme, survol, contours
  update(dt) {
    const g = this.g;
    this.tAttente -= dt;
    if (this.enAttente && this.tAttente <= 0 && this.sel) {
      this.tAttente = 0.08;
      this.P.fixer(this.sel, this.enAttente);
    }
    const ptr = g.input.pointer;
    const libre = !g.ui.panelOpen;
    this.fantome = null;
    this.visee = null;
    this.survol = null;
    if (libre && (this.mode === 'poser' || this.mode === 'deplacer')) {
      const alt = this.mode === 'deplacer' ? this.P.ile(this.sel)?.alt ?? this.gabarit.alt : this.gabarit.alt;
      const p = this.pointVise(ptr.x, ptr.y, alt);
      if (p) this.fantome = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, alt };
    } else if (libre && this.mode === 'cascade') this.visee = this.bordVise(ptr.x, ptr.y);
    else if (libre && !this.mode) {
      this.tSurvol = (this.tSurvol || 0) - dt;
      if (this.tSurvol <= 0) {
        this.tSurvol = 0.1;
        this.survolId = this.P.viser(this.c.rayon(ptr.x, ptr.y))?.id ?? null;
      }
      this.survol = this.survolId !== this.sel ? this.survolId : null;
    }
    this.dessiner();
  }

  // point visé sur le plan horizontal de l'altitude alt (sinon le sol visé, sinon à 150 m devant)
  pointVise(x, y, alt) {
    const ray = this.c.rayon(x, y);
    if (Math.abs(ray.direction.y) > 1e-3) {
      const t = (alt - ray.origin.y) / ray.direction.y;
      if (t > 0 && t < 900) return ray.origin.clone().addScaledVector(ray.direction, t);
    }
    const sol = pickGround(this.c._rc);
    if (sol) return sol;
    const h = Math.hypot(ray.direction.x, ray.direction.z) || 1;
    return new THREE.Vector3(ray.origin.x + (ray.direction.x / h) * 150, alt, ray.origin.z + (ray.direction.z / h) * 150);
  }

  // bord visé de l'île choisie : angle de la direction du point visé (plan du dessus) depuis le centre
  bordVise(x, y) {
    const d = this.P.ile(this.sel);
    if (!d) return null;
    const p = this.pointVise(x, y, d.alt - 2);
    if (!p) return null;
    return { id: d.id, angle: angleNorm(Math.atan2(p.z - d.z, p.x - d.x)) };
  }

  // contour d'une île (descripteur) à la hauteur y, en segments à partir de k ; renvoie le nouveau k
  contour(desc, y, attr, k) {
    const ctx = cielContext(desc);
    const v = this._v;
    const pt = (a) => {
      const r = rayonAt(ctx, a);
      this.c.local(desc.x + Math.cos(a) * r, y, desc.z + Math.sin(a) * r, v);
      attr.setXYZ(k++, v.x, v.y, v.z);
    };
    for (let s = 0; s < N; s++) {
      pt((s / N) * Math.PI * 2);
      pt(((s + 1) / N) * Math.PI * 2);
    }
    return k;
  }

  seg(attr, k, a, b) {
    this.c.local(a[0], a[1], a[2], this._v);
    attr.setXYZ(k, this._v.x, this._v.y, this._v.z);
    this.c.local(b[0], b[1], b[2], this._v);
    attr.setXYZ(k + 1, this._v.x, this._v.y, this._v.z);
    return k + 2;
  }

  dessiner() {
    const P = this.P;
    const libre = !this.g.ui.panelOpen;
    // sélection : contour du dessus ; repère de la cascade choisie
    const ds = this.sel && P.vues.get(this.sel)?.desc;
    this.lSel.visible = !!ds && this.mode !== 'deplacer';
    if (this.lSel.visible) {
      const a = this.lSel.geometry.attributes.position;
      let k = this.contour(ds, ds.alt - 1.5, a, 0);
      const c = this.cascSel && P.cascades.find((q) => q.id === this.cascSel);
      if (c) k = this.repereBord(ds, c.angle, a, k);
      a.needsUpdate = true;
      this.lSel.geometry.setDrawRange(0, k);
    }
    const dv = this.survol && P.vues.get(this.survol)?.desc;
    this.lSurvol.visible = !!dv && libre;
    if (this.lSurvol.visible) {
      const a = this.lSurvol.geometry.attributes.position;
      const k = this.contour(dv, dv.alt - 1.5, a, 0);
      a.needsUpdate = true;
      this.lSurvol.geometry.setDrawRange(0, k);
    }
    // fantôme : contour en haut et en bas de la lèvre, fil d'aplomb jusqu'au sol, croix au pied
    const f = this.fantome;
    this.lFantome.visible = !!(f || this.visee);
    if (!this.lFantome.visible) return;
    const a = this.lFantome.geometry.attributes.position;
    let k = 0;
    if (f) {
      const base = this.mode === 'deplacer' ? P.ile(this.sel) : this.gabarit;
      const cle = JSON.stringify([base, f]);
      if (cle !== this.cleFantome) {
        this.cleFantome = cle;
        this.descFantome = descripteur({ ...base, id: this.mode === 'deplacer' ? this.sel : 'fantome', x: f.x, z: f.z, alt: f.alt });
      }
      const d = this.descFantome;
      k = this.contour(d, f.alt - 1.5, a, k);
      k = this.contour(d, f.alt - 4.6, a, k);
      const sol = solSous(f.x, f.z);
      k = this.seg(a, k, [f.x, f.alt, f.z], [f.x, sol + 0.3, f.z]);
      k = this.seg(a, k, [f.x - 3, sol + 0.3, f.z], [f.x + 3, sol + 0.3, f.z]);
      k = this.seg(a, k, [f.x, sol + 0.3, f.z - 3], [f.x, sol + 0.3, f.z + 3]);
      this.lFantome.material.color.setHex(COUL.fantome);
    } else {
      const d = P.vues.get(this.visee.id)?.desc;
      if (d) k = this.repereBord(d, this.visee.angle, a, k);
      this.lFantome.material.color.setHex(COUL.cascade);
    }
    a.needsUpdate = true;
    this.lFantome.geometry.setDrawRange(0, k);
  }

  // repère d'une cascade : du bord vers l'extérieur, puis la chute
  repereBord(desc, a, attr, k) {
    const r = rayonAt(cielContext(desc), a);
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    const x0 = desc.x + cx * r;
    const z0 = desc.z + cz * r;
    const y0 = desc.alt - 3;
    k = this.seg(attr, k, [desc.x + cx * r * 0.8, y0 + 1, desc.z + cz * r * 0.8], [x0, y0, z0]);
    k = this.seg(attr, k, [x0, y0, z0], [x0 + cx * 3, y0 - 1, z0 + cz * 3]);
    k = this.seg(attr, k, [x0 + cx * 3, y0 - 1, z0 + cz * 3], [x0 + cx * 4, y0 - 30, z0 + cz * 4]);
    return k;
  }

  // ---------------------------------------------------------------------------
  // Panneau (zone de l'outil dans CreationUI)
  zone(box) {
    this.box = box;
    this.majZone();
  }

  majZone() {
    const box = this.box;
    if (!box?.isConnected || this.c.outil !== 'ciel') return;
    const P = this.P;
    box.replaceChildren();
    box.append(el('div', 'font-weight:600;margin-bottom:4px', 'Îles du ciel'));
    const bNouv = bouton(this.mode === 'poser' ? 'Pose en cours… (Échap)' : 'Nouvelle île', () => this.nouvelle());
    actif(bNouv, this.mode === 'poser');
    box.append(bNouv);
    if (this.mode === 'poser') {
      box.append(curseur('Altitude', this.gabarit.alt, BORNES.alt, (v) => `${fmt(v, 0)} m`, (v) => (this.gabarit.alt = v), (v) => (this.gabarit.alt = v)));
      box.append(el('div', 'opacity:.7;font-size:12px', 'Clic : poser l’île au point visé, à cette altitude (réglages de la dernière île choisie).'));
    }
    // liste des îles
    const liste = el('div', 'margin:6px 0;max-height:120px;overflow:auto');
    if (!P.iles.length) liste.append(el('div', 'opacity:.7', 'Aucune île posée.'));
    for (const d of P.iles) {
      const r = el('div', 'display:flex;align-items:center;gap:4px');
      const b = bouton(`${d.nom} · ${fmt(d.alt, 0)} m`, () => this.choisir(d.id), 'flex:1;text-align:left');
      actif(b, d.id === this.sel);
      r.append(b, bouton('Aller', () => this.aller(d.id)));
      liste.append(r);
    }
    box.append(liste);
    const d = this.sel && P.ile(this.sel);
    if (d) this.fiche(box, d);
    box.append(el('div', 'opacity:.7;font-size:12px;margin-top:6px', 'Clic : choisir une île · G : déplacer · Suppr : supprimer (la cascade choisie, sinon l’île) · Échap : lâcher · Ctrl+Z : annuler'));
  }

  fiche(box, d) {
    const R = (patch) => this.regler(patch, true);
    const T = (patch) => this.regler(patch, false);
    const f = el('div', 'margin:6px 0;padding:6px 8px;border-radius:8px;background:rgba(159,220,200,.1);border:1px solid rgba(159,220,200,.35)');
    const nom = el('input', 'flex:1;border-radius:6px;border:0;padding:2px 4px;font:inherit');
    nom.value = d.nom;
    nom.addEventListener('keydown', (e) => e.stopPropagation());
    nom.addEventListener('change', () => R({ nom: nom.value }));
    f.append(ligne('Nom', nom));
    f.append(el('div', 'opacity:.75;margin:2px 0', `Centre : ${fmt(d.x)} ; ${fmt(d.z)}`));
    const curs = (nomC, k, texte) => curseur(nomC, d[k], BORNES[k], texte, (v) => T({ [k]: v }), (v) => R({ [k]: v }));
    f.append(curs('Altitude', 'alt', (v) => `${fmt(v, 0)} m`));
    f.append(curs('Rayon', 'r', (v) => `${fmt(v, 0)} m`));
    f.append(ligne('Forme', choix(FORMES, d.forme, (v) => R({ forme: v }))));
    if (d.forme === 'ovale') f.append(curs('Allongement', 'ratio', (v) => `× ${fmt(v, 2)}`));
    if (d.forme === 'trefle' || d.forme === 'etoile') f.append(curs('Lobes', 'lobes', (v) => fmt(v, 0)));
    if (d.forme !== 'ronde') f.append(curs('Orientation', 'orient', deg));
    f.append(ligne('Dessous', choix(DESSOUS, d.dessous, (v) => R({ dessous: v }))));
    f.append(curs('Épaisseur', 'prof', (v) => `× ${fmt(v, 2)}`));
    f.append(ligne('Relief', choix(RELIEFS, d.relief, (v) => R({ relief: v }))));
    f.append(curs('Ampleur', 'ampl', (v) => `× ${fmt(v, 2)}`));
    f.append(ligne('Végétation', choix(Object.entries(VEGETATIONS).map(([k, V]) => [k, V.nom]), d.vegetation, (v) => R({ vegetation: v }))));
    f.append(curs('Densité', 'densite', (v) => `× ${fmt(v, 2)}`));
    const pal = PALETTES.findIndex((p) => p.herbe === d.herbe && p.haut === d.haut && p.bas === d.bas);
    f.append(ligne('Palette', choix([[-1, 'Personnalisée'], ...PALETTES.map((p, i) => [i, p.nom])], pal, (v) => {
      const p = PALETTES[+v];
      if (p) R({ herbe: p.herbe, haut: p.haut, bas: p.bas });
    })));
    for (const [k, n] of [['herbe', 'Herbe'], ['haut', 'Roche (haut)'], ['bas', 'Roche (bas)']]) {
      const c = el('input', 'width:44px;height:22px;border:0;padding:0;background:none;cursor:pointer');
      c.type = 'color';
      c.value = d[k];
      c.addEventListener('change', () => R({ [k]: adoucir(c.value) || c.value }));
      f.append(ligne(n, c));
    }
    f.append(bouton('Autre tirage', () => R({ graine: (d.graine % 9999) + 1 })));
    const bDepl = bouton(this.mode === 'deplacer' ? 'Déplacement… (clic)' : 'Déplacer (G)', () => this.deplacer());
    actif(bDepl, this.mode === 'deplacer');
    f.append(bDepl, bouton('Supprimer l’île', () => {
      this.cascSel = null;
      this.supprimer();
    }));
    this.infoTris = el('div', 'opacity:.7;font-size:12px;margin-top:3px');
    f.append(this.infoTris);
    this.majTriangles();
    // cascades
    f.append(el('div', 'font-weight:600;margin:8px 0 2px', 'Cascades'));
    const cs = this.P.cascadesDe(d.id);
    cs.forEach((c, i) => {
      const b = bouton(`Cascade ${i + 1} · ${deg(c.angle)} · ${c.chute ? `${fmt(c.chute, 0)} m` : 'jusqu’en bas'}`, () => {
        this.cascSel = c.id;
        this.majZone();
      });
      actif(b, c.id === this.cascSel);
      f.append(b);
    });
    const bC = bouton(this.mode === 'cascade' ? 'Clic sur le bord… (Échap)' : 'Ajouter une cascade', () => this.ajouterCascade());
    actif(bC, this.mode === 'cascade');
    f.append(el('div'), bC);
    const c = cs.find((q) => q.id === this.cascSel);
    if (c) f.append(this.ficheCascade(c, d));
    box.append(f);
  }

  ficheCascade(c, d) {
    const R = (patch) => this.regler(patch, true, true);
    const T = (patch) => this.regler(patch, false, true);
    const f = el('div', 'margin:6px 0;padding:6px 8px;border-radius:8px;background:rgba(169,220,240,.1);border:1px solid rgba(169,220,240,.35)');
    const curs = (nom, k, texte, bornes = BORNES[k]) => curseur(nom, c[k], bornes, texte, (v) => T({ [k]: v }), (v) => R({ [k]: v }));
    f.append(curs('Bord', 'angle', deg, BORNES.orient));
    f.append(curs('Largeur', 'largeur', (v) => `${fmt(v)} m`));
    f.append(curs('Débit', 'debit', (v) => `× ${fmt(v, 2)}`));
    f.append(curseur('Chute', c.chute, [0, Math.min(BORNES.chute[1], Math.ceil(d.alt)), 1], (v) => (v ? `${fmt(v, 0)} m` : 'jusqu’en bas'), (v) => T({ chute: v }), (v) => R({ chute: v })));
    f.append(ligne('En bas', choix(BAS, c.bas, (v) => R({ bas: v }))));
    f.append(bouton('Supprimer la cascade', () => this.supprimer()));
    return f;
  }

  majTriangles() {
    if (!this.infoTris?.isConnected || !this.sel) return;
    const t = this.P.triangles(this.sel);
    if (t) this.infoTris.textContent = `Roche : ${t.roche.toLocaleString('fr-FR')} triangles · avec l’eau et la brume : ${t.total.toLocaleString('fr-FR')} (arbres instanciés en plus)`;
  }
}
