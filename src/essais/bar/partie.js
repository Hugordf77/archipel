// Une vraie partie d'échecs, coup par coup (module pur, testé) : Morphy contre deux consultants, Opéra de Paris, 1858.
// Case : colonne 0 à 7 (a à h) et rangée 0 à 7 ; les Blancs commencent en rangées 0 et 1.
export const COUPS = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ');
const RANG = 'TCFDRFCT'; // tour, cavalier, fou, dame, roi

export function debut() {
  const pieces = [];
  for (const camp of [0, 1]) for (let c = 0; c < 8; c++) {
    pieces.push({ camp, type: RANG[c], c, r: camp ? 7 : 0, prise: null });
    pieces.push({ camp, type: 'P', c, r: camp ? 6 : 1, prise: null });
  }
  return pieces;
}
export const en = (pieces, c, r) => pieces.find((p) => p.prise === null && p.c === c && p.r === r);

// Gestes d'un coup, dans l'ordre où la main les fait : [{ piece, c, r }] ou [{ piece, prise }] (rang parmi les pièces prises)
export function gestes(pieces, coup) {
  const [c0, r0, c1, r1] = [coup.charCodeAt(0) - 97, coup[1] - 1, coup.charCodeAt(2) - 97, coup[3] - 1];
  const piece = en(pieces, c0, r0);
  if (!piece) throw new Error(`coup ${coup} : aucune pièce en ${coup.slice(0, 2)}`);
  const l = [];
  const prise = en(pieces, c1, r1);
  if (prise) {
    if (prise.camp === piece.camp) throw new Error(`coup ${coup} : prend sa propre pièce`);
    l.push({ piece: prise, prise: pieces.filter((p) => p.prise !== null && p.camp === prise.camp).length });
  }
  l.push({ piece, c: c1, r: r1 });
  if (piece.type === 'R' && Math.abs(c1 - c0) === 2) l.push({ piece: en(pieces, c1 > c0 ? 7 : 0, r0), c: (c0 + c1) / 2, r: r0 }); // roque
  return l;
}
export function poser(geste) {
  if (geste.prise !== undefined) geste.piece.prise = geste.prise;
  else {
    geste.piece.c = geste.c;
    geste.piece.r = geste.r;
  }
}
