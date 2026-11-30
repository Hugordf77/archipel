// Salle visitable d'un bâtiment (rez-de-chaussée) : données de physique pures, sans import (le physique.js
// des maisons les lit ; aucun Three ici). La géométrie de la salle vit dans kit/interieur.js.
//
// Une salle est un rectangle du repère du modèle (pied à l'origine, façade vers +Z) :
//   { x0, x1, z0, z1 }   faces intérieures des murs ;
//   y0, y1               plancher et plafond ;
//   ext: { S, N, E, O }  nu extérieur de chaque mur (S : +Z, N : −Z, E : +X, O : −X) ; l'épaisseur du mur
//                        va de la face intérieure à ce nu (embrasures des baies) ;
//   baies: [{ cote, u, w, v0, v1, arc?, porte? }]  ouvertures des murs : côté, milieu le long du mur (x pour
//                        S et N, z pour E et O), largeur, bas et haut de la partie droite, arc : demi-cercle
//                        au-dessus de v1 ; porte : baie de la porte (coupe la plinthe, laisse passer) ;
//   porte: { cote, u, w, gond, plan, angle }  vantail : gond −1 (côté des u petits) ou +1, plan : position
//                        du vantail fermé le long de la normale du mur (son milieu), angle d'ouverture (rad,
//                        vers l'intérieur) ; repris par la physique et par le vantail animé.
//
// Obstacles : cercles [[x, z, r]] le long de l'axe de chaque mur, coupés au droit des portes ; les cercles
// qui ferment la porte et ceux du vantail ouvert sont à part (le jeu les ajoute ou les retire).

const r2 = (v) => Math.round(v * 100) / 100;

// chaîne de cercles de rayon r de (x0, z0) à (x1, z1), espacés de pas au plus
export function chaine(x0, z0, x1, z1, r, pas) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pas));
  return Array.from({ length: n + 1 }, (_, i) => [r2(x0 + ((x1 - x0) * i) / n), r2(z0 + ((z1 - z0) * i) / n), r]);
}

// axe d'un mur : position le long de sa normale (milieu de l'épaisseur, poussé vers le dehors de S.decal
// pour couvrir un soubassement saillant), étendue en u (jusqu'aux axes des murs voisins : les angles sont
// fermés)
export function axeMur(S, cote) {
  const dc = S.decal || 0;
  const zS = (S.z1 + S.ext.S) / 2 + dc;
  const zN = (S.z0 + S.ext.N) / 2 - dc;
  const xE = (S.x1 + S.ext.E) / 2 + dc;
  const xO = (S.x0 + S.ext.O) / 2 - dc;
  if (cote === 'S') return { w: zS, u0: xO, u1: xE };
  if (cote === 'N') return { w: zN, u0: xO, u1: xE };
  if (cote === 'E') return { w: xE, u0: zN, u1: zS };
  return { w: xO, u0: zN, u1: zS };
}
// point (u, w) d'un mur → (x, z)
export const xz = (cote, u, w) => (cote === 'S' || cote === 'N' ? [u, w] : [w, u]);
// normale vers l'intérieur de la salle
export const dedans = (cote) => ({ S: [0, -1], N: [0, 1], E: [-1, 0], O: [1, 0] })[cote];

// murs de la salle : chaînes le long des axes, coupées au droit des portes (le bord du dernier cercle au
// bord de la baie). r : rayon des cercles (≈ demi-épaisseur du mur et un peu plus)
export function obstaclesSalle(S, { r = 0.2, pas = 0.25, cotes = ['S', 'N', 'E', 'O'] } = {}) {
  const out = [];
  for (const cote of cotes) {
    const { w, u0, u1 } = axeMur(S, cote);
    const trous = S.baies.filter((b) => b.porte && b.cote === cote).map((b) => [b.u - b.w / 2 - r, b.u + b.w / 2 + r]).sort((a, b) => a[0] - b[0]);
    let a = u0;
    for (const [t0, t1] of [...trous, [u1, u1]]) {
      if (t0 - a > 0.01) {
        const [xa, za] = xz(cote, a, w);
        const [xb, zb] = xz(cote, t0, w);
        out.push(...chaine(xa, za, xb, zb, r, pas));
      }
      a = Math.max(a, t1);
    }
  }
  return out;
}

