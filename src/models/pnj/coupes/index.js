// Coupes des PNJ (PNJ-002 à PNJ-007) : courte en épis, carré, queue de cheval, chignon, boucles, longs
// lâchés. Volumes pleins sur l'os de la tête, sans physique (les mèches en lame du héros restent à lui) :
// une calotte ronde posée un peu haut et en arrière (son devant passe derrière le visage peint : la lisière
// du front se dessine d'elle-même), plus la forme de la coupe. Sous un couvre-chef, ce qui dépasserait
// (épis, chignon haut) se range.
import * as THREE from 'three';
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { B, HC, F, seg, tube, boule, anneau, tint } from '../kit.js';

// calotte : sphère du crâne agrandie, du sommet à theta (rad) ; fente : ouverture devant (rad) ;
// t0 : départ sous le sommet (jupe de cheveux) ; sy : allongement vertical
function calotte(b, c, ctx, { r = 0.205, dy = 0.03, dz = -0.025, theta = 1.85, fente = 0, t0 = 0, sy = 1, ws = [12, 8], hs = [6, 4] } = {}) {
  const g = new THREE.SphereGeometry(r, seg(ctx, ...ws), seg(ctx, ...hs), Math.PI / 2 + fente / 2, Math.PI * 2 - fente, t0, theta - t0);
  b.add(g, c, { p: [0, HC + dy, dz], s: [F.SX, F.SY * sy, 1] });
}
// point de la calotte (dy 0,03, dz −0,025) à l'azimut a (0 devant, + vers +x) et à l'élévation e
function surCalotte(a, e, r = 0.205, plus = 0) {
  const k = r + plus;
  return [Math.sin(a) * Math.cos(e) * k * F.SX, HC + 0.03 + Math.sin(e) * k * F.SY, -0.025 + Math.cos(a) * Math.cos(e) * k];
}
// nuque : coque arrière qui descend jusqu'au cou (la calotte ne couvre que le dessus ; sans elle, l'arrière
// du crâne paraît nu)
const nuque = (b, c, ctx, r = 0.205) => calotte(b, c, ctx, { r, t0: 1.2, theta: 2.45, fente: Math.PI + 0.7, ws: [7, 4], hs: [3, 2] });
// frange : mèche ronde couchée sur le front
const frange = (b, c, ctx, larg = 0.15, y = 0.1) => boule(b, c, [0, HC + y, 0.155], [larg, 0.04, 0.05], ctx, [0.35, 0, 0]);

export const COUPES = {
  court: (ctx) => {
    const H = ctx.P.on(B.HEAD, ctx.ids.hair);
    calotte(H, ctx.cheveux, ctx, { r: 0.198, dz: -0.03, theta: 1.75 });
    nuque(H, ctx.cheveux, ctx, 0.2);
    if (ctx.couvreChef) return;
    // épis : ellipsoïdes allongés qui sortent du dessus et de l'avant, penchés vers l'arrière
    const epis = ctx.lod ? [[0, 1.2]] : [[0, 1.25], [-0.55, 0.95], [0.55, 0.95], [0.05, 0.72], [3.1, 0.9]];
    for (const [a, e] of epis) {
      const p = surCalotte(a, e, 0.198, -0.01);
      boule(H, tint(ctx.cheveux, 0.95), p, [0.035, 0.075, 0.035], ctx, [-(Math.PI / 2 - e) * Math.cos(a) - 0.3, 0, (Math.PI / 2 - e) * Math.sin(a)], [10, 3]);
    }
  },
  carre: (ctx) => {
    const H = ctx.P.on(B.HEAD, ctx.ids.hair);
    calotte(H, ctx.cheveux, ctx, { theta: 1.4 });
    // jupe de cheveux au carré, ouverte devant, jusqu'au bas des joues
    calotte(H, ctx.cheveux, ctx, { r: 0.222, t0: 1.0, theta: 2.2, fente: 1.45, dz: -0.02 });
    if (!ctx.lod) frange(H, tint(ctx.cheveux, 0.96), ctx);
  },
  queue: (ctx) => {
    const H = ctx.P.on(B.HEAD, ctx.ids.hair);
    calotte(H, ctx.cheveux, ctx);
    nuque(H, ctx.cheveux, ctx);
    tube(H, ctx.cheveux, [[0, HC + 0.08, -0.2], [0, HC - 0.06, -0.27], [0, HC - 0.24, -0.25]], [0.055, 0.05, 0.02], ctx, 'round');
    anneau(ctx.P.on(B.HEAD, ctx.ids.trim), ctx.accent, [0, HC + 0.075, -0.21], 0.05, 0.014, ctx, [0.5, 0, 0]);
  },
  chignon: (ctx) => {
    const H = ctx.P.on(B.HEAD, ctx.ids.hair);
    calotte(H, ctx.cheveux, ctx);
    nuque(H, ctx.cheveux, ctx);
    const p = ctx.couvreChef ? [0, HC - 0.02, -0.215] : [0, HC + 0.15, -0.14];
    boule(H, tint(ctx.cheveux, 0.95), p, [0.075, 0.07, 0.075], ctx);
    if (!ctx.lod) anneau(ctx.P.on(B.HEAD, ctx.ids.trim), ctx.accent, [p[0], p[1] - 0.04, p[2] + 0.03], 0.05, 0.012, ctx, [ctx.couvreChef ? 1.2 : 0.7, 0, 0]);
  },
  boucles: (ctx) => {
    const H = ctx.P.on(B.HEAD, ctx.ids.hair);
    calotte(H, ctx.cheveux, ctx, { r: 0.207 });
    nuque(H, ctx.cheveux, ctx, 0.207);
    const pts = ctx.lod ? [[0, 1.2], [3.1, 0.3]] : [[0, 1.1], [-1.2, 0.55], [1.2, 0.55], [2.4, 0.3], [-2.4, 0.3]];
    for (const [a, e] of pts) {
      if (ctx.couvreChef && e > 0.7) continue;
      boule(H, tint(ctx.cheveux, 0.93 + 0.04 * Math.cos(a * 3)), surCalotte(a, e, 0.207, 0.012), [0.062, 0.062, 0.062], ctx, [0, 0, 0], [10, 3]);
    }
  },
  longs: (ctx) => {
    const H = ctx.P.on(B.HEAD, ctx.ids.hair);
    calotte(H, ctx.cheveux, ctx, { theta: 1.45 });
    // rideau jusqu'aux épaules, ouvert devant, plus long que la tête (sy)
    calotte(H, tint(ctx.cheveux, 0.97), ctx, { r: 0.228, t0: 0.9, theta: 2.5, fente: 1.6, dz: -0.035, sy: 1.25 });
    if (!ctx.lod) for (const sx of [-1, 1]) tube(H, ctx.cheveux, [[sx * 0.17, HC + 0.03, 0.06], [sx * 0.19, HC - 0.12, 0.07], [sx * 0.17, HC - 0.3, 0.06]], [0.04, 0.04, 0.025], ctx);
  },
};

const MONTRE = { court: 'châtain', carre: 'brun nuit', queue: 'roux', chignon: 'gris', boucles: 'blond miel', longs: 'cuivre' };
export default Object.keys(COUPES).map((cle, i) => fiche(`PNJ-${String(2 + i).padStart(3, '0')}`, `pnj-coupe-${cle}`, PIECES.coupe[cle].nom,
  pnjFiche(() => ({ cheveux: { coupe: cle, couleur: MONTRE[cle] } }), `pnj:coupe:${cle}`, () => Pnj),
  { variants: VARIANTES, tags: ['coupe'] }));
