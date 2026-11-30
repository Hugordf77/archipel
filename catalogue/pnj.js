// Banc des PNJ (/pnj.html, outil de développement du chantier PNJ) : le rendu du catalogue (Viewer : peinture
// et encre du jeu) sur des PNJ construits à la volée.
//   #ages      les quatre âges côte à côte, même tenue, même pose de marche figée (vues face, profil, dos)
//   #planche   20 génomes tirés au hasard (graine de départ : ?graine=, sinon 1), en planche de 5 × 4
//   #nommes    les 20 PNJ nommés (src/world/pnj/nommes.js)
//   #mesures   triangles de chaque pièce, détaillée et allégée (mannequin du catalogue)
// window.__banc : { mode(nom), vue('face' | 'profil' | 'dos' | 'trois-quarts'), figer(phase), marche(v),
// viewer } pour les captures.
import * as THREE from 'three';
import { Viewer } from './viewer.js';
import { boxOf } from './scene.js';
import { Pnj } from '../src/entities/pnj/Pnj.js';
import { genererGenome, EMPLACEMENTS } from '../src/entities/pnj/genome.js';
import { PIECES, COUCHES, AGES, ILES } from '../src/entities/pnj/catalogue.js';
import { genomeMannequin, BUDGET_PNJ } from '../src/models/pnj/fiche.js';
import { GENOMES_NOMMES } from '../src/world/pnj/nommes.js';

const stage = document.getElementById('banc');
const barre = document.getElementById('barre');
const titre = document.getElementById('titre');
const viewer = new Viewer(stage);
Object.assign(viewer.opts, { rotate: false, bbox: false, scale: false, grid: true, anim: true });
viewer.apply();
viewer.start();

