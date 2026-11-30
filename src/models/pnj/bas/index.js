// Bas des PNJ (PNJ-016 à PNJ-021) : pantalon, pantalon roulé, short, salopette, jupe, jupe longue. Chaque bas
// fixe les couleurs du bassin et des jambes (plan, kit.js), la jupe éventuelle (os SKIRT), puis dessine ses
// garnitures (ceinture, bavette et bretelles de la salopette).
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { B, TORSE, ZT, LAITON, tube, boule, anneau, surTorse, vers, rayon, tint } from '../kit.js';
import { panneau } from '../hauts/index.js';

const ceinture = (ctx, c, y = 0.775) => anneau(ctx.P.on(B.TORSO, ctx.ids.trim), c, [0, y, 0], rayon(TORSE, y) * 1.01, 0.013, ctx, [Math.PI / 2, 0, 0], [1, ZT, 1]);

export const BAS = {
  pantalon: {
    plan(pl, p) {
      pl.hanches = p.couleur;
      pl.jambes = { jambe: 'longue', couleur: p.couleur, revers: null };
    },
    extras: (ctx, p) => ceinture(ctx, p.couleur2),
  },
  pantalon_roule: {
    plan(pl, p) {
      pl.hanches = p.couleur;
      pl.jambes = { jambe: 'roulee', couleur: p.couleur, revers: p.couleur2 };
    },
    extras: (ctx, p) => ceinture(ctx, p.couleur2),
  },
  short: {
    plan(pl, p) {
      pl.hanches = p.couleur;
      pl.jambes = { jambe: 'courte', couleur: p.couleur, revers: p.couleur2 };
    },
    extras: (ctx, p) => ceinture(ctx, p.couleur2),
  },
  salopette: {
    plan(pl, p) {
      pl.hanches = p.couleur;
      pl.jambes = { jambe: 'roulee', couleur: p.couleur, revers: tint(p.couleur, 0.9) };
      // le bas du buste (sous la ceinture) en salopette
      pl.torse = [[TORSE[0][0], 0.79, p.couleur], ...pl.torse.map(([a, b, c]) => [Math.max(a, 0.79), b, c]).filter(([a, b]) => b > a + 1e-4)];
    },
    extras(ctx, p) {
      // bavette sur la poitrine, bretelles par-dessus les épaules (croisées dans le dos), boutons de laiton
      panneau(ctx.P.on(B.TORSO, ctx.ids.trim), p.couleur, 0.168, 0.79, 0.98, 1.05, ctx, 0.008);
      const S = ctx.P.on(B.TORSO, ctx.ids.hair);
      for (const sx of [-1, 1]) {
        // du haut de la bavette, par-dessus l'épaule, croisée dans le dos jusqu'à la ceinture (à fleur du buste)
        const pts = [surTorse(0.975, sx * 0.075, 0.01).p, surTorse(1.05, sx * 0.09, 0.012).p];
        pts[1].y += 0.02;
        for (let k = 0; k <= 4; k++) pts.push(surTorse(1.02 - k * 0.055, sx * (0.075 - k * 0.03), 0.012, true).p);
        tube(S, tint(p.couleur, 0.92), pts.map((v) => v.toArray()), pts.map(() => 0.012), ctx, 'open', 8, 5);
        const { p: q, n } = surTorse(0.965, sx * 0.075, 0.013);
        boule(ctx.P.on(B.TORSO, ctx.ids.limb), LAITON, q.toArray(), [0.013, 0.013, 0.007], ctx, vers(n), [10, 3]);
      }
    },
  },
  jupe: {
    plan(pl, p) {
      pl.hanches = p.couleur;
      pl.jambes = { jambe: 'nue', couleur: p.couleur };
      pl.jupe = { y0: 0.8, y1: 0.48, r0: 0.19, r1: 0.25, couleur: p.couleur, zs: 0.9, ourlet: p.couleur2 };
    },
  },
  jupe_longue: {
    plan(pl, p) {
      pl.hanches = p.couleur;
      pl.jambes = { jambe: 'nue', couleur: p.couleur };
      pl.jupe = { y0: 0.8, y1: 0.16, r0: 0.19, r1: 0.3, couleur: p.couleur, zs: 0.94, ourlet: p.couleur2 };
    },
    extras: (ctx, p) => ceinture(ctx, p.couleur2, 0.79),
  },
};

const MONTRE = {
  pantalon: ['#5b7fc4', '#9c6644'], pantalon_roule: ['#e8705f', '#f6ead2'], short: ['#9aa86a', '#9c6644'], salopette: ['#e8705f', '#f6ead2'],
  jupe: ['#c7b2e6', '#f6ead2'], jupe_longue: ['#6aa898', '#f6ead2'],
};
export default Object.keys(BAS).map((cle, i) => fiche(`PNJ-${String(16 + i).padStart(3, '0')}`, `pnj-bas-${cle.replace('_', '-')}`, PIECES.bas[cle].nom,
  pnjFiche(() => ({ tenue: { bas: { cle, couleur: MONTRE[cle][0], couleur2: MONTRE[cle][1], options: {} } } }), `pnj:bas:${cle}`, () => Pnj),
  { variants: VARIANTES, tags: ['tenue', 'bas'] }));
