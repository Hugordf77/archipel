// Corps des PNJ (PNJ-001) : tête (crâne du héros, visage sculpté peint à part : entities/pnj/Pnj.js),
// oreilles, cou, buste, bassin, bras, mains, jambes, jupe éventuelle, barbe ; couleurs selon le plan de la
// tenue (kit.js, planDeBase : le haut, le bas ou la robe les fixent avant). Même ossature et mêmes repères
// que le héros (positions de dessin du gabarit aventurier) ; l'âge et la corpulence viennent ensuite
// (entities/pnj/ossature.js). Les chaussures dessinent les pieds (../chaussures/).
import { craneGeometry, sousVisage, MENTON } from '../../personnage/tete.js';
import { FACE } from '../../../entities/character/face.js';
import { GABARIT } from '../../personnage/gabarit.js';
import { fiche } from '../../kit/fiches.js';
import { G, B, R, HC, F, TORSE, ZT, HANCHES, ZH, seg, bande, tube, boule, anneau, tint } from '../kit.js';
import { pnjFiche } from '../fiche.js';
import { Pnj } from '../../../entities/pnj/Pnj.js';

const OREILLE = GABARIT.FACE.forme?.oreille ?? { r: 0.042, y: -0.035, x: 0.985, z: -0.012, ouvre: 0.3 };
// coupes qui couvrent les oreilles : on ne les dessine pas
const SANS_OREILLES = new Set(['carre', 'longs']);