// (x, z) tourné de a autour de +Y (convention rotation.y de Three)
export const tourne = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

// gond, direction du vantail fermé (du gond vers le bout libre) et angle signé (autour de +Y) qui l'ouvre
// vers l'intérieur
export function gondPorte(S) {
  const P = S.porte;
  const { cote, u, w, gond, plan } = P;
  const [x, z] = xz(cote, u + (gond * w) / 2, plan);
  const [dx, dz] = xz(cote, -gond, 0);
  const [nx, nz] = dedans(cote);
  const [tx, tz] = tourne(dx, dz, P.angle);
  const sens = tx * nx + tz * nz > 0 ? 1 : -1;
  return { x, z, dx, dz, angle: sens * P.angle };
}

// cercles de la porte fermée (sur l'axe du mur, de jambage à jambage)
export function obstaclesPorteFermee(S, { r = 0.2, pas = 0.25 } = {}) {
  const P = S.porte;
  const { w } = axeMur(S, P.cote);
  const [xa, za] = xz(P.cote, P.u - P.w / 2 + 0.1, w);
  const [xb, zb] = xz(P.cote, P.u + P.w / 2 - 0.1, w);
  return chaine(xa, za, xb, zb, r, pas);
}
// cercles du vantail ouvert de l'angle a (signé, celui de gondPorte) : petits cercles le long du vantail,
// hors de l'épaisseur du mur et des 30 premiers centimètres (là, le vantail est contre le jambage : des
// cercles y rétréciraient le passage)
export function obstaclesBattant(S, a, { r = 0.07, pas = 0.18 } = {}) {
  const G = gondPorte(S);
  const [dx, dz] = tourne(G.dx, G.dz, a);
  const ep = Math.abs(S.ext[S.porte.cote] - S.porte.plan) + Math.abs(S.ext[S.porte.cote] - (S.porte.cote === 'S' ? S.z1 : S.porte.cote === 'N' ? S.z0 : S.porte.cote === 'E' ? S.x1 : S.x0)) + 0.3;
  const out = [];
  for (let s = S.porte.w - 0.06; s > ep; s -= pas) out.push([r2(G.x + dx * s), r2(G.z + dz * s), r]);
  return out;
}

// planchers (format des decks des lieux : segment, largeur, hauteurs aux deux bouts) : la salle, et le
// passage de la porte dans l'épaisseur du mur
// (le plancher de la salle s'arrête à 0,35 m des murs du bout : les cercles des murs tiennent le joueur
// plus loin, et son axe ne frôle pas les plinthes)
export function planchersSalle(S) {
  const zc = (S.z0 + S.z1) / 2;
  const out = [{ x0: S.x0 + 0.35, z0: zc, x1: S.x1 - 0.35, z1: zc, w: S.z1 - S.z0 + 0.1, y0: S.y0, y1: S.y0 }];
  for (const b of S.baies.filter((q) => q.porte)) {
    const [nx, nz] = dedans(b.cote);
    const ext = S.ext[b.cote];
    const [xa, za] = xz(b.cote, b.u, ext);
    const e = Math.abs(ext - (b.cote === 'S' ? S.z1 : b.cote === 'N' ? S.z0 : b.cote === 'E' ? S.x1 : S.x0));
    out.push({ x0: xa - nx * 0.08, z0: za - nz * 0.08, x1: xa + nx * (e + 0.1), z1: za + nz * (e + 0.1), w: b.w + 0.1, y0: S.y0, y1: S.y0 });
  }
  return out;
}

// boîte de la salle pour la caméra (repère du modèle)
export const boiteSalle = (S) => ({ x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1, y0: S.y0, y1: S.y1 });
