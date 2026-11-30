// Assemblage d'un PNJ : du génome (entities/pnj/genome.js) à une géométrie skinnée sur l'ossature du héros.
// Ordre : plan de la tenue (robe, ou haut puis bas), corps, garnitures des vêtements, chaussures, coupe,
// barbe, couvre-chef, accessoires ; puis Parts.build (personnage/commun.js : un Builder par os et par
// identifiant de contour, poids de peau aux jointures). Les proportions de l'âge viennent après
// (entities/pnj/ossature.js, remapper). Les tables des pièces ne sont lues qu'à l'appel (les dossiers de
// fiches importent Pnj, qui importe ce module).
import { Parts, mixHex } from '../personnage/commun.js';
import { CARNATIONS, CHEVEUX } from '../../entities/pnj/catalogue.js';
import { idsPnj, planDeBase } from './kit.js';
import { dessinerCorps, dessinerBarbe } from './corps/index.js';
import { COUPES } from './coupes/index.js';
import { HAUTS } from './hauts/index.js';
import { BAS } from './bas/index.js';
import { ROBES } from './robes/index.js';
import { CHAUSSURES } from './chaussures/index.js';
import { COUVRE_CHEFS } from './couvre-chefs/index.js';
import { ACCESSOIRES } from './accessoires/index.js';

// tables de dessin par famille de pièces (mêmes clés que entities/pnj/catalogue.js, PIECES)
export function tablesDessin() {
  return { coupe: COUPES, haut: HAUTS, bas: BAS, robe: ROBES, chaussures: CHAUSSURES, couvreChef: COUVRE_CHEFS, accessoire: ACCESSOIRES };
}

export function contexte(g, lod = 0) {
  const peau = CARNATIONS[g.carnation];
  return {
    P: new Parts(), ids: idsPnj(g.graine), lod, g,
    peau, peauChaude: mixHex(peau, '#e07a6a', 0.16),
    cheveux: CHEVEUX[g.cheveux.couleur],
    accent: g.signature.couleur,
    couvreChef: !!g.tenue.couvreChef,
    plan: planDeBase(peau),
  };
}

// triangles déjà posés dans les builders (avant fusion)
function compte(P) {
  let n = 0;
  for (const b of P.by.values()) for (const g of b.parts) n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  return n;
}

// Géométrie du PNJ (positions du héros, attributs du personnage : color, aId, aTint, aSway, skinIndex,
// skinWeight). parCouche : reçoit les triangles de chaque étape (corps, haut, bas, robe, chaussures, coupe,
// barbe, couvreChef, main, visage).
export function construireGeometrie(g, lod = 0, parCouche = null) {
  const ctx = contexte(g, lod);
  const T = g.tenue;
  let n = 0;
  const etape = (nom) => {
    const m = compte(ctx.P);
    if (parCouche) parCouche[nom] = (parCouche[nom] || 0) + m - n;
    n = m;
  };
  if (T.robe) ROBES[T.robe.cle].plan(ctx.plan, T.robe, ctx);
  else {
    HAUTS[T.haut.cle].plan(ctx.plan, T.haut, ctx);
    BAS[T.bas.cle].plan(ctx.plan, T.bas, ctx);
  }
  dessinerCorps(ctx);
  etape('corps');
  if (T.robe) {
    ROBES[T.robe.cle].extras?.(ctx, T.robe);
    etape('robe');
  } else {
    HAUTS[T.haut.cle].extras?.(ctx, T.haut);
    etape('haut');
    BAS[T.bas.cle].extras?.(ctx, T.bas);
    etape('bas');
  }
  CHAUSSURES[T.chaussures.cle](ctx, T.chaussures);
  etape('chaussures');
  COUPES[g.cheveux.coupe](ctx);
  etape('coupe');
  dessinerBarbe(ctx);
  etape('barbe');
  if (T.couvreChef) COUVRE_CHEFS[T.couvreChef.cle](ctx, T.couvreChef);
  etape('couvreChef');
  if (T.main) ACCESSOIRES[T.main.cle].dessin(ctx, T.main);
  etape('main');
  // (au loin, les objets du visage ne se voient plus)
  if (T.visage && !lod) ACCESSOIRES[T.visage.cle].dessin(ctx, T.visage);
  etape('visage');
  return ctx.P.build();
}

// pose du bras droit qui porte l'accessoire en main (accessoires/, pose)
export const poseAccessoire = (g) => (g.tenue.main ? ACCESSOIRES[g.tenue.main.cle]?.pose ?? null : null);
