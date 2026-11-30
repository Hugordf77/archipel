// Accessoires des PNJ (PNJ-038 à PNJ-045). En main droite (os HAND_R, main au repos en [0,165 ; 0,6 ; 0]) :
// cerf-volant, seau, panier (fleurs, coquillages, pains), bâton (de berger, canne), lanterne, arrosoir, objet
// porté (marteau de bois, balance, lunette, sac de farine sur l'épaule). Au visage (os HEAD) : lunettes
// rondes, lunettes d'aviateur relevées sur le front, pipe. pose : réglage du bras droit qui porte l'objet
// (entities/pnj/Pnj.js : balancement réduit, coude plié).
import * as THREE from 'three';
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { G, B, HC, F, LAITON, CREME, seg, tube, boule, anneau, tore, tint } from '../kit.js';

const main = (ctx, id = ctx.ids.trim) => ctx.P.on(B.HAND_R, id);
// anse en demi-anneau (seau, panier, arrosoir) : centre, rayon, dans le plan x-y tourné de ry
const anse = (b, c, p, r, ctx, ry = 0) => b.add(new THREE.TorusGeometry(r, 0.006, seg(ctx, 4, 3), seg(ctx, 8, 5), Math.PI), c, { p, r: [0, ry, 0] });

export const ACCESSOIRES = {
  cerf_volant: {
    pose: { swing: 0.25, foreR: -0.35 },
    dessin(ctx, p) {
      // cerf-volant tenu par sa croix, à côté du corps : voile bombée, croisillons, queue à nœuds
      boule(main(ctx, ctx.ids.body), p.couleur, [0.27, 0.82, 0.1], [0.15, 0.21, 0.016], ctx, [0, 0.3, 0.25], [10, 4]);
      const X = main(ctx);
      tube(X, CREME, [[0.21, 0.62, 0.07], [0.27, 0.82, 0.12], [0.33, 1.02, 0.15]], [0.006, 0.006, 0.006], ctx);
      tube(X, CREME, [[0.14, 0.86, 0.06], [0.27, 0.82, 0.12], [0.4, 0.78, 0.17]], [0.006, 0.006, 0.006], ctx);
      tube(X, p.couleur2, [[0.21, 0.62, 0.07], [0.2, 0.48, 0.08], [0.24, 0.34, 0.06]], [0.005, 0.005, 0.005], ctx);
      if (!ctx.lod) for (const y of [0.55, 0.45, 0.37]) boule(X, p.couleur2, [0.205 + (0.55 - y) * 0.2, y, 0.075], [0.022, 0.012, 0.01], ctx, [0, 0, 0.4], [10, 3]);
    },
  },
  seau: {
    pose: { swing: 0.35 },
    dessin(ctx, p) {
      main(ctx, ctx.ids.body).add(G.lathe([[0.001, 0], [0.055, 0], [0.07, 0.12], [0.074, 0.13]], seg(ctx, 14, 7)), p.couleur, { p: [0.175, 0.4, 0.02] });
      anneau(main(ctx), p.couleur2, [0.175, 0.528, 0.02], 0.073, 0.008, ctx);
      anse(main(ctx), '#b8b0b4', [0.175, 0.53, 0.02], 0.07, ctx, Math.PI / 2);
    },
  },
  panier: {
    pose: { swing: 0.3 },
    dessin(ctx, p) {
      main(ctx, ctx.ids.body).add(G.lathe([[0.001, 0], [0.075, 0.004], [0.095, 0.05], [0.105, 0.1]], seg(ctx, 12, 7)), p.couleur, { p: [0.185, 0.4, 0.04], s: [1, 1, 0.8] });
      anse(main(ctx), tint(p.couleur, 0.85), [0.185, 0.5, 0.04], 0.1, ctx, Math.PI / 2);
      const C = main(ctx, ctx.ids.hair);
      const contenu = p.options.contenu;
      const pts = ctx.lod ? [[0, 0]] : [[-0.04, 0.01], [0.03, -0.02], [0.01, 0.035]];
      pts.forEach(([dx, dz], i) => {
        if (contenu === 'pains') boule(C, '#e0b07e', [0.185 + dx, 0.505, 0.04 + dz], [0.05, 0.026, 0.026], ctx, [0, i * 0.8, 0], [10, 3]);
        else if (contenu === 'coquillages') boule(C, ['#fbf0dc', '#f6b9c8', '#efe6dc', '#f4a28c'][i], [0.185 + dx, 0.505, 0.04 + dz], [0.026, 0.014, 0.022], ctx, [0.3, i, 0], [10, 3]);
        else boule(C, ['#ef9bb5', '#f6d78a', '#c7b2e6', '#fff8ee'][i], [0.185 + dx, 0.51, 0.04 + dz], [0.026, 0.022, 0.026], ctx, [0, 0, 0], [10, 3]);
      });
      if (contenu === 'fleurs' && !ctx.lod) tube(C, '#8fd08a', [[0.16, 0.45, 0.03], [0.17, 0.5, 0.04], [0.15, 0.54, 0.05]], [0.005, 0.005, 0.005], ctx);
    },
  },
  baton: {
    pose: { swing: 0.2 },
    dessin(ctx, p) {
      const M = main(ctx, ctx.ids.body);
      if (p.options.forme === 'canne') {
        tube(M, p.couleur, [[0.19, 0.0, 0.1], [0.18, 0.35, 0.05], [0.172, 0.62, 0.01]], [0.016, 0.016, 0.016], ctx);
        tube(M, p.couleur, [[0.172, 0.6, 0.0], [0.172, 0.67, 0.02], [0.172, 0.67, 0.08], [0.172, 0.63, 0.1]], [0.017, 0.017, 0.017, 0.015], ctx, 'round', 5);
      } else {
        tube(M, p.couleur, [[0.18, 0.0, 0.06], [0.175, 0.7, 0.03], [0.175, 1.25, 0.03]], [0.018, 0.017, 0.016], ctx);
        tube(M, p.couleur, [[0.175, 1.24, 0.03], [0.18, 1.32, 0.04], [0.23, 1.35, 0.05], [0.27, 1.29, 0.05]], [0.016, 0.016, 0.016, 0.014], ctx, 'round', 5);
      }
    },
  },
  lanterne: {
    pose: { swing: 0.15 },
    dessin(ctx, p) {
      // anneau dans la main, chapeau conique, cage à quatre montants, verre allumé, socle
      const M = main(ctx, ctx.ids.body);
      tore(main(ctx), p.couleur2, [0.172, 0.56, 0.0], 0.02, 0.005, ctx, [0, Math.PI / 2, 0]);
      M.add(G.lathe([[0.045, 0.0], [0.05, 0.012], [0.042, 0.03], [0.001, 0.07]], seg(ctx, 8, 6)), p.couleur, { p: [0.172, 0.465, 0.0] });
      M.add(G.lathe([[0.001, 0.0], [0.05, 0.002], [0.052, 0.016], [0.044, 0.02]], seg(ctx, 8, 6)), p.couleur, { p: [0.172, 0.36, 0.0] });
      boule(main(ctx, ctx.ids.hair), '#f6d78a', [0.172, 0.418, 0.0], [0.036, 0.048, 0.036], ctx, [0, 0, 0], [10, 4]);
      if (!ctx.lod) for (const a of [0.8, 2.4, 3.9, 5.5]) tube(M, p.couleur, [[0.172 + Math.cos(a) * 0.04, 0.38, Math.sin(a) * 0.04], [0.172 + Math.cos(a) * 0.04, 0.47, Math.sin(a) * 0.04]], [0.005, 0.005], ctx);
    },
  },
  arrosoir: {
    pose: { swing: 0.3 },
    dessin(ctx, p) {
      const M = main(ctx, ctx.ids.body);
      M.add(G.lathe([[0.001, 0], [0.075, 0], [0.08, 0.13], [0.06, 0.15], [0.001, 0.152]], seg(ctx, 14, 7)), p.couleur, { p: [0.19, 0.36, 0.04] });
      tube(M, p.couleur, [[0.19, 0.4, 0.1], [0.19, 0.46, 0.18], [0.19, 0.52, 0.23]], [0.016, 0.013, 0.012], ctx);
      boule(main(ctx), p.couleur2, [0.19, 0.525, 0.24], [0.026, 0.026, 0.014], ctx, [-0.8, 0, 0]);
      anse(main(ctx), tint(p.couleur, 0.85), [0.19, 0.51, 0.02], 0.06, ctx, Math.PI / 2);
    },
  },
  outil: {
    pose: { swing: 0.3, foreR: -0.25 },
    dessin(ctx, p) {
      const M = main(ctx, ctx.ids.body);
      const f = p.options.forme;
      if (f === 'marteau') {
        tube(M, '#c98f5f', [[0.172, 0.62, 0.0], [0.172, 0.5, 0.06], [0.172, 0.42, 0.11]], [0.012, 0.012, 0.012], ctx);
        M.add(G.cyl(0.04, 0.04, 0.12, seg(ctx, 12, 6)), p.couleur, { p: [0.172, 0.41, 0.12], r: [0, 0, Math.PI / 2] });
      } else if (f === 'balance') {
        tore(main(ctx), LAITON, [0.172, 0.57, 0.0], 0.02, 0.005, ctx, [0, Math.PI / 2, 0]);
        tube(M, LAITON, [[0.172, 0.52, -0.15], [0.172, 0.525, 0], [0.172, 0.52, 0.15]], [0.007, 0.007, 0.007], ctx);
        for (const dz of [-0.13, 0.13]) {
          tube(main(ctx), LAITON, [[0.172, 0.52, dz], [0.172, 0.45, dz], [0.172, 0.4, dz]], [0.003, 0.003, 0.003], ctx);
          M.add(G.lathe([[0.001, 0], [0.05, 0.01], [0.055, 0.02]], seg(ctx, 12, 6)), p.couleur, { p: [0.172, 0.39, dz] });
        }
      } else if (f === 'lunette') {
        tube(M, p.couleur, [[0.172, 0.58, -0.06], [0.172, 0.68, 0.12], [0.172, 0.76, 0.28]], [0.03, 0.026, 0.022], ctx, 'round');
        if (!ctx.lod) for (const t of [0.3, 0.75]) anneau(main(ctx), LAITON, [0.172, 0.6 + t * 0.15, -0.03 + t * 0.3], 0.03 - t * 0.006, 0.006, ctx, [Math.PI / 2 - 1.08, 0, 0]);
      } else {
        // sac de farine sur l'épaule droite (os du buste)
        const S = ctx.P.on(B.TORSO, ctx.ids.trim);
        boule(S, p.couleur, [0.13, 1.1, -0.07], [0.14, 0.11, 0.12], ctx, [0, 0, -0.3], [12, 7]);
        boule(S, tint(p.couleur, 0.9), [0.03, 1.17, -0.1], [0.04, 0.03, 0.035], ctx);
      }
    },
  },
  visage: {
    dessin(ctx, p) {
      const H = ctx.P.on(B.HEAD, ctx.ids.trim);
      const f = p.options.forme;
      const c = p.couleur2;
      if (f === 'lunettes') {
        const Rv = F.R + 0.02;
        for (const sx of [-1, 1]) {
          const phi = (sx * 0.075) / (F.R * F.SX);
          tore(H, c, [Math.sin(phi) * Rv * F.SX, HC - 0.027, Math.cos(phi) * Rv - 0.005], 0.034, 0.005, ctx, [0, phi, 0]);
          tube(H, c, [[sx * 0.11, HC - 0.02, 0.15], [sx * 0.19, HC - 0.01, 0.06], [sx * 0.205, HC - 0.02, -0.02]], [0.004, 0.004, 0.004], ctx);
        }
        tube(H, c, [[-0.04, HC - 0.02, 0.2], [0, HC - 0.012, 0.207], [0.04, HC - 0.02, 0.2]], [0.004, 0.004, 0.004], ctx);
      } else if (f === 'aviateur') {
        // relevées sur le front, sangle autour de la tête
        for (const sx of [-1, 1]) {
          H.add(G.cyl(0.036, 0.04, 0.03, seg(ctx, 12, 6)), p.couleur, { p: [sx * 0.065, HC + 0.12, 0.165], r: [Math.PI / 2 - 0.55, sx * 0.3, 0] });
          boule(ctx.P.on(B.HEAD, ctx.ids.hair), '#9cc8ec', [sx * 0.065, HC + 0.128, 0.18], [0.03, 0.03, 0.01], ctx, [-0.55, sx * 0.3, 0], [10, 4]);
        }
        anneau(H, tint(p.couleur, 0.85), [0, HC + 0.1, -0.01], 0.218, 0.012, ctx, [Math.PI / 2 + 0.25, 0, 0], [1.05, 1, 1]);
      } else {
        // pipe éteinte au coin de la bouche
        tube(H, '#9c6644', [[0.03, HC - 0.12, 0.17], [0.06, HC - 0.14, 0.22], [0.08, HC - 0.15, 0.25]], [0.006, 0.006, 0.006], ctx);
        H.add(G.lathe([[0.001, 0], [0.022, 0.004], [0.025, 0.04]], seg(ctx, 10, 6)), '#b98a5a', { p: [0.085, HC - 0.17, 0.255] });
      }
    },
  },
};

