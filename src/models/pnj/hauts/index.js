// Hauts des PNJ (PNJ-008 à PNJ-015) : t-shirt, chemise (manches roulées, torchon à l'épaule), marinière,
// gilet (épingles et mètre ruban de couturière, ou châle), blouson, manteau (cape, étoiles), ciré, tablier
// (toile ou cuir). Chaque haut fixe les couleurs du buste et des bras (plan, kit.js) puis dessine ses
// garnitures (extras) ; couleur : la teinte du génome, couleur2 : garnitures (cols, revers, boutons).
import * as THREE from 'three';
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { B, TORSE, ZT, CREME, LAITON, seg, tube, boule, anneau, surTorse, vers, rayures, rayon, tint } from '../kit.js';

const HAUT = TORSE[TORSE.length - 1][0];
const BAS = TORSE[0][0];
const torse = (pl, c) => { pl.torse = [[BAS, HAUT, c]]; };

// boutons sur le devant du buste, de y0 vers le bas, à l'écart x du milieu
function boutons(b, color, ctx, n, y0, pas, x = 0) {
  for (let i = 0; i < n; i++) {
    const { p, n: nn } = surTorse(y0 - i * pas, x, 0.004);
    boule(b, color, p.toArray(), [0.011, 0.011, 0.006], ctx, vers(nn), [10, 3]);
  }
}
// coque tournée ouverte devant (gilet, châle, cape) : profil [rayon, y] montant, ouverture `fente` (rad)
// centrée sur +z
export function coque(b, color, pts, fente, ctx, dz = 0, zs = ZT) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg(ctx, 14, 7), fente / 2, Math.PI * 2 - fente);
  b.add(g, color, { p: [0, 0, dz], s: [1, 1, zs] });
}
// panneau courbe sur le devant (tablier, bavette) : morceau de cylindre ouvert, centré sur +z
export function panneau(b, color, r, y0, y1, largeur, ctx, dz = 0, zs = ZT) {
  const g = new THREE.CylinderGeometry(r, r * 1.04, y1 - y0, seg(ctx, 8, 4), 1, true, -largeur / 2, largeur);
  b.add(g, color, { p: [0, (y0 + y1) / 2, dz], s: [1, 1, zs] });
}

// profil de la cape [y, rayon] (pour poser les étoiles sur sa surface)
const CAPE = [[0.3, 0.3], [0.55, 0.27], [0.8, 0.23], [0.98, 0.2], [1.08, 0.13]];

