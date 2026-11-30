// Robes des PNJ (PNJ-022 à PNJ-025) : robe simple, robe longue, robe à tablier, combinaison (écailles). Une
// robe remplace le haut et le bas : elle fixe tout le plan (buste, bras, bassin, jambes, jupe).
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { B, TORSE, ZT, CREME, boule, anneau, surTorse, vers, rayon, tint } from '../kit.js';
import { panneau } from '../hauts/index.js';

const HAUT = TORSE[TORSE.length - 1][0];
const BAS = TORSE[0][0];
function corsage(pl, p, manche = 'courte') {
  pl.torse = [[BAS, HAUT, p.couleur]];
  pl.hanches = p.couleur;
  pl.bras = { manche, couleur: p.couleur, revers: p.couleur2, bouffant: manche === 'courte' };
  pl.jambes = { jambe: 'nue', couleur: p.couleur };
  pl.col = p.couleur2;
}
const ceinture = (ctx, c, y = 0.79) => anneau(ctx.P.on(B.TORSO, ctx.ids.trim), c, [0, y, 0], rayon(TORSE, y) * 1.01, 0.014, ctx, [Math.PI / 2, 0, 0], [1, ZT, 1]);

export const ROBES = {
  robe: {
    plan(pl, p) {
      corsage(pl, p);
      pl.jupe = { y0: 0.82, y1: 0.44, r0: 0.19, r1: 0.26, couleur: p.couleur, zs: 0.9, ourlet: p.couleur2 };
    },
  },
  robe_longue: {
    plan(pl, p) {
      corsage(pl, p, 'longue');
      pl.jupe = { y0: 0.82, y1: 0.12, r0: 0.19, r1: 0.31, couleur: p.couleur, zs: 0.94, ourlet: p.couleur2 };
    },
    extras: (ctx, p) => ceinture(ctx, p.couleur2),
  },
  robe_tablier: {
    plan(pl, p) {
      corsage(pl, p);
      pl.jupe = { y0: 0.82, y1: 0.3, r0: 0.19, r1: 0.28, couleur: p.couleur, zs: 0.92 };
    },
    extras(ctx, p) {
      // tablier crème noué : bavette, devant de la jupe (un peu plus court), cordon
      const t = p.couleur2 === p.couleur ? CREME : p.couleur2;
      panneau(ctx.P.on(B.TORSO, ctx.ids.trim), t, 0.17, 0.82, 0.99, 1.0, ctx, 0.008);
      panneau(ctx.P.on(B.SKIRT, ctx.ids.hair), t, 0.255, 0.36, 0.8, 1.2, ctx, 0.012, 0.93);
      ceinture(ctx, tint(t, 0.88), 0.815);
    },
  },
  combinaison: {
    plan(pl, p) {
      pl.torse = [[BAS, HAUT, p.couleur]];
      pl.hanches = p.couleur;
      pl.bras = { manche: 'longue', couleur: p.couleur, revers: p.couleur2 };
      pl.jambes = { jambe: 'longue', couleur: p.couleur, revers: p.couleur2 };
      pl.col = p.couleur2;
    },
    extras(ctx, p) {
      ceinture(ctx, p.couleur2, 0.78);
      // écailles : petites coques en relief sur le buste et les cuisses (couleur2)
      if (p.options.ecailles) {
        const E = ctx.P.on(B.TORSO, ctx.ids.hair);
        const pts = ctx.lod ? [[-0.07, 0.9], [0.07, 0.9]] : [[-0.1, 0.98], [0.1, 0.98], [0, 0.92], [-0.1, 0.86], [0.1, 0.86], [0, 0.82]];
        for (const [x, y] of pts) {
          const { p: q, n } = surTorse(y, x, 0.003);
          boule(E, p.couleur2, q.toArray(), [0.03, 0.022, 0.008], ctx, vers(n), [10, 3]);
        }
        if (!ctx.lod) {
          for (const sx of [-1, 1]) {
            const C = ctx.P.on(sx < 0 ? B.THIGH_L : B.THIGH_R, ctx.ids.hair);
            boule(C, p.couleur2, [sx * 0.1, 0.52, 0.07], [0.028, 0.02, 0.008], ctx, [0, 0, 0], [10, 3]);
          }
        }
      }
    },
  },
};

const MONTRE = { robe: ['#ef9bb5', '#f6ead2'], robe_longue: ['#c7b2e6', '#5b6fa8'], robe_tablier: ['#6aa898', '#f6ead2'], combinaison: ['#6ec3a8', '#5aa6c8'] };
const OPTIONS = { combinaison: [{ label: 'Écailles', params: { options: { ecailles: true } } }] };
export default Object.keys(ROBES).map((cle, i) => fiche(`PNJ-${String(22 + i).padStart(3, '0')}`, `pnj-robe-${cle.replace('_', '-')}`, PIECES.robe[cle].nom,
  pnjFiche((q) => ({ tenue: { robe: { cle, couleur: MONTRE[cle][0], couleur2: MONTRE[cle][1], options: { ...(q.options || {}) } } } }), `pnj:robe:${cle}`, () => Pnj),
  { variants: [...VARIANTES, ...(OPTIONS[cle] || [])], tags: ['tenue', 'robe'] }));
