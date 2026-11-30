// Chaussures des PNJ (PNJ-026 à PNJ-031) : bottines, sabots, sandales, bottes, espadrilles, souliers à boucle.
// Elles dessinent les pieds (os FOOT) et, pour les tiges, le bas de la jambe (os SHIN) ; mêmes repères que les
// bottes du héros (corps/index.js du personnage : pied rond à 0,068 m, semelle à 0,024 m).
import { fiche } from '../../kit/fiches.js';
import { pnjFiche, VARIANTES } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';
import { PIECES } from '../../../entities/pnj/catalogue.js';
import { G, B, R, LAITON, seg, boule, anneau, tint } from '../kit.js';

// pour chaque pied : dessin(F, S, fx, cz) (F, S : builders du pied et du bas de la jambe ; fx, cz : centre)
function paire(ctx, dessin) {
  for (const sx of [-1, 1]) {
    const L = sx < 0;
    const [fx, , fz] = R[L ? B.FOOT_L : B.FOOT_R];
    dessin(
      (id = ctx.ids.body) => ctx.P.on(L ? B.FOOT_L : B.FOOT_R, id),
      (id = ctx.ids.body) => ctx.P.on(L ? B.SHIN_L : B.SHIN_R, id),
      fx, fz + 0.035,
    );
  }
}
const pied = (b, c, fx, cz, ctx, s = [0.08, 0.058, 0.124]) => boule(b, c, [fx, 0.068, cz], s, ctx, [0, 0, 0], [10, 5]);
const semelle = (b, c, fx, cz, ctx, s = [0.083, 0.025, 0.13]) => boule(b, c, [fx, 0.024, cz], s, ctx, [0, 0, 0], [10, 3]);
// tige tournée sur le bas de la jambe, de 0,04 m à h
const tige = (b, c, fx, h, r, ctx) => b.add(G.lathe([[r * 0.9, 0.04], [r, h * 0.6], [r * 1.06, h]], seg(ctx, 10, 6)), c, { p: [fx, 0, 0.018] });

export const CHAUSSURES = {
  bottines: (ctx, p) => paire(ctx, (F, S, fx, cz) => {
    pied(F(), p.couleur, fx, cz, ctx);
    if (!ctx.lod) semelle(F(ctx.ids.trim), p.couleur2, fx, cz, ctx);
    tige(S(), p.couleur, fx, 0.17, 0.074, ctx);
  }),
  sabots: (ctx, p) => paire(ctx, (F, S, fx, cz) => {
    // sabot de bois : coque haute au bout relevé, bride de couleur
    boule(F(), p.couleur, [fx, 0.06, cz + 0.005], [0.086, 0.062, 0.14], ctx, [0, 0, 0], [10, 6]);
    boule(F(), p.couleur, [fx, 0.07, cz + 0.11], [0.05, 0.04, 0.04], ctx, [-0.5, 0, 0]);
    if (!ctx.lod) anneau(F(ctx.ids.trim), p.couleur2, [fx, 0.1, cz - 0.01], 0.06, 0.01, ctx, [Math.PI / 2 - 0.2, 0, 0], [1, 1.3, 1]);
  }),
  sandales: (ctx, p) => paire(ctx, (F, S, fx, cz) => {
    pied(F(ctx.ids.limb), ctx.peau, fx, cz, ctx, [0.07, 0.045, 0.12]);
    semelle(F(), p.couleur, fx, cz, ctx, [0.064, 0.016, 0.13]);
    if (!ctx.lod) {
      anneau(F(ctx.ids.trim), p.couleur2, [fx, 0.055, cz + 0.03], 0.058, 0.01, ctx, [Math.PI / 2 - 0.5, 0, 0], [1, 1.2, 1]);
    }
  }),
  bottes: (ctx, p) => paire(ctx, (F, S, fx, cz) => {
    pied(F(), p.couleur, fx, cz, ctx);
    if (!ctx.lod) semelle(F(ctx.ids.trim), tint(p.couleur, 0.8), fx, cz, ctx);
    tige(S(), p.couleur, fx, 0.31, 0.083, ctx);
    // revers de la tige, d'une autre teinte
    if (!ctx.lod) S(ctx.ids.trim).add(G.lathe([[0.088, 0.29], [0.092, 0.3], [0.088, 0.315]], 10), p.couleur2, { p: [fx, 0, 0.018] });
  }),
  espadrilles: (ctx, p) => paire(ctx, (F, S, fx, cz) => {
    pied(F(), p.couleur, fx, cz, ctx, [0.075, 0.05, 0.122]);
    if (!ctx.lod) semelle(F(ctx.ids.trim), '#ead6b0', fx, cz, ctx, [0.08, 0.03, 0.128]);
  }),
  souliers: (ctx, p) => paire(ctx, (F, S, fx, cz) => {
    pied(F(), p.couleur, fx, cz, ctx, [0.078, 0.05, 0.126]);
    if (!ctx.lod) semelle(F(ctx.ids.trim), tint(p.couleur, 0.78), fx, cz, ctx);
    if (!ctx.lod) boule(F(ctx.ids.hair), LAITON, [fx, 0.104, cz + 0.045], [0.022, 0.009, 0.016], ctx, [-0.35, 0, 0], [10, 3]);
  }),
};

const MONTRE = {
  bottines: ['#9c6644', '#f6ead2'], sabots: ['#c98f5f', '#e8705f'], sandales: ['#b98a5a', '#e8705f'], bottes: ['#f6d78a', '#f6ead2'],
  espadrilles: ['#5b7fc4', '#ead6b0'], souliers: ['#5b6fa8', '#f6ead2'],
};
export default Object.keys(CHAUSSURES).map((cle, i) => fiche(`PNJ-${String(26 + i).padStart(3, '0')}`, `pnj-chaussures-${cle}`, PIECES.chaussures[cle].nom,
  pnjFiche(() => ({ tenue: { chaussures: { cle, couleur: MONTRE[cle][0], couleur2: MONTRE[cle][1], options: {} } } }), `pnj:chaussures:${cle}`, () => Pnj),
  { variants: VARIANTES, tags: ['tenue', 'chaussures'] }));
