// Couvre-chefs des PNJ (PNJ-032 à PNJ-037) : bob, toque, bonnet (uni ou rayé, à pompon), chapeau de paille
// (fleuri), casquette (trop grande), foulard noué. Sur l'os de la tête, au-dessus de la calotte des cheveux
// (coupes/ : dessus des cheveux ≈ HC + 0,23 m) ; leur bas passe derrière le visage peint.
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { G, B, HC, seg, tube, boule, anneau, tint } from '../kit.js';

const tete = (ctx, id = ctx.ids.body) => ctx.P.on(B.HEAD, id);

export const COUVRE_CHEFS = {
  bob: (ctx, p) => {
    const H = tete(ctx);
    boule(H, p.couleur, [0, HC + 0.1, -0.02], [0.228, 0.15, 0.232], ctx, [0, 0, 0], [12, 6]);
    H.add(G.cyl(0.29, 0.3, 0.02, seg(ctx, 18, 9)), p.couleur, { p: [0, HC + 0.07, -0.02], r: [-0.12, 0, 0] });
    anneau(tete(ctx, ctx.ids.trim), p.couleur2, [0, HC + 0.09, -0.02], 0.226, 0.016, ctx, [Math.PI / 2 - 0.12, 0, 0], [1.06, 1.03, 1]);
  },
  toque: (ctx, p) => {
    tete(ctx).add(G.lathe([[0.2, 0], [0.212, 0.07], [0.238, 0.15], [0.242, 0.2], [0.19, 0.232], [0.001, 0.24]], seg(ctx, 16, 8)), p.couleur, { p: [0, HC + 0.1, -0.02], r: [-0.1, 0, 0], s: [1.06, 1, 1] });
    anneau(tete(ctx, ctx.ids.trim), p.couleur2, [0, HC + 0.11, -0.02], 0.205, 0.02, ctx, [Math.PI / 2 - 0.1, 0, 0], [1.06, 1, 1]);
  },
  bonnet: (ctx, p) => {
    const H = tete(ctx);
    boule(H, p.couleur, [0, HC + 0.07, -0.02], [0.226, 0.2, 0.232], ctx, [-0.1, 0, 0], [12, 6]);
    const T = tete(ctx, ctx.ids.trim);
    anneau(T, p.couleur2, [0, HC + 0.075, -0.02], 0.222, 0.03, ctx, [Math.PI / 2 - 0.1, 0, 0], [1.05, 1.03, 1]);
    if (p.options.motif === 'raye' && !ctx.lod) {
      anneau(T, p.couleur2, [0, HC + 0.16, -0.035], 0.21, 0.014, ctx, [Math.PI / 2 - 0.1, 0, 0], [1.04, 1.03, 1]);
      anneau(T, p.couleur2, [0, HC + 0.225, -0.045], 0.15, 0.014, ctx, [Math.PI / 2 - 0.1, 0, 0], [1.04, 1.03, 1]);
    }
    boule(tete(ctx, ctx.ids.hair), p.couleur2, [0, HC + 0.27, -0.05], [0.05, 0.05, 0.05], ctx);
  },
  chapeau: (ctx, p) => {
    const H = tete(ctx);
    H.add(G.cyl(0.36, 0.37, 0.02, seg(ctx, 20, 10)), p.couleur, { p: [0, HC + 0.11, -0.02], r: [-0.08, 0, 0] });
    H.add(G.lathe([[0.205, 0], [0.208, 0.08], [0.185, 0.12], [0.001, 0.13]], seg(ctx, 16, 8)), p.couleur, { p: [0, HC + 0.11, -0.02], r: [-0.08, 0, 0], s: [1.05, 1, 1] });
    anneau(tete(ctx, ctx.ids.trim), p.couleur2, [0, HC + 0.135, -0.02], 0.21, 0.016, ctx, [Math.PI / 2 - 0.08, 0, 0], [1.05, 1, 1]);
    if (p.options.fleuri && !ctx.lod) {
      const F = tete(ctx, ctx.ids.hair);
      [['#ef9bb5', 0.6], ['#f6d78a', 0.95], ['#fff8ee', 1.3], [p.couleur2, 1.7]].forEach(([c, a]) => {
        boule(F, c, [Math.sin(a) * 0.222, HC + 0.14, -0.02 + Math.cos(a) * 0.22], [0.03, 0.03, 0.03], ctx, [0, 0, 0], [10, 3]);
      });
    }
  },
  casquette: (ctx, p) => {
    const k = p.options.grande ? 1.18 : 1;
    const H = tete(ctx);
    const y = (v) => HC + (v - HC) * k;
    boule(H, p.couleur, [0, y(HC + 0.105), -0.015 * k], [0.216 * k, 0.15 * k, 0.222 * k], ctx, [0, 0, 0], [12, 6]);
    boule(tete(ctx, ctx.ids.trim), p.couleur2, [0, y(HC + 0.095), 0.21 * k], [0.13 * k, 0.014, 0.1 * k], ctx, [-0.12, 0, 0], [12, 4]);
    boule(tete(ctx, ctx.ids.trim), p.couleur2, [0, y(HC + 0.255), -0.015 * k], [0.02, 0.012, 0.02], ctx, [0, 0, 0], [10, 4]);
  },
  foulard: (ctx, p) => {
    boule(tete(ctx), p.couleur, [0, HC + 0.07, -0.035], [0.232, 0.2, 0.236], ctx, [-0.2, 0, 0], [12, 6]);
    // nœud sur la nuque et deux pans
    const T = tete(ctx, ctx.ids.trim);
    boule(T, tint(p.couleur, 0.92), [0, HC - 0.07, -0.205], [0.045, 0.035, 0.035], ctx);
    if (!ctx.lod) for (const sx of [-1, 1]) tube(T, tint(p.couleur, 0.95), [[sx * 0.01, HC - 0.08, -0.21], [sx * 0.05, HC - 0.16, -0.22], [sx * 0.07, HC - 0.22, -0.2]], [0.028, 0.026, 0.012], ctx, 'round');
  },
};

const MONTRE = {
  bob: ['#7cc8b0', '#f6ead2'], toque: ['#fff8ee', '#f6d78a'], bonnet: ['#e8705f', '#f6ead2'], chapeau: ['#f6d78a', '#e8705f'],
  casquette: ['#5b7fc4', '#f6ead2'], foulard: ['#e8705f', '#f6ead2'],
};
const OPTIONS = {
  bonnet: [{ label: 'Rayé', params: { options: { motif: 'raye' } } }],
  chapeau: [{ label: 'Fleuri', params: { options: { fleuri: true } } }],
  casquette: [{ label: 'Trop grande', params: { options: { grande: true } } }],
};
export default Object.keys(COUVRE_CHEFS).map((cle, i) => fiche(`PNJ-${String(32 + i).padStart(3, '0')}`, `pnj-couvre-chef-${cle}`, PIECES.couvreChef[cle].nom,
  pnjFiche((q) => ({ tenue: { couvreChef: { cle, couleur: MONTRE[cle][0], couleur2: MONTRE[cle][1], options: { ...(q.options || {}) } } } }), `pnj:couvre-chef:${cle}`, () => Pnj),
  { variants: [...VARIANTES, ...(OPTIONS[cle] || [])], tags: ['couvre-chef'] }));
