// Corps et visage du personnage (PER-001) : le corps du gabarit choisi (../gabarit.js), habillé selon
// l'avatar. Gabarit aventurier (≈ 4 têtes, 1,50 m sans les cheveux) : dessiné ici ; gabarit chibi : ./chibi.js,
// gardé tel quel pendant le chantier. Tenues et accessoires sont dessinés avec le corps (leurs fiches :
// ../tenues/, ../accessoires/).
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { G } from '../../../render/builder.js';
import { SKINS, HAIR_COLORS, CLOTH_COLORS, SHOE_COLORS, BIJOU_COLORS, METAUX } from '../../../entities/character/avatar.js';
import { FACE } from '../../../entities/character/face.js';
import { limb } from '../../kit/formes.js';
import { HC, CREAM, B, ID, GABARIT, MAT, TETE_K as K, box, tint, mixHex, Parts } from '../commun.js';
import { HAIR_STYLES, onCap } from '../coupes/index.js';
import { TORSO, ZT, HAUT, HIPS, ZH, radiusAt, shoulderTop, surf, angle, surTorse } from './torse.js';
import { tshirtAmple } from './tshirtAmple.js';
import { couNu, poignetNu } from './peauNue.js';
import { bracelet } from '../accessoires/bijoux.js';
import { peauJoueur, cou, mains, pull, tshirt, pantalon, salopette, ceinture, CUIR_JEAN, bottes, echarpe, poidsManche, MANCHE_COURTE, ENCOLURE, COU } from './sculpte.js';
import { buildChibiGeometry } from './chibi.js';
import { versDessin } from '../gabarit.js';
import { fiche } from '../../kit/fiches.js';
import { Character } from '../../../entities/character/Character.js';
import { perso } from '../fiche.js';

// modele : vrai si le modèle renforcé (entities/character/persoModele.js) fournit les pièces sculptées, la coupe et les pans
// de l'écharpe ; la géométrie rendue n'a plus que le reste, et userData.pieces dit quelles pièces prendre
export function buildAvatarGeometry(av, modele = false) {
  // le chibi ne connaît pas les bottes de marche (pièce du personnage 2.0) : il garde ses baskets ; il ne
  // porte qu'une pièce d'accessoire, et le sac (emplacement « dos ») seulement s'il n'en a pas d'autre
  if (GABARIT.nom === 'chibi') {
    const chibi = { ...av, shoes: av.shoes === 'marche' ? 'baskets' : av.shoes };
    // (il n'a pas d'emplacement « tête » : le bob reste son accessoire, la casquette n'existe pas pour lui)
    if (av.head === 'bob') Object.assign(chibi, { accessory: 'bob', accessoryColor: av.headColor });
    else if (!av.accessory && av.back === 'sac') Object.assign(chibi, { accessory: 'sac', accessoryColor: av.backColor });
    return buildChibiGeometry(chibi);
  }
  return buildAventurier(av, modele);
}

// ---------------------------------------------------------------------------
// Gabarit aventurier : corps trapu et rond, membres courts et épais. Positions absolues (repère du
// personnage, pieds en 0, avant = +z), calées sur les os de repos du gabarit.
// ---------------------------------------------------------------------------
const R = GABARIT.dessin.REST; // positions de dessin (Parts.build les porte au corps réduit)
const LAITON = '#f2c14e'; // boutons du gilet, boucle du sac
const TAILLE = 0.815; // bas du haut, sous la ceinture de la salopette
// (torse et bassin des autres tenues : ./torse.js ; tenue de la planche du 06/12/2026, sculptée dans Blender : ./sculpte.js)

// Identifiants de contour (DA § 5) : deux pièces qui se recouvrent n'en partagent jamais un, sinon l'encre
// ne les sépare pas. Cinq valeurs réservées au joueur (CHAR_IDS) ; le choix ci-dessous les répartit pour
// qu'aucune pièce ne touche une voisine du même identifiant dans la tenue de départ. Seules exceptions,
// soudées : le bout de la bretelle gauche entre dans la ceinture (dos), les bretelles du sac qui passent
// sous l'anneau de l'écharpe (même tissu de bordure). Au dos, avec le sac : sac (hair) sur le torse (body),
// les bretelles de la salopette (head : leur croisement est caché par le sac), les manches (limb) et
// l'anneau de l'écharpe (trim) ; poche (body), rabat (limb) et boucle (head) sur le sac ; bretelles du sac
// (trim) ; pans de l'écharpe : le haut (head) et le bas (body), sur le sac, les manches et l'anneau.
const ENC = {
  pull: ID.body, // torse, bassin, bas de la salopette
  membre: ID.limb, // cou, bras, manches, mains, jambes
  bavette: ID.trim,
  metal: ID.limb, // boutons, boucles et rivets de laiton
  passant: ID.trim,
  sac: ID.hair,
  pocheSac: ID.body,
  rabat: ID.limb,
  boucle: ID.head,
  sangle: ID.trim, // bretelles du sac
  pan: [ID.head, ID.body], // pans de l'écharpe (os SCARF, SCARF_B)
  ceinture: ID.head,
  col: ID.trim, // col rond ou anneau de l'écharpe
  reversManche: ID.trim,
  reversJambe: ID.hair,
  bague: ID.hair, // bague de cuir de l'écharpe
  pied: ID.head,
  semelle: ID.trim,
  lacet: ID.hair,
  jupe: ID.trim,
  patte: ID.trim, // devant crème du gilet
  boutonGilet: ID.hair,
};