export function dessinerCorps(ctx) {
  const { P, ids, plan, peau } = ctx;
  // --- tête : crâne (triangles cachés sous le visage retirés), oreilles (identifiant à part) ---
  // triangles du crâne toujours cachés : sous le visage, et sous la calotte des cheveux (toutes les coupes
  // couvrent le crâne au-dessus de 0,4 rad d'élévation, coupes/)
  const cache = (q, a, e) => sousVisage(a, e, FACE) || e > 0.4;
  P.on(B.HEAD, ids.head).add(craneGeometry(seg(ctx, 12, 8), seg(ctx, 8, 5), cache), peau, { p: [0, HC, 0] });
  if (!SANS_OREILLES.has(ctx.g.cheveux.coupe) && !ctx.lod) {
    const E = P.on(B.HEAD, ids.body);
    for (const sx of [-1, 1]) boule(E, ctx.peauChaude, [sx * F.R * F.SX * OREILLE.x, HC + OREILLE.y, OREILLE.z], [OREILLE.r * 0.48, OREILLE.r, OREILLE.r * 0.78], ctx, [0, sx * OREILLE.ouvre, 0], [10, 3]);
  }
  // --- cou ---
  const yM = HC - MENTON;
  if (!ctx.lod) P.on(B.NECK, ids.limb).add(G.lathe([[0.062, 1.02], [0.057, 1.06], [0.05, yM + 0.01], [0.046, yM + 0.05]], 10), peau, { p: [0, 0, -0.012], s: [1, 1, 0.88] });
  else P.on(B.NECK, ids.limb).add(G.lathe([[0.06, 1.02], [0.048, yM + 0.04]], 6), peau, { p: [0, 0, -0.012] });
  // --- buste et bassin ---
  const T = P.on(B.TORSO, ids.body);
  for (const [y0, y1, c] of plan.torse) bande(T, TORSE, y0, y1, c, ZT, ctx);
  if (plan.col && !ctx.lod) anneau(P.on(B.TORSO, ids.trim), plan.col, [0, 1.078, 0.004], 0.062, 0.015, ctx, [Math.PI / 2, 0, 0], [1.1, 0.95, 1]);
  bande(P.on(B.HIPS, ids.body), HANCHES, HANCHES[0][0], HANCHES[HANCHES.length - 1][0], plan.hanches, ZH, ctx);
  // --- jupe (os SKIRT, pivot au bassin) : profil montant de l'ourlet à la taille ---
  if (plan.jupe) {
    const j = plan.jupe;
    const ym = (j.y0 + j.y1) / 2;
    const pts = [[j.r1, j.y1], [j.r1 * 0.96, j.y1 + 0.03], [(j.r0 + j.r1) / 2, ym], [j.r0, j.y0]];
    P.on(B.SKIRT, ids.trim).add(G.lathe(ctx.lod ? [pts[0], pts[3]] : pts, seg(ctx, 14, 7)), j.couleur, { s: [1, 1, j.zs ?? 0.9] });
    if (j.ourlet && !ctx.lod) anneau(P.on(B.SKIRT, ids.body), j.ourlet, [0, j.y1 + 0.012, 0], j.r1 * 0.99, 0.01, ctx, [Math.PI / 2, 0, 0], [1, j.zs ?? 0.9, 1]);
  }
  // --- bras : manche longue, roulée (au coude), courte (moitié haute du bras) ou aucune ---
  const br = plan.bras;
  for (const sx of [-1, 1]) {
    const L = sx < 0;
    const [x, sy0] = R[L ? B.ARM_L : B.ARM_R];
    const ey = R[L ? B.FORE_L : B.FORE_R][1];
    const [hx, hy, hz] = R[L ? B.HAND_L : B.HAND_R];
    const xm = x + sx * 0.004;
    const tissu = br.manche !== 'aucune';
    const idDe = (c) => (c === peau ? ids.limb : ids.body);
    const A = (c) => P.on(L ? B.ARM_L : B.ARM_R, idDe(c));
    const Fo = (c) => P.on(L ? B.FORE_L : B.FORE_R, idDe(c));
    const rH = br.bouffant ? [0.06, 0.07, 0.07] : tissu ? [0.054, 0.06, 0.062] : [0.046, 0.05, 0.052];
    if (br.manche === 'courte') {
      const m = (sy0 + ey) / 2 + 0.02;
      tube(A(peau), peau, [[xm, ey, 0], [xm, m - 0.01, 0]], [0.046, 0.05], ctx);
      tube(A(br.couleur), br.couleur, [[xm, m - 0.02, 0], [xm, (m + sy0) / 2, 0], [xm, sy0, 0]], rH, ctx, 'round');
    } else {
      const c = tissu ? br.couleur : peau;
      tube(A(c), c, [[xm, ey, 0], [xm, (sy0 + ey) / 2, 0], [xm, sy0, 0]], rH, ctx, 'round');
    }
    const longue = br.manche === 'longue';
    const cA = longue ? br.couleur : peau;
    tube(Fo(cA), cA, [[x, ey + 0.012, 0], [(x + hx) / 2, (ey + hy) / 2 + 0.01, 0.002], [hx, hy + 0.03, hz]], longue ? [0.05, 0.047, 0.043] : [0.043, 0.041, 0.037], ctx);
    if (!ctx.lod) {
      if (longue && br.revers) anneau(P.on(L ? B.FORE_L : B.FORE_R, ids.trim), br.revers, [hx, hy + 0.05, hz * 0.6], 0.045, 0.012, ctx);
      if (br.manche === 'roulee') anneau(P.on(L ? B.ARM_L : B.ARM_R, ids.trim), br.revers || tint(br.couleur, 0.92), [xm, ey + 0.012, 0], 0.052, 0.016, ctx);
      if (br.manche === 'courte' && br.revers) anneau(P.on(L ? B.ARM_L : B.ARM_R, ids.trim), br.revers, [xm, (sy0 + ey) / 2 + 0.005, 0], 0.056, 0.01, ctx);
    }
    boule(P.on(L ? B.HAND_L : B.HAND_R, ids.limb), peau, [hx, hy, hz + 0.004], [0.054, 0.06, 0.057], ctx, [0, 0, 0], [10, 4]);
  }
  // --- jambes : longue, roulée (mi-mollet), courte (short) ou nue ; les pieds : chaussures ---
  const jb = plan.jambes;
  for (const sx of [-1, 1]) {
    const L = sx < 0;
    const [x, ty] = R[L ? B.THIGH_L : B.THIGH_R];
    const ky = R[L ? B.SHIN_L : B.SHIN_R][1];
    const ay = R[L ? B.FOOT_L : B.FOOT_R][1] + 0.03;
    const idDe = (c) => (c === peau ? ids.limb : ids.body);
    const Th = (c) => P.on(L ? B.THIGH_L : B.THIGH_R, idDe(c));
    const Sh = (c) => P.on(L ? B.SHIN_L : B.SHIN_R, idDe(c));
    const tissu = jb.jambe !== 'nue';
    if (jb.jambe === 'courte') {
      const m = ty - 0.13;
      tube(Th(jb.couleur), jb.couleur, [[x, ty + 0.03, 0], [x, (ty + m) / 2, 0], [x, m, 0]], [0.08, 0.078, 0.076], ctx);
      tube(Th(peau), peau, [[x, m + 0.02, 0], [x, ky, 0]], [0.064, 0.056], ctx);
      if (jb.revers && !ctx.lod) anneau(P.on(L ? B.THIGH_L : B.THIGH_R, ids.trim), jb.revers, [x, m + 0.005, 0], 0.076, 0.012, ctx);
    } else {
      const c = tissu ? jb.couleur : peau;
      tube(Th(c), c, [[x, ty + 0.03, 0], [x, (ty + ky) / 2, 0], [x, ky, 0]], tissu ? [0.078, 0.072, 0.064] : [0.068, 0.063, 0.056], ctx);
    }
    if (jb.jambe === 'longue') {
      tube(Sh(jb.couleur), jb.couleur, [[x, ky + 0.02, 0], [x, (ky + ay) / 2, 0.004], [x, ay, 0.01]], [0.064, 0.06, 0.057], ctx);
      if (jb.revers && !ctx.lod) anneau(P.on(L ? B.SHIN_L : B.SHIN_R, ids.trim), jb.revers, [x, ay + 0.03, 0.01], 0.06, 0.013, ctx);
    } else if (jb.jambe === 'roulee') {
      const m = (ky + ay) / 2 + 0.02;
      tube(Sh(jb.couleur), jb.couleur, [[x, ky + 0.02, 0], [x, m, 0.004]], [0.064, 0.061], ctx);
      tube(Sh(peau), peau, [[x, m + 0.01, 0.003], [x, ay, 0.01]], [0.052, 0.045], ctx);
      if (!ctx.lod) anneau(P.on(L ? B.SHIN_L : B.SHIN_R, ids.trim), jb.revers || tint(jb.couleur, 0.92), [x, m, 0.004], 0.062, 0.016, ctx);
    } else {
      tube(Sh(peau), peau, [[x, ky + 0.02, 0], [x, (ky + ay) / 2, 0.004], [x, ay, 0.01]], [0.056, 0.051, 0.046], ctx);
    }
  }
}