const etat = { mode: 'ages', vitesse: 1.1, pnjs: [] };
const fmt = (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

function modele(id, name, g) {
  return {
    id, name, ref: 'pnj:banc', defaults: {},
    build() {
      const p = new Pnj(g);
      etat.pnjs.push(p);
      return { object3d: p.root, anim: (dt) => p.update(dt, etat.vitesse) };
    },
  };
}

// en étagères : colonnes en x, rangées les unes au-dessus des autres
function etageres(cols, pasX = 0.85, pasY = 1.75, grille = false) {
  viewer.items.forEach((it, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    it.holder.position.set((c - (cols - 1) / 2) * pasX, -r * pasY, 0);
  });
  viewer.box = boxOf(viewer.root);
  viewer.set('grid', grille);
  viewer.buildLabels();
  viewer.frame();
}

function montrer(liste) {
  etat.pnjs = [];
  viewer.show(liste.map(([id, name, g]) => ({ m: modele(id, name, g), params: {} })));
}

const AGES_TENUE = {
  cheveux: { coupe: 'court', couleur: 'châtain' },
  tenue: {
    haut: { cle: 'chemise', couleur: '#9cc8ec', couleur2: '#f6ead2', options: { manches: 'roulees' } },
    bas: { cle: 'salopette', couleur: '#e8705f', couleur2: '#f6ead2' },
    chaussures: { cle: 'bottines', couleur: '#9c6644', couleur2: '#f6ead2' },
  },
};

const MODES = {
  ages() {
    montrer(Object.keys(AGES).map((a) => {
      const g = genomeMannequin(AGES_TENUE, a);
      return [AGES[a], `crâne à ${fmt(new Pnj(g).prop.hauteur)} m`, g];
    }));
    etageres(4, 0.8, 0, true);
    figer(Math.PI * 0.5);
    vue('face');
    titre.textContent = 'Quatre âges, même ossature, même pose de marche (enfant 0,62 · ado 0,85 · adulte 1 · aîné 0,95 voûté)';
  },
  planche() {
    const base = Number(new URLSearchParams(location.search).get('graine')) || 1;
    montrer(Array.from({ length: 20 }, (_, i) => {
      const g = genererGenome(base * 7919 + i * 104729);
      return [`#${i + 1}`, `${AGES[g.age]} · ${ILES[g.ile]}`, g];
    }));
    etageres(5);
    figer(Math.PI * 0.3);
    vue('trois-quarts');
    titre.textContent = `20 génomes tirés au hasard (graine ${base})`;
  },
  nommes() {
    montrer(GENOMES_NOMMES.map((g, i) => [`${i + 1}`, g.nom, g]));
    etageres(5);
    figer(Math.PI * 0.3);
    vue('trois-quarts');
    titre.textContent = 'Les 20 PNJ nommés (génomes de E4)';
  },
  mesures() {
    MODES.ages();
    const lignes = [];
    const pnj = (fixe, lod) => new Pnj(genomeMannequin(fixe), { lod });
    for (const em of EMPLACEMENTS) {
      const fam = COUCHES[em];
      for (const [cle, def] of Object.entries(PIECES[fam])) {
        if (fam === 'accessoire' && def.emplacement !== em) continue;
        const fixe = { tenue: { [em]: { cle, couleur: '#e8705f', couleur2: '#f6ead2', options: {} } } };
        const [a, b] = [pnj(fixe, 0), pnj(fixe, 1)];
        lignes.push([em, def.nom, a.parCouche[em] ?? 0, b.parCouche[em] ?? 0, a.triangles, b.triangles]);
      }
    }
    for (const cle of Object.keys(PIECES.coupe)) {
      const fixe = { cheveux: { coupe: cle, couleur: 'brun' } };
      const [a, b] = [pnj(fixe, 0), pnj(fixe, 1)];
      lignes.push(['coupe', PIECES.coupe[cle].nom, a.parCouche.coupe, b.parCouche.coupe, a.triangles, b.triangles]);
    }
    const [nu, nuL] = [pnj({}, 0), pnj({}, 1)];
    lignes.unshift(['corps', 'Corps du mannequin (tête, buste, membres)', nu.parCouche.corps, nuL.parCouche.corps, nu.triangles, nuL.triangles], ['visage', 'Calotte du visage peint', nu.parCouche.visagePeint, nuL.parCouche.visagePeint, '', '']);
    const div = document.createElement('div');
    div.id = 'mesures';
    div.innerHTML = `<b>Triangles des pièces PNJ</b> (pièce seule, puis PNJ complet sur le mannequin ; budget ${BUDGET_PNJ.triangles} / ${BUDGET_PNJ.lod})
      <table><tr><th>couche</th><th>pièce</th><th>détaillée</th><th>allégée</th><th>PNJ détaillé</th><th>PNJ allégé</th></tr>
      ${lignes.map((l) => `<tr>${l.map((v) => `<td>${typeof v === 'number' ? v.toLocaleString('fr-FR') : v}</td>`).join('')}</tr>`).join('')}</table>`;
    document.body.append(div);
    titre.textContent = 'Mesures des pièces';
  },
};

function figer(phase) {
  viewer.set('anim', false);
  for (const p of etat.pnjs) p.figer(phase, 0, etat.vitesse);
}
function marche(v = 1.1) {
  etat.vitesse = v;
  viewer.set('anim', true);
}
// face, profil, dos : chaque PNJ tourne sur place (la caméra reste de face, les PNJ restent côte à côte) ;
// trois-quarts : la caméra tourne
const ROTATION = { face: 0, profil: Math.PI / 2, dos: Math.PI, 'trois-quarts': 0 };
function vue(nom) {
  for (const p of etat.pnjs) p.root.rotation.y = ROTATION[nom] ?? 0;
  const b = viewer.box.clone();
  const c = b.getCenter(new THREE.Vector3());
  const s = b.getSize(new THREE.Vector3());
  const fov = (viewer.camera.fov * Math.PI) / 180;
  const r = Math.max(s.x / viewer.camera.aspect, s.y) * 0.56;
  const d = r / Math.tan(fov / 2) + s.z / 2;
  const dir = nom === 'trois-quarts' ? [0.55, 0.3, 0.8] : [0, 0.12, 1];
  viewer.camera.position.copy(c).addScaledVector(new THREE.Vector3(...dir).normalize(), d);
  viewer.controls.target.copy(c);
  viewer.controls.update();
}
function mode(nom) {
  document.getElementById('mesures')?.remove();
  etat.mode = nom;
  history.replaceState(null, '', `#${nom}`);
  MODES[nom]();
  for (const b of barre.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === nom));
}

const bouton = (texte, fn, data = {}) => {
  const b = document.createElement('button');
  b.textContent = texte;
  Object.assign(b.dataset, data);
  b.onclick = fn;
  barre.append(b);
};
bouton('Quatre âges', () => mode('ages'), { mode: 'ages' });
bouton('Planche de 20', () => mode('planche'), { mode: 'planche' });
bouton('PNJ nommés', () => mode('nommes'), { mode: 'nommes' });
bouton('Mesures', () => mode('mesures'), { mode: 'mesures' });
for (const v of ['face', 'profil', 'dos', 'trois-quarts']) bouton(v, () => vue(v));
bouton('Marche', () => marche(1.1));
bouton('Repos', () => marche(0));
bouton('Figer', () => figer(Math.PI * 0.5));

window.__banc = { mode, vue, figer, marche, viewer, etat };
mode(MODES[location.hash.slice(1)] ? location.hash.slice(1) : 'ages');