// rotation (Euler XYZ du Builder) qui tourne l'axe z local vers n, puis roule de roll autour de lui
const AXE_Z = new THREE.Vector3(0, 0, 1);
function vers(n, roll = 0) {
  const q = new THREE.Quaternion().setFromUnitVectors(AXE_Z, n);
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(AXE_Z, roll));
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

// tranche d'un profil entre y0 et y1 (les rayures du pull sont des tranches de couleurs différentes)
function band(b, prof, y0, y1, color, zs, seg = 16) {
  const pts = [[radiusAt(prof, y0), y0]];
  for (const [y, r] of prof) if (y > y0 + 1e-4 && y < y1 - 1e-4) pts.push([r, y]);
  pts.push([radiusAt(prof, y1), y1]);
  b.add(G.lathe(pts, seg), color, { s: [1, 1, zs] });
}

// pans de l'écharpe : ils partent de la bague de cuir, à gauche du cou, et flottent derrière l'épaule gauche
// (planche du 06/12/2026 : un large pan plissé, à franges, et son second bout dessous). Pivot (os), direction et
// longueur au repos, demi-largeur, longueur des deux pointes du bout des pans dessinés (echarpeTissu.js en fait
// du vrai tissu, franges comprises). Positions de dessin.
const PANS = [
  { os: B.SCARF, dir: [0.62, -0.34, -0.71], L: 0.27, w: 0.06, pointes: [0.01, 0.006], vrille: 0.25 },
  { os: B.SCARF_B, dir: [0.55, -0.5, -0.67], L: 0.235, w: 0.05, pointes: [0.006, 0.01], vrille: -0.2 },
];
const EP_PAN = 0.0065; // demi-épaisseur d'un pan

// Pan d'écharpe : ruban plat (section en ellipse à 8 côtés), du pivot (enfoui dans le nœud) vers dir sur la
// longueur L, un peu bombé et vrillé ; face plate tournée vers l'arrière (on la voit large de dos comme de
// profil), largeur qui s'élargit de 0,35 w (au sortir du nœud) à w vers le bout ; bout effiloché en deux pointes rondes (normales lissées)
// séparées par une encoche. Départ ouvert (dans le nœud). 90 triangles.
const _o = new THREE.Vector3();
function panFlottant(b, color, pivot, { dir, L, w, pointes, vrille }) {
  const d = new THREE.Vector3(...dir).normalize();
  const nr0 = new THREE.Vector3(0, 0, -1).addScaledVector(d, d.z).normalize();
  const P0 = new THREE.Vector3(...pivot);
  const N = 5;
  const S = 8;
  const rings = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const nr = nr0.clone().applyAxisAngle(d, vrille * t);
    const wv = new THREE.Vector3().crossVectors(d, nr).normalize();
    const c = P0.clone().addScaledVector(d, L * t).addScaledVector(nr, 0.012 * Math.sin(Math.PI * t)).addScaledVector(wv, 0.012 * t * t);
    rings.push({ c, nr, wv, W: w * (0.35 + 0.65 * Math.sqrt(t)) });
  }
  const pos = [];
  for (const { c, nr, wv, W } of rings) {
    for (let j = 0; j < S; j++) {
      const a = (j / S) * Math.PI * 2;
      _o.copy(c).addScaledVector(wv, W * Math.cos(a)).addScaledVector(nr, EP_PAN * Math.sin(a));
      pos.push(_o.x, _o.y, _o.z);
    }
  }
  const fin = rings[N];
  const tip = (k, sx) => {
    _o.copy(fin.c).addScaledVector(d, pointes[k]).addScaledVector(fin.wv, sx * fin.W * (0.5 + 0.6 * pointes[k]));
    pos.push(_o.x, _o.y, _o.z);
    return pos.length / 3 - 1;
  };
  const A = tip(0, 1);
  const Bt = tip(1, -1);
  const idx = [];
  const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  // triangle tourné vers `vers` (sens de la normale vers l'extérieur du ruban)
  const tri = (i, j, k, vers) => {
    const n = new THREE.Vector3().crossVectors(P(j).sub(P(i)), P(k).sub(P(i)));
    if (n.dot(vers) < 0) idx.push(i, k, j);
    else idx.push(i, j, k);
  };
  const off = (i, j) => P(i * S + j).sub(rings[i].c);
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < S; j++) {
      const j1 = (j + 1) % S;
      const a = i * S + j;
      const v = off(i, j).add(off(i, j1));
      tri(a, a + S, i * S + j1, v);
      tri(i * S + j1, a + S, (i + 1) * S + j1, v);
    }
  }
  // bout : pointe A (côté +largeur : sommets 0, 1, 2 dessus, 6, 7, 0 dessous), pointe B (2, 3, 4 / 4, 5, 6),
  // et la paroi de l'encoche de chaque pointe (2, 6)
  const r = N * S;
  const haut = fin.nr.clone().add(d);
  const bas = fin.nr.clone().negate().add(d);
  tri(r + 0, r + 1, A, haut);
  tri(r + 1, r + 2, A, haut);
  tri(r + 6, r + 7, A, bas);
  tri(r + 7, r + 0, A, bas);
  tri(r + 2, r + 6, A, fin.wv.clone().negate());
  tri(r + 2, r + 3, Bt, haut);
  tri(r + 3, r + 4, Bt, haut);
  tri(r + 4, r + 5, Bt, bas);
  tri(r + 5, r + 6, Bt, bas);
  tri(r + 2, r + 6, Bt, fin.wv);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, color);
}