// Barbe et moustache (os HEAD, identifiant des cheveux) : volumes doux sur le bas du visage
export function dessinerBarbe(ctx) {
  const b = ctx.g.pilosite.barbe;
  if (b === 'aucune') return;
  const H = ctx.P.on(B.HEAD, ctx.ids.hair);
  const c = ctx.cheveux;
  const cs = tint(c, 0.92);
  const z = F.R;
  // au loin : le menton seul
  if (ctx.lod) return boule(H, c, [0, HC - 0.16, z * 0.6], [0.08, 0.06, 0.065], ctx);
  if (b === 'moustache' || b === 'pleine' || b === 'longue') {
    for (const sx of [-1, 1]) boule(H, c, [sx * 0.028, HC - 0.098, z * 0.9], [0.032, 0.013, 0.016], ctx, [0, 0, -sx * 0.3], [10, 3]);
  }
  if (b === 'courte' || b === 'pleine' || b === 'longue') {
    const k = b === 'courte' ? 0.8 : 1;
    boule(H, cs, [0, HC - 0.165, z * 0.6], [0.075 * k, 0.052 * k, 0.06 * k], ctx, [0, 0, 0], [10, 4]);
    for (const sx of [-1, 1]) boule(H, cs, [sx * 0.092, HC - 0.112, z * 0.36], [0.04 * k, 0.07 * k, 0.07 * k], ctx, [0.2, sx * 0.5, 0], [10, 4]);
  }
  if (b === 'longue') tube(H, cs, [[0, HC - 0.18, z * 0.55], [0, HC - 0.26, z * 0.62], [0, HC - 0.32, z * 0.56]], [0.06, 0.045, 0.02], ctx, 'round');
}

export default fiche('PNJ-001', 'pnj-corps-ages', 'Corps et âges', pnjFiche((q) => ({ corpulence: q.corpulence || 'moyenne' }), 'pnj:corps', () => Pnj), {
  variants: [
    { label: 'Adulte', params: { age: 'adulte' } },
    { label: 'Adulte, allégé (au loin)', params: { age: 'adulte', lod: 1 } },
    { label: 'Enfant', params: { age: 'enfant' } },
    { label: 'Adolescent', params: { age: 'ado' } },
    { label: 'Aîné', params: { age: 'aine' } },
    { label: 'Fine', params: { corpulence: 'fine' } },
    { label: 'Ronde', params: { corpulence: 'ronde' } },
    { label: 'Trapue', params: { corpulence: 'trapue' } },
    { label: 'En marche', params: { marche: true } },
  ],
  tags: ['ossature du héros', 'quatre âges'],
});