const MONTRE = {
  cerf_volant: ['#f6d78a', '#e8705f', {}], seau: ['#9cc8ec', '#f6ead2', {}], panier: ['#c98f5f', '#f6ead2', { contenu: 'fleurs' }],
  baton: ['#b98a5a', '#9c6644', { forme: 'berger' }], lanterne: ['#5b6fa8', '#f2c14e', {}], arrosoir: ['#7cc8b0', '#f2c14e', {}],
  outil: ['#c98f5f', '#f2c14e', { forme: 'marteau' }], visage: ['#9c6644', '#f2c14e', { forme: 'lunettes' }],
};
const OPTIONS = {
  panier: [{ label: 'Coquillages', params: { options: { contenu: 'coquillages' } } }, { label: 'Pains', params: { options: { contenu: 'pains' } } }],
  baton: [{ label: 'Canne', params: { options: { forme: 'canne' } } }],
  outil: [{ label: 'Balance', params: { options: { forme: 'balance' } } }, { label: 'Lunette', params: { options: { forme: 'lunette' } } }, { label: 'Sac de farine', params: { options: { forme: 'sac' }, couleur: '#e6d4bd' } }],
  visage: [{ label: 'Aviateur', params: { options: { forme: 'aviateur' } } }, { label: 'Pipe', params: { options: { forme: 'pipe' } } }],
};
export default Object.keys(ACCESSOIRES).map((cle, i) => {
  const em = PIECES.accessoire[cle].emplacement;
  return fiche(`PNJ-${String(38 + i).padStart(3, '0')}`, `pnj-accessoire-${cle.replace('_', '-')}`, PIECES.accessoire[cle].nom,
    pnjFiche((q) => ({ tenue: { [em]: { cle, couleur: q.couleur || MONTRE[cle][0], couleur2: MONTRE[cle][1], options: { ...MONTRE[cle][2], ...(q.options || {}) } } } }), `pnj:accessoire:${cle}`, () => Pnj),
    { variants: [...VARIANTES, ...(OPTIONS[cle] || [])], tags: ['accessoire', em] });
});