// Boîte ronde (superellipsoïde) : demi-tailles a, b, c ; e < 1 l'arrondit en coussin (0,45 : flancs plats,
// coins ronds), sans arête vive ; ws × hs segments d'une sphère (ws multiple de 4 : sommets sur les axes)
function boule(a, b, c, ws = 8, hs = 6, e = 0.45) {
  const g = mergeVertices(new THREE.SphereGeometry(1, ws, hs).deleteAttribute('normal').deleteAttribute('uv'));
  const pos = g.attributes.position;
  const f = (v) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, f(pos.getX(i)) * a, f(pos.getY(i)) * b, f(pos.getZ(i)) * c);
  g.computeVertexNormals();
  return g;
}

// Sac à dos (os BAG) : porté haut (le haut vers les omoplates, le bas sur la ceinture), plaqué au dos,
// penché comme le dos (haut vers l'avant). Corps en coussin, poche avant à rabat, boucle de laiton ;
// bretelles sur le torse (sous les bretelles de la salopette, puis sous l'anneau de l'écharpe), du haut du
// sac par-dessus l'épaule jusque sous le bras. Positions de dessin ; c : centre du corps, h : demi-tailles,
// penche : inclinaison (rad, haut vers l'avant). L'os BAG a son pivot au haut du sac (gabarit.js).
const SAC = {
  c: [0, 0.905, -0.192], h: [0.13, 0.12, 0.068], e: 0.45, penche: 0.08,
  // poche et rabat : centre (repère du sac), demi-tailles, rotation, exposant (boule)
  poche: { p: [0.012, -0.036, -0.065], h: [0.064, 0.058, 0.024], r: [0, 0, 0], e: 0.5 },
  rabat: { p: [0.012, 0.024, -0.084], h: [0.069, 0.032, 0.02], r: [0.22, 0, 0], e: 0.5 },
  boucle: { p: [0.012, -0.004, -0.107], h: [0.016, 0.02, 0.007], r: [0.22, 0, 0], e: 0.6 },
};
const _sacM = new THREE.Matrix4().makeRotationX(SAC.penche).setPosition(...SAC.c);
// pièce du sac posée dans le repère du sac (origine au centre, −z : vers l'arrière)
function surSac(b, g, color, p, r = [0, 0, 0]) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(...p).premultiply(_sacM);
  b.add(g.applyMatrix4(m), color);
}

// tube effilé à bout rond (membres, manches) : départ ouvert, enfoui dans la pièce voisine
const tube = (b, color, pts, radii, sides = 10, rings = 4) => limb(b, color, pts, radii, { sides, rings, end: 'round' });

// Plis modelés (21/11/2026) : déforme un vêtement tourné autour d'un axe vertical (manche, jambe, jupe) avant
// de le poser dans le Builder b, puis refait ses normales ; rien de peint (DA : les plis viennent des
// volumes). axe(y) : [x, z] du centre à la hauteur y ; chaque pli { y: [bas, haut], h : profondeur (m, la
// crête sort de h, le creux rentre de h), n : ondes dans la hauteur de la bande, m : ondes autour (godets),
// a : angle du milieu (rad, 0 = devant +z, + vers +x), l : demi-largeur angulaire (sans l : tout autour),
// rampe : le pli grandit vers le bas de la bande (ourlet) au lieu de s'éteindre aux deux bords }
function plis(b, axe, liste) {
  return {
    add(g, color, opts) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const [cx, cz] = axe(y);
        const dx = x - cx;
        const dz = z - cz;
        const r = Math.hypot(dx, dz);
        if (r < 1e-6) continue;
        const th = Math.atan2(dx, dz);
        let d = 0;
        for (const f of liste) {
          const u = (f.y[1] - y) / (f.y[1] - f.y[0]); // 0 en haut de la bande, 1 en bas
          if (u <= 0 || u >= 1) continue;
          const w = f.rampe ? u * u * (3 - 2 * u) : Math.sin(Math.PI * u);
          let A = 1;
          if (f.l) {
            const da = Math.atan2(Math.sin(th - f.a), Math.cos(th - f.a));
            A = Math.exp(-((da / f.l) ** 2));
          }
          d += f.h * w * A * Math.cos(2 * Math.PI * (f.n ?? 0) * u + (f.m ?? 0) * th);
        }
        const k = (r + d) / r;
        p.setXYZ(i, cx + dx * k, y, cz + dz * k);
      }
      if (g.index) {
        g.computeVertexNormals();
        // couture d'un profil tourné (sommets confondus, normales différentes) : normales moyennées
        const n = g.attributes.normal;
        const vus = new Map();
        for (let i = 0; i < p.count; i++) {
          const cle = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
          const j = vus.get(cle);
          if (j === undefined) {
            vus.set(cle, i);
            continue;
          }
          const nx = n.getX(i) + n.getX(j);
          const ny = n.getY(i) + n.getY(j);
          const nz = n.getZ(i) + n.getZ(j);
          const l = Math.hypot(nx, ny, nz) || 1;
          n.setXYZ(i, nx / l, ny / l, nz / l);
          n.setXYZ(j, nx / l, ny / l, nz / l);
        }
      }
      return b.add(g, color, opts);
    },
  };
}

// bourrelet tourné (revers de manche ou de jambe, col de botte) : anneau épais, du rayon intérieur ri
// (enfoui dans le membre) au rayon extérieur ro, de hauteur h, bords arrondis ; profil montant (faces
// vers l'extérieur)
function bourrelet(b, color, p, ri, ro, h, seg = 12) {
  const k = Math.min((ro - ri) * 0.45, h * 0.3);
  const prof = [[ri, -h / 2], [ro - k, -h / 2], [ro, 0], [ro - k, h / 2], [ri, h / 2]];
  b.add(G.lathe(prof, seg), color, { p });
}