export const HAUTS = {
  tshirt: {
    plan(pl, p) {
      torse(pl, p.couleur);
      pl.bras = { manche: 'courte', couleur: p.couleur, revers: p.couleur2 };
      pl.col = p.couleur2;
    },
  },
  chemise: {
    plan(pl, p) {
      torse(pl, p.couleur);
      pl.bras = { manche: p.options.manches === 'roulees' ? 'roulee' : 'longue', couleur: p.couleur, revers: p.couleur2 };
    },
    extras(ctx, p) {
      const T = ctx.P.on(B.TORSO, ctx.ids.trim);
      // col : deux pointes rabattues sous le menton ; trois boutons
      if (!ctx.lod) for (const sx of [-1, 1]) boule(T, p.couleur2, [sx * 0.04, 1.065, 0.075], [0.034, 0.008, 0.028], ctx, [-0.5, sx * 0.4, sx * 0.5], [10, 3]);
      boutons(T, p.couleur2, ctx, ctx.lod ? 0 : 3, 1.0, 0.07);
      // torchon sur l'épaule gauche : drap plié qui pend devant et derrière, liseré de couleur
      if (p.options.torchon) {
        boule(T, CREME, [-0.115, 1.0, 0.07], [0.045, 0.1, 0.009], ctx, [-0.25, 0, -0.12], [10, 4]);
        boule(T, CREME, [-0.115, 0.98, -0.08], [0.045, 0.1, 0.009], ctx, [0.25, 0, -0.12], [10, 4]);
        if (!ctx.lod) boule(ctx.P.on(B.TORSO, ctx.ids.hair), p.couleur2, [-0.115, 0.925, 0.095], [0.046, 0.012, 0.01], ctx, [-0.25, 0, -0.12], [10, 3]);
      }
    },
  },
  mariniere: {
    plan(pl, p) {
      pl.torse = [[BAS, 0.74, p.couleur], ...rayures(0.74, 1.04, CREME, p.couleur, 7), [1.04, HAUT, CREME]];
      pl.bras = { manche: 'roulee', couleur: CREME, revers: p.couleur };
      pl.col = CREME;
    },
  },
  gilet: {
    plan(pl, p) {
      torse(pl, p.couleur2);
      pl.bras = { manche: 'longue', couleur: p.couleur2, revers: tint(p.couleur2, 0.92) };
      pl.col = p.couleur2;
    },
    extras(ctx, p) {
      // gilet sans manches ouvert devant, sur la chemise
      const pts = [[0.168, 0.75], [0.175, 0.8], [0.178, 0.9], [0.17, 0.98], [0.148, 1.03], [0.105, 1.07]];
      coque(ctx.P.on(B.TORSO, ctx.ids.trim), p.couleur, ctx.lod ? [pts[0], pts[2], pts[5]] : pts, 0.55, ctx, 0.003, ZT * 1.02);
      const g = p.options.garniture;
      if (g === 'couturiere') {
        // mètre ruban autour du cou (deux pans jaunes devant) et pelote d'épingles sur la poitrine
        const M = ctx.P.on(B.TORSO, ctx.ids.hair);
        for (const sx of [-1, 1]) tube(M, '#f6d78a', [[sx * 0.05, 1.085, 0.03], [sx * 0.075, 1.0, 0.13], [sx * 0.08, 0.86, 0.15]], [0.008, 0.008, 0.008], ctx);
        const { p: q, n } = surTorse(0.95, 0.09, 0.012);
        boule(M, '#ef9bb5', q.toArray(), [0.026, 0.026, 0.016], ctx, vers(n));
        if (!ctx.lod) boule(M, LAITON, [q.x, q.y + 0.02, q.z + 0.008], [0.006, 0.006, 0.006], ctx, [0, 0, 0], [10, 3]);
      } else if (g === 'chale') {
        // châle sur les épaules : cône ouvert devant, pointe dans le dos
        const C = ctx.P.on(B.TORSO, ctx.ids.hair);
        coque(C, p.couleur, [[0.215, 0.88], [0.205, 0.96], [0.17, 1.04], [0.1, 1.085]], 0.9, ctx, -0.004, ZT * 1.05);
        boule(C, p.couleur, [0, 0.86, -0.15], [0.09, 0.08, 0.03], ctx, [0.15, 0, Math.PI / 4]);
      } else boutons(ctx.P.on(B.TORSO, ctx.ids.hair), LAITON, ctx, ctx.lod ? 0 : 3, 0.95, 0.055, 0.035);
    },
  },
  blouson: {
    plan(pl, p) {
      torse(pl, p.couleur);
      pl.bras = { manche: 'longue', couleur: p.couleur, revers: p.couleur2 };
    },
    extras(ctx, p) {
      const T = ctx.P.on(B.TORSO, ctx.ids.trim);
      // col relevé, ceinture côtelée, fermeture et deux poches de poitrine
      anneau(T, p.couleur2, [0, 1.07, 0.0], 0.075, 0.024, ctx, [Math.PI / 2 + 0.1, 0, 0], [1.08, 0.95, 1]);
      anneau(T, p.couleur2, [0, 0.74, 0], rayon(TORSE, 0.74) * 0.99, 0.018, ctx, [Math.PI / 2, 0, 0], [1, ZT, 1]);
      if (!ctx.lod) {
        for (const sx of [-1, 1]) {
          const { p: q, n: m } = surTorse(0.96, sx * 0.08, 0.004);
          boule(T, tint(p.couleur, 0.9), q.toArray(), [0.032, 0.028, 0.007], ctx, vers(m), [10, 3]);
        }
      }
    },
  },
  manteau: {
    plan(pl, p) {
      torse(pl, p.couleur);
      pl.bras = { manche: 'longue', couleur: p.couleur, revers: p.couleur2 };
      pl.col = p.couleur2;
      // pans du manteau jusqu'aux genoux (sur une jupe : le plus long l'emporte)
      if (!pl.jupe || pl.jupe.y1 > 0.38) pl.jupe = { y0: 0.79, y1: 0.38, r0: 0.18, r1: 0.25, couleur: p.couleur, zs: 0.92, ourlet: p.couleur2 };
    },
    extras(ctx, p) {
      const T = ctx.P.on(B.TORSO, ctx.ids.hair);
      boutons(T, LAITON, ctx, ctx.lod ? 0 : 2, 0.98, 0.09, 0.045);
      boutons(T, LAITON, ctx, ctx.lod ? 0 : 2, 0.98, 0.09, -0.045);
      anneau(ctx.P.on(B.TORSO, ctx.ids.trim), p.couleur2, [0, 0.79, 0], rayon(TORSE, 0.79) * 1.01, 0.014, ctx, [Math.PI / 2, 0, 0], [1, ZT, 1]);
      if (p.options.cape) {
        // cape : des épaules aux mollets, ouverte devant, un peu écartée du dos
        const C = ctx.P.on(B.TORSO, ctx.ids.limb);
        const pts = CAPE.map(([y, r]) => [r, y]);
        coque(C, p.couleur2, ctx.lod ? [pts[0], pts[2], pts[4]] : pts, 1.5, ctx, -0.03, 0.82);
        if (p.options.etoiles && !ctx.lod) {
          for (const [x, y] of [[-0.18, 0.5], [0.12, 0.62], [-0.06, 0.78], [0.17, 0.9], [-0.17, 0.92], [0.04, 0.42], [0.16, 0.36]]) {
            const r = rayon(CAPE, y);
            const z = -Math.sqrt(Math.max(0, r * r - x * x)) * 0.82 - 0.03;
            boule(C, '#f6d78a', [x, y, z - 0.006], [0.014, 0.014, 0.008], ctx, [0, 0, 0], [10, 3]);
          }
        }
      } else if (p.options.etoiles && !ctx.lod) {
        for (const [x, y] of [[-0.1, 0.95], [0.08, 0.86], [-0.06, 0.82], [0.12, 1.0]]) {
          const { p: q, n } = surTorse(y, x, 0.004);
          boule(T, '#f6d78a', q.toArray(), [0.012, 0.012, 0.006], ctx, vers(n), [10, 3]);
        }
      }
    },
  },
  cire: {
    plan(pl, p) {
      torse(pl, p.couleur);
      pl.bras = { manche: 'longue', couleur: p.couleur, revers: p.couleur };
      pl.col = p.couleur2;
      if (!pl.jupe) pl.jupe = { y0: 0.79, y1: 0.52, r0: 0.18, r1: 0.22, couleur: p.couleur, zs: 0.9 };
    },
    extras(ctx, p) {
      // capuche rabattue dans le dos, trois brandebourgs
      const T = ctx.P.on(B.TORSO, ctx.ids.trim);
      boule(T, tint(p.couleur, 0.94), [0, 1.03, -0.12], [0.11, 0.07, 0.06], ctx, [0.4, 0, 0]);
      boutons(T, p.couleur2, ctx, ctx.lod ? 1 : 2, 0.98, 0.1, 0.02);
    },
  },
  tablier: {
    // chemise aux manches roulées (couleur2), tablier par-dessus (couleur)
    plan(pl, p) {
      torse(pl, p.couleur2);
      pl.bras = { manche: 'roulee', couleur: p.couleur2, revers: tint(p.couleur2, 0.92) };
      pl.col = p.couleur2;
    },
    extras(ctx, p) {
      // bavette (buste) et tablier (os SKIRT, qui suit les cuisses) ; cordons au cou et à la taille
      const c = p.couleur;
      panneau(ctx.P.on(B.TORSO, ctx.ids.trim), c, 0.17, 0.8, 1.0, 1.15, ctx, 0.006);
      panneau(ctx.P.on(B.SKIRT, ctx.ids.trim), c, 0.2, 0.4, 0.8, 1.5, ctx, 0.01, 0.88);
      const S = ctx.P.on(B.TORSO, ctx.ids.hair);
      anneau(S, tint(c, 0.85), [0, 0.795, 0], rayon(TORSE, 0.795) * 1.03, 0.009, ctx, [Math.PI / 2, 0, 0], [1, ZT, 1]);
      if (!ctx.lod) for (const sx of [-1, 1]) tube(S, tint(c, 0.85), [[sx * 0.085, 0.995, 0.14], [sx * 0.07, 1.06, 0.07], [sx * 0.03, 1.1, -0.03]], [0.008, 0.008, 0.008], ctx);
    },
  },
};

// fiches : le mannequin porte le haut, dans une teinte qui le montre
const MONTRE = {
  tshirt: ['#7cc8b0', '#f6ead2'], chemise: ['#9cc8ec', '#f6ead2'], mariniere: ['#5b7fc4', '#f6ead2'], gilet: ['#c98f5f', '#f6ead2'],
  blouson: ['#c9a27a', '#b98a5a'], manteau: ['#9cc8ec', '#5b6fa8'], cire: ['#f6d78a', '#e8705f'], tablier: ['#e6d4bd', '#9cc8ec'],
};
const OPTIONS = {
  chemise: [{ label: 'Manches roulées, torchon', params: { options: { manches: 'roulees', torchon: true } } }],
  gilet: [{ label: 'Couturière', params: { options: { garniture: 'couturiere' } } }, { label: 'Châle', params: { options: { garniture: 'chale' } } }],
  manteau: [{ label: 'Cape étoilée', params: { options: { cape: true, etoiles: true } } }],
  tablier: [{ label: 'Cuir', params: { options: { matiere: 'cuir' }, couleur: '#9c6644' } }],
};
export default Object.keys(HAUTS).map((cle, i) => fiche(`PNJ-${String(8 + i).padStart(3, '0')}`, `pnj-haut-${cle}`, PIECES.haut[cle].nom,
  pnjFiche((q) => ({ tenue: { haut: { cle, couleur: q.couleur || MONTRE[cle][0], couleur2: MONTRE[cle][1], options: { ...(q.options || {}) } } } }), `pnj:haut:${cle}`, () => Pnj),
  { variants: [...VARIANTES, ...(OPTIONS[cle] || [])], tags: ['tenue', 'haut'] }));