// Plaque bombée posée sur le torse (bavette, poche, patte du gilet) : contour en superellipse (coins
// ronds) de centre (xc, yc), demi-largeur w, demi-hauteur h ; épaisseur ep au centre, bord arrondi qui
// s'enfonce de 3 mm sous la surface de base (base : décollement de cette surface, 0 = le torse).
// Une seule peau (le dessous est dans le torse), lisse : normales moyennées.
const COQUE_K = [0.55, 0.88, 1];
function coque(b, color, xc, yc, w, h, ep, base = 0, seg = 18, ks = COQUE_K) {
  const pos = [];
  const put = (u, v, k) => {
    const x = xc + u * w;
    const y = yc + v * h;
    const lift = base - 0.003 + (ep + 0.003) * Math.sqrt(Math.max(0, 1 - k ** 6));
    const { p } = surTorse(y, x, lift);
    pos.push(p.x, p.y, p.z);
  };
  put(0, 0, 0);
  for (const k of ks) {
    for (let j = 0; j < seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      put(k * Math.sign(c) * Math.abs(c) ** 0.5, k * Math.sign(s) * Math.abs(s) ** 0.5, k);
    }
  }
  const idx = [];
  for (let j = 0; j < seg; j++) idx.push(0, 1 + j, 1 + ((j + 1) % seg));
  for (let i = 1; i < ks.length; i++) {
    const a0 = 1 + (i - 1) * seg;
    const a1 = 1 + i * seg;
    for (let j = 0; j < seg; j++) {
      const j1 = (j + 1) % seg;
      idx.push(a0 + j, a1 + j, a1 + j1, a0 + j, a1 + j1, a0 + j1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, color);
}

// Bretelle large : ruban plat (section en ellipse, demi-largeur w, demi-épaisseur t) qui épouse le torse
// le long d'une courbe donnée par des points de passage [y, angle, décollement] ; bouts arrondis.
function ruban(b, color, ctrl, w = 0.017, t = 0.0042, sides = 6, n = 10) {
  const courbe = new THREE.CatmullRomCurve3(ctrl.map(([y, phi, e]) => new THREE.Vector3(y, phi, e)));
  const P = [];
  const N = [];
  for (const q of courbe.getPoints(n)) {
    const s = surf(q.x, q.y);
    P.push(s.p.addScaledVector(s.n, q.z));
    N.push(s.n);
  }
  const rings = P.map((c, i) => {
    const T = P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
    const Bn = new THREE.Vector3().crossVectors(T, N[i]).normalize();
    const Nn = new THREE.Vector3().crossVectors(Bn, T).normalize();
    return { c, T, Bn, Nn, k: 1 };
  });
  // bouts : un anneau rétréci, puis une pointe
  const bout = (r, sgn) => ({ ...r, c: r.c.clone().addScaledVector(r.T, sgn * w * Math.sin(0.9)), k: Math.cos(0.9) });
  const all = [bout(rings[0], -1), ...rings, bout(rings[n], 1)];
  const pos = [];
  for (const r of all) {
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2;
      const v = r.c.clone().addScaledVector(r.Bn, w * r.k * Math.cos(th)).addScaledVector(r.Nn, t * r.k * Math.sin(th));
      pos.push(v.x, v.y, v.z);
    }
  }
  const t0 = rings[0].c.clone().addScaledVector(rings[0].T, -w);
  const t1 = rings[n].c.clone().addScaledVector(rings[n].T, w);
  pos.push(t0.x, t0.y, t0.z, t1.x, t1.y, t1.z);
  const tip0 = all.length * sides;
  const idx = [];
  for (let i = 0; i < all.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j;
      const bb = i * sides + ((j + 1) % sides);
      idx.push(a, a + sides, bb, bb, a + sides, bb + sides);
    }
  }
  const last = (all.length - 1) * sides;
  for (let j = 0; j < sides; j++) {
    const j1 = (j + 1) % sides;
    idx.push(j1, j, tip0);
    idx.push(last + j, tip0 + 1, last + j1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, color);
}

function buildAventurier(av, modele) {
  const P = new Parts(modele ? [] : null);
  const skin = peauJoueur(SKINS[av.skin]);
  const hair = HAIR_COLORS[av.hairColor];
  const hairDark = tint(hair, 0.86);
  const top = CLOTH_COLORS[av.topColor];
  const bot = CLOTH_COLORS[av.bottomColor];
  const shoe = SHOE_COLORS[av.shoesColor];
  const dress = av.top === 'robe';
  const pants = !dress && (av.bottom === 'pantalon' || av.bottom === 'salopette');
  const overalls = !dress && av.bottom === 'salopette';
  // t-shirt oversize, porté par-dessus le jean ou le short ; ajusté sous la salopette et dans la jupe
  const ample = av.top === 'tshirt' && (av.bottom === 'pantalon' || av.bottom === 'short');

  // --- tête : crâne, visage et oreilles sont un maillage à part, sous l'os HEAD (./sculpte.js teteGeometry, posé par
  // Character.js avec le visage peint) ; ici, la coupe et les accessoires ---
  const Acc = P.on(B.HEAD, ID.limb);
  if (!modele) HAIR_STYLES[av.hair].build(P, hair, hairDark, av);

  if (av.top !== 'tshirt') cou(P, skin, ENC.membre);
  else {
    // le cou du modèle porte dans son relief l'empreinte du col roulé, qui la cachait : peau lisse à sa place, sous le menton
    cou(P, skin, ENC.membre, (x, y) => y > 1.112);
    couNu(P, skin, { os: B.NECK, id: ENC.membre, mat: MAT.peau, poids: COU });
  }

  // --- torse : le haut en tranches du profil (rayures du pull), le bas de la salopette en dessous de la
  // ceinture ---
  const T = P.on(B.TORSO, ENC.pull, true);
  const y0 = TORSO[0][0];
  if (av.top === 'pull') pull(P, top, ENC, !overalls);
  else if (ample) tshirtAmple(P, top, { id: ENC.ceinture, idCol: ENC.col, mat: MAT.fil, col: av.accessory === 'echarpe' ? null : mixHex(top, CREAM, 0.07) }); // (fil : étoffe lisse, sans mailles)
  else if (av.top === 'tshirt') tshirt(P, top, ENC, !overalls);
  else band(T, TORSO, pants ? TAILLE : y0, HAUT, top, ZT, 24);
  if (av.top === 'gilet') {
    // gilet ouvert sur un t-shirt crème : patte crème sur le devant, trois boutons
    coque(P.on(B.TORSO, ENC.patte), CREAM, 0, 0.94, 0.03, 0.13, 0.004, 0, 16, [0.5, 0.85, 1]);
    const BG = P.on(B.TORSO, ENC.boutonGilet);
    for (let i = 0; i < 3; i++) {
      const y = 1.03 - i * 0.065;
      const { p, n } = surTorse(y, 0.046, 0.003);
      BG.add(G.sphere(0.0105, 10, 3), LAITON, { p: p.toArray(), s: [1, 1, 0.6], r: vers(n) });
    }
  }
  // col rond (au pied du cou, là où le torse se referme) ; caché par l'écharpe
  const yCol = HAUT - 0.024;
  const collar = av.top === 'pull' || av.top === 'robe' ? CREAM : mixHex(top, CREAM, av.top === 'tshirt' ? 0.07 : 0.45);
  // (assez haut et épais pour envelopper la base du cou : de face, pas de peau entre le col et le menton)
  if (ample) {
    // col compris dans le t-shirt oversize (tshirtAmple.js)
  } else if (av.accessory !== 'echarpe' && av.top === 'tshirt') {
    // t-shirt : col rond et fin, posé sur le bord coupé du torse (sculpte.js), le cou reste nu
    P.on(B.TORSO, ENC.col, MAT.tricot).add(G.torus(0.0575, 0.0115, 10, 40), collar, { p: [0, (ENCOLURE - 0.005) / GABARIT.corps, -0.002], r: [Math.PI / 2, 0, 0], s: [1.08, 0.94, 1] });
  } else if (av.accessory !== 'echarpe') P.on(B.TORSO, ENC.col).add(G.torus(0.064, 0.016, 6, 16), collar, { p: [0, yCol + 0.006, 0.004], r: [Math.PI / 2, 0, 0], s: [1.12, 0.95, 1] });
  if (overalls) salopette(P, bot, ENC);
  else if (pants && !ample) ceinture(P, bot, ENC, CUIR_JEAN); // (le t-shirt oversize la cacherait)

  // --- bassin, jupe, robe ---
  if (pants) pantalon(P, bot, skin, ENC, { marche: av.shoes === 'marche' });
  else band(P.on(B.HIPS, ENC.pull, true), HIPS, HIPS[0][0], HIPS[HIPS.length - 1][0], dress ? top : bot, ZH, 24);
  // (profils montants : un profil tourné qui descend a ses faces vers l'intérieur ; évasés sous la
  // hauteur des poings, écartés au repos à ±0,25)
  if (dress) {
    // godets : six ondes autour, qui naissent sous la taille et s'ouvrent vers l'ourlet
    plis(P.on(B.SKIRT, ENC.pull, true), () => [0, 0], [{ y: [0.42, 0.7], h: 0.009, m: 6, rampe: true }]).add(G.lathe([[0.235, 0.42], [0.246, 0.434], [0.243, 0.46], [0.222, 0.52], [0.194, 0.6], [0.176, 0.68], [0.16, 0.76], [0.146, 0.85]], 24), top, { s: [1, 1, 0.84] });
  } else if (av.bottom === 'jupe') {
    plis(P.on(B.SKIRT, ENC.jupe, true), () => [0, 0], [{ y: [0.5, 0.72], h: 0.008, m: 6, rampe: true }]).add(G.lathe([[0.205, 0.5], [0.216, 0.512], [0.213, 0.54], [0.196, 0.6], [0.177, 0.68], [0.158, 0.77], [0.146, 0.815]], 24), bot, { s: [1, 1, 0.84] });
  }

  // --- bras ---
  for (const sx of [-1, 1]) {
    const L = sx < 0;
    const A = P.on(L ? B.ARM_L : B.ARM_R, ENC.membre, true);
    const F = P.on(L ? B.FORE_L : B.FORE_R, ENC.membre, true);
    const [sx0, sy0] = R[L ? B.ARM_L : B.ARM_R];
    const [ex, ey] = R[L ? B.FORE_L : B.FORE_R];
    const [hx, hy, hz] = R[L ? B.HAND_L : B.HAND_R];
    const xm = sx0 + sx * 0.004;
    if (av.top === 'pull') {
      // manches continues de l'épaule au poignet : sculpte.js, pull
    } else if (av.top === 'gilet') {
      // manche bouffante : tranches de la manche (rayures du pull) raccordées anneau sur anneau (même axe,
      // mêmes rayons aux joints : aucune fente), l'épaule en dôme (bout rond de la tranche du haut, tournée
      // vers le haut), bout rond au coude ; 10 côtés (budget des cheveux, 03/11/2026)
      const yb = ey + 0.015;
      limb(A, top, [[xm, (sy0 + yb) / 2, 0], [xm, sy0, 0]], [0.062, 0.06], { sides: 16, rings: 2, end: 'round' });
      limb(A, top, [[xm, (sy0 + yb) / 2, 0], [xm, yb, 0]], [0.062, 0.054], { sides: 16, rings: 2, end: 'round' });
    } else if (av.top === 'tshirt') {
      // manche courte : sculpte.js, tshirt ; ourlet au bord ; bras nu d'un seul tenant, plié au coude comme la manche
      const os = L ? B.ARM_L : B.ARM_R;
      const poids = poidsManche(sx);
      const yb = MANCHE_COURTE / GABARIT.corps;
      const xb = sx * 0.1655;
      if (!ample) bourrelet(P.on(os, ENC.reversManche, MAT.tricot, poids), tint(top, 0.92), [xb, yb, 0], 0.036, 0.0525, 0.016, 28);
      limb(P.on(os, ENC.membre, MAT.peau, poids), skin, [[sx * 0.1625, yb + 0.055, 0], [xb, yb, 0.001], [ex + sx * 0.001, ey, 0.001], [(ex + hx) / 2 + sx * 0.002, (ey + hy) / 2 + 0.02, 0.004], [hx, hy + 0.09, hz * 0.8], [hx, hy + 0.03, hz]], [0.034, 0.0395, 0.0365, 0.037, 0.0335, 0.031], { sides: 20, rings: 11, end: 'round' });
      poignetNu(P, skin, { sx, id: ENC.membre, mat: MAT.peau });
    } else {
      // robe : manche bouffante courte, bras nu
      P.on(L ? B.ARM_L : B.ARM_R, ENC.pull, true).add(G.sphere(0.07, 10, 7), top, { p: [sx0 - sx * 0.006, sy0 - 0.006, 0], s: [1, 0.88, 1] });
      tube(A, skin, [[sx0, sy0, 0], [sx0 + sx * 0.003, (sy0 + ey) / 2, 0], [ex, ey, 0]], [0.05, 0.048, 0.045], 10, 3);
    }
    // avant-bras : manche longue du gilet (revers crème au poignet), ou bras nu
    if (av.top !== 'pull' && av.top !== 'tshirt') {
      const longue = av.top === 'gilet';
      tube(longue ? F : P.on(L ? B.FORE_L : B.FORE_R, ENC.membre, MAT.peau), longue ? top : skin, [[ex, ey + 0.01, 0], [(ex + hx) / 2, (ey + hy) / 2 + 0.01, 0.002], [hx, hy + 0.03, hz]], longue ? [0.05, 0.047, 0.042] : [0.044, 0.04, 0.034], 16, 4);
      if (longue) bourrelet(P.on(L ? B.FORE_L : B.FORE_R, ENC.reversManche), CREAM, [hx, hy + 0.05, hz * 0.6], 0.034, 0.054, 0.028, 18);
    }
  }
  mains(P, skin, ENC.membre, av.top === 'tshirt' ? 0.641 : undefined);

  if (av.wrist === 'bracelet') bracelet(P, BIJOU_COLORS[av.wristColor], av.wristColor < METAUX, av.top);

  // --- jambes et chaussures ---
  const bare = dress || av.bottom === 'jupe';
  const marche = av.shoes === 'marche';
  const pluie = av.shoes === 'bottes';
  for (const sx of [-1, 1]) {
    const L = sx < 0;
    const Th = P.on(L ? B.THIGH_L : B.THIGH_R, ENC.membre, true);
    const Sh = P.on(L ? B.SHIN_L : B.SHIN_R, ENC.membre, true);
    const Fo = P.on(L ? B.FOOT_L : B.FOOT_R, ENC.membre);
    const [tx, ty] = R[L ? B.THIGH_L : B.THIGH_R];
    const [kx, ky] = R[L ? B.SHIN_L : B.SHIN_R];
    const [fx, fy, fz] = R[L ? B.FOOT_L : B.FOOT_R];
    // axe du tibia (du genou à la cheville, un peu en avant en bas)
    const zs = (y) => (fz * (ky - y)) / (ky - fy);
    const thighPts = [[tx - sx * 0.01, ty + 0.03, 0], [tx, ty - 0.07, 0.003], [(tx + kx) / 2, (ty + ky) / 2 - 0.04, 0.002], [kx, ky, 0]];
    if (pants) {
      // jambe du pantalon, revers et cheville : sculpte.js, pantalon ; sous d'autres chaussures, la cheville descend
      if (!marche) tube(P.on(L ? B.SHIN_L : B.SHIN_R, ENC.membre, MAT.peau), skin, [[fx, 0.24, zs(0.24)], [fx, fy + 0.06, zs(fy + 0.06)], [fx, fy, fz]], [0.05, 0.047, 0.044], 14, 3);
    } else if (av.bottom === 'short') {
      tube(Th, skin, thighPts, [0.07, 0.078, 0.07, 0.064], 14, 5);
      tube(P.on(L ? B.THIGH_L : B.THIGH_R, ENC.pull, true), bot, [[tx - sx * 0.01, ty + 0.03, 0], [tx + sx * 0.004, ty - 0.15, 0.002]], [0.078, 0.09], 18, 3);
    } else {
      tube(Th, skin, thighPts, [0.07, 0.078, 0.07, 0.064], 10, 5);
    }
    if (!pants) {
      // tibia nu : mollet, cheville (enfouie dans la chaussure)
      tube(Sh, skin, [[kx, ky + 0.02, 0], [kx, ky - 0.1, zs(ky - 0.1)], [fx, fy + 0.06, zs(fy + 0.06)], [fx, fy, fz]], [0.064, 0.066, 0.052, 0.046], 10, 5);
    }

    if (marche) continue; // (les deux bottes : sculpte.js, plus bas)
    if (av.shoes === 'baskets') {
      Fo.add(G.sphere(0.076, 12, 7), shoe, { p: [fx, 0.07, fz + 0.03], s: [0.95, 0.82, 1.6] });
      Fo.add(G.sphere(0.079, 12, 5), shoe === CREAM ? '#e2d3b4' : '#fffaf0', { p: [fx, 0.022, fz + 0.03], s: [1, 0.28, 1.62] });
      Fo.add(G.sphere(0.013, 10, 6), '#fffaf0', { p: [fx, 0.129, fz + 0.07] });
    } else if (pluie) {
      // bottes de pluie : tige haute (os du tibia) à revers, pied et semelle
      P.on(L ? B.SHIN_L : B.SHIN_R, ID.body).add(G.lathe([[0.07, 0.04], [0.083, 0.08], [0.086, 0.2], [0.088, 0.28], [0.093, 0.29], [0.094, 0.31], [0.088, 0.318], [0.072, 0.316]], 12), shoe, { p: [fx, 0, 0.018] });
      P.on(L ? B.FOOT_L : B.FOOT_R, ENC.pied).add(G.sphere(0.08, 12, 7), shoe, { p: [fx, 0.068, fz + 0.03], s: [1, 0.72, 1.5] });
      P.on(L ? B.FOOT_L : B.FOOT_R, ENC.semelle).add(G.sphere(0.083, 12, 5), tint(shoe, 0.72), { p: [fx, 0.024, fz + 0.03], s: [1.03, 0.3, 1.56] });
    } else {
      // sandales : pied nu, semelle, bride
      Fo.add(G.sphere(0.066, 12, 7), skin, { p: [fx, fy - 0.04, fz + 0.03], s: [0.86, 0.6, 1.62] });
      P.on(L ? B.FOOT_L : B.FOOT_R, ENC.semelle).add(box(0.115, 0.02, 0.25, 0.009), shoe, { p: [fx, 0.01, fz + 0.03] });
      P.on(L ? B.FOOT_L : B.FOOT_R, ENC.lacet).add(G.torus(0.052, 0.011, 6, 12), shoe, { p: [fx, fy - 0.025, fz + 0.05], r: [Math.PI / 2 - 0.4, 0, 0], s: [1, 1.2, 1] });
    }
  }

  if (marche) bottes(P, shoe, ENC);

  // --- accessoire (teinte au choix) ---
  const acc = av.accessory;
  const ac = CLOTH_COLORS[av.accessoryColor];
  if (av.head === 'bob') {
    // dessiné pour le crâne chibi, à l'échelle de la tête ; dôme calé sur la calotte des cheveux (la casquette est une
    // pièce à part, qui bouge : entities/character/casquette.js)
    const hc = CLOTH_COLORS[av.headColor];
    Acc.add(G.cyl(0.36 * K, 0.38 * K, 0.03 * K, 18), hc, { p: [0, HC + 0.17 * K, -0.02 * K], r: [-0.12, 0, 0], s: [FACE.SX, 1, 1] });
    Acc.add(G.sphere(0.27 * K, 14, 8), hc, { p: [0, HC + 0.2 * K, -0.085 * K], s: [1.2, 0.74, 1.24] });
    Acc.add(G.torus(0.285 * K, 0.022 * K, 6, 20), CREAM, { p: [0, HC + 0.22 * K, -0.08 * K], r: [Math.PI / 2 - 0.12, 0, 0], s: [1.19, 1.23, 1] });
  }
  if (acc === 'echarpe') {
    // tours plissés et bague de cuir : sculpte.js ; pans sur leurs os à ressort (SCARF, SCARF_B), remplacés
    // par du vrai tissu en jeu (echarpeTissu.js)
    echarpe(P, ac, { id: ENC.col, idBague: ENC.bague });
    if (!modele) PANS.forEach((pan, i) => panFlottant(P.on(pan.os, ENC.pan[i]), i ? tint(ac, 0.93) : ac, R[pan.os], pan));
  } else if (acc === 'barrette' && !av.head) {
    const p = onCap(0.8, 0.15 * K, 0.05 * K); // posée sur les mèches de la coupe, au-dessus de la tempe droite
    const r = 0.036 * K;
    Acc.add(G.sphere(r, 10, 6), ac, { p: [p[0] - 0.03 * K, p[1], p[2]], s: [1.3, 0.8, 0.5], r: [0, 0.6, 0.2] });
    Acc.add(G.sphere(r, 10, 6), ac, { p: [p[0] + 0.03 * K, p[1] - 0.012 * K, p[2] - 0.02 * K], s: [1.3, 0.8, 0.5], r: [0, 0.6, -0.2] });
    Acc.add(G.sphere(0.018 * K, 10, 6), '#fffaf0', { p: [p[0], p[1] - 0.006 * K, p[2] + 0.004 * K] });
  } else if (acc === 'lunettes') {
    // verres devant les yeux, branches du bord extérieur du verre jusqu'au dessus de l'oreille
    const verre = tint(ac, 0.8);
    const fil = 0.0065;
    // cotes affichées (yeux de yeuxVolume.js, joue et sourcils en relief) ; la tête est réduite par son os
    const e3 = GABARIT.tete;
    const lieu = (x, y, z) => versDessin(B.HEAD, [x, y, z].map((v, k) => (v - GABARIT.REST[B.HEAD][k]) / e3[k] + GABARIT.REST[B.HEAD][k]));
    for (const sx of [-1, 1]) {
      Acc.add(G.torus(0.047 / e3[1], fil, 6, 24), verre, { p: lieu(sx * 0.073, 1.186, 0.161), r: [0, sx * 0.42, 0] });
      const a = new THREE.Vector3(...lieu(sx * 0.117, 1.19, 0.142));
      const b = new THREE.Vector3(...lieu(sx * 0.16, 1.222, 0));
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      Acc.add(G.cyl(fil * 0.75, fil * 0.75, a.distanceTo(b), 8), verre, { p: a.clone().add(b).multiplyScalar(0.5).toArray(), r: [e.x, e.y, e.z] });
    }
    Acc.add(G.cyl(fil * 0.75, fil * 0.75, 0.066, 8), verre, { p: lieu(0, 1.19, 0.179), r: [0, 0, Math.PI / 2] });
  }

  // --- dos : sac à dos (teinte au choix), os BAG ---
  if (av.back === 'sac') {
    const sc = CLOTH_COLORS[av.backColor];
    surSac(P.on(B.BAG, ENC.sac), boule(...SAC.h, 8, 6, SAC.e), sc, [0, 0, 0]);
    // poche avant (dans la moitié basse, un peu à gauche : l'épée est à droite, GABARIT.epeeSac), rabat qui
    // la coiffe, bord libre décollé ; boucle de laiton au bord du rabat
    for (const [k, id, color, hs] of [['poche', ENC.pocheSac, tint(sc, 0.9), 4], ['rabat', ENC.rabat, tint(sc, 1.1), 4], ['boucle', ENC.boucle, LAITON, 4]]) {
      const q = SAC[k];
      surSac(P.on(B.BAG, id), boule(...q.h, k === 'boucle' ? 4 : 8, hs, q.e), color, q.p, q.r);
    }
    // bretelles : rubans plats sur le torse, du haut du sac (enfouies dedans) par-dessus l'épaule, sous les
    // bretelles de la salopette (moins décollées), jusque sous le bras ; points [y, x, décollement]
    const ys = shoulderTop(0.108);
    const [e0, e1, e2] = ample ? [0.027, 0.026, 0.018] : [0.003, 0.003, 0.003]; // par-dessus le t-shirt oversize
    for (const sx of [-1, 1]) {
      const dos = (y, x, e) => [y, sx * (Math.PI - Math.asin(Math.min(1, x / radiusAt(TORSO, y)))), e];
      const ctrl = [
        [0.872, angle(0.872, sx * 0.148), e0], [0.94, angle(0.94, sx * 0.128), e1], [1.0, angle(1.0, sx * 0.112), e2],
        [ys, sx * Math.PI / 2, ample ? 0.007 : 0.003],
        dos(1.02, 0.1, ample ? 0.014 : 0.003), dos(0.985, 0.088, 0.03), dos(0.97, 0.082, 0.06),
      ];
      ruban(P.on(B.TORSO, ENC.sangle), tint(sc, 0.82), ctrl, 0.014, 0.0035, 5, ample ? 14 : 6);
    }
  }

  const geo = P.build();
  if (modele) geo.userData.pieces = P.modele;
  return geo;
}
// Pour les tests (tests/echarpe-sac.test.js) : profil du torse, sac, nœud et pans de l'écharpe (positions
// de dessin)
export const VOLUMES = { TORSO, ZT, SAC, PANS, EP_PAN };

// Ressorts des pans de l'écharpe et du sac (Character.js, avec stepHair de cheveux.js ; repère du torse) :
// direction moyenne au repos (unitaire), bras de levier (m), butées [arrière, avant] de la bascule (x) et
// [intérieur, extérieur] du roulis (z), en rad. Pans : jusqu'à presque l'horizontale vers l'arrière, peu
// vers l'avant (l'épaule) et vers l'intérieur (le sac) ; sac : petit débattement, presque rien vers le dos.
// Butées vérifiées par tests/echarpe-sac.test.js (rien dans le torse, le sac ni la tête).
export const DYN_PANS = PANS.map(({ os, dir, L }) => ({ os, dir: new THREE.Vector3(...dir).normalize().toArray(), lever: L * 0.55, x: [-0.12, 0.5], z: [-0.1, 0.45] }));
export const DYN_SAC = { os: B.BAG, dir: [0, -0.954, 0.3], lever: 0.12, x: [-0.03, 0.08], z: [-0.04, 0.04] };
// Jupe et robe (os SKIRT, pivot au bassin) : cloche qui pend jusqu'à l'ourlet (≈ 0,22 m sous le pivot) ;
// + : l'ourlet part en arrière (course, vent de face), − : en avant ; roulis de côté (21/11/2026 : même
// physique que les cheveux, cheveux.js JUPE)
export const DYN_JUPE = { os: B.SKIRT, dir: [0, -1, 0.04], lever: 0.22, x: [-0.3, 0.5], z: 0.35 };

export default fiche('PER-001', 'corps-visage', 'Corps et visage', perso(() => Character, {}, 'avatar'), {
  variants: [{ label: 'Yeux ovales', params: { eyes: 'ovale' } }, { label: 'Yeux ronds', params: { eyes: 'rond' } }, { label: 'Yeux en amande', params: { eyes: 'amande' } }],
  tags: ['atlas d\'expressions'],
});
