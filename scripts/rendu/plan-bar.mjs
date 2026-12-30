// Plan coté, vu de dessus, de la structure d'essai du bar : tout est lu dans src/essais/bar/plan.js.
//   node scripts/rendu/plan-bar.mjs     → docs/bar/plan.svg
import fs from 'node:fs';
import { COTES as C, SOL, MEZZ, COIN, ESCALIER as Q, DEHORS as D, PIECES as P, PLACES, ECHECS, volumes } from '../../src/essais/bar/plan.js';
import { BUFFET, chaise, CIBLE, DANSE, GUITARE, LANCER, TABLE, TABLES, TABOURETS } from '../../src/essais/bar/mobilier.js';

const E = 62; // px par mètre
const L = 1700;
const H = 1290;
const X = (x) => 130 + (x - D.x0) * E;
const Z = (z) => 250 + (z - D.z0) * E;
const m = (v) => `${v.toFixed(2).replace(/0$/, '').replace(/\.0$/, '').replace('.', ',')} m`;
const S = C.salle;
const l = [];
const rect = (b, c, dx = 0, dz = 0) => l.push(`<rect class="${c}" x="${(X(b.x0) + dx).toFixed(1)}" y="${(Z(b.z0) + dz).toFixed(1)}" width="${((b.x1 - b.x0) * E).toFixed(1)}" height="${((b.z1 - b.z0) * E).toFixed(1)}"/>`);
const texte = (x, y, t, c = '', plus = '') => l.push(`<text class="${c}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${plus}>${t}</text>`);
// cote : trait entre deux repères, valeur au milieu
function coteH(x0, x1, y, t = m(x1 - x0), f = X) {
  const [a, b] = [f(x0), f(x1)];
  l.push(`<path class="cote" d="M${a} ${y}H${b}M${a} ${y - 6}v12M${b} ${y - 6}v12"/>`);
  texte((a + b) / 2, y - 8, t, 'c');
}
function coteV(z0, z1, x, t = m(z1 - z0), f = Z) {
  const [a, b] = [f(z0), f(z1)];
  l.push(`<path class="cote" d="M${x} ${a}V${b}M${x - 6} ${a}h12M${x - 6} ${b}h12"/>`);
  texte(x - 8, (a + b) / 2, t, 'c', `transform="rotate(-90 ${x - 8} ${(a + b) / 2})"`);
}
const nom = (p, x, z, lignes, dx = 0, dz = 0) => {
  texte(X(x) + dx, Z(z) + dz, p, 'nom');
  lignes.forEach((t, i) => texte(X(x) + dx, Z(z) + dz + 21 * (i + 1), t, 'c'));
};

const V = volumes();
const coupe = (y) => V.filter((b) => b.y0 < y && b.y1 > y && !b.decor && !b.invisible && !['sol', 'coin', 'mezzanine', 'perron', 'escalier', 'garde-corps', 'charpente'].includes(b.piece));

texte(130, 62, 'Structure d’essai du bar : plan vu de dessus', 'titre', 'text-anchor="start"');
texte(130, 94, 'Structure cotée, avec un mobilier et des personnages d’essai. La rue est en bas. Le personnage mesure 1,53 m.', 'sous', 'text-anchor="start"');

// ---- rez-de-chaussée
texte(X(D.x0), 150, 'Rez-de-chaussée', 'partie', 'text-anchor="start"');
rect(D, 'sol');
for (const b of V.filter((q) => q.piece === 'perron')) rect(b, 'marche');
rect(P.coin, 'coin');
for (let i = 1; i <= Q.n; i++) rect({ x0: Q.x0, x1: Q.x1, z0: Q.pied - i * C.marche.giron, z1: Q.pied - (i - 1) * C.marche.giron }, 'marche');
const xe = (X(Q.x0) + X(Q.x1)) / 2;
l.push(`<path class="fleche" d="M${xe} ${Z(Q.pied) - 6}V${Z(Q.tete) + 14}m-7 12l7 -12l7 12"/>`);
rect({ x0: C.comptoir.x0, x1: C.comptoir.x1, z0: C.comptoir.z0, z1: C.comptoir.z1 }, 'reserve');
for (const b of coupe(SOL + 1.2)) rect(b, b.piece === 'poteau' ? 'poteau' : 'mur');
// fenêtres : trait double dans le mur
const facade = { sud: [S.z1, D.z1], nord: [D.z0, S.z0], ouest: [D.x0, S.x0], est: [S.x1, D.x1] };
for (const f of Object.values(C.fenetres)) {
  if (f.allege > 2.5) continue;
  const [c0, c1] = facade[f.mur];
  const [a0, a1] = [f.a - f.l / 2, f.a + f.l / 2];
  rect(f.mur === 'sud' || f.mur === 'nord' ? { x0: a0, x1: a1, z0: c0, z1: c1 } : { x0: c0, x1: c1, z0: a0, z1: a1 }, 'fenetre');
}
for (const g of PLACES) l.push(`<circle class="pnj" cx="${X(g.x)}" cy="${Z(g.z)}" r="${g.r * E * 0.7}"/>`);
texte(X((PLACES[0].x + PLACES[1].x) / 2), Z(PLACES[0].z) + 46, 'Guilhem et Barnabé', 'c');

rect({ x0: ECHECS.x - ECHECS.table, x1: ECHECS.x + ECHECS.table, z0: ECHECS.z - ECHECS.table, z1: ECHECS.z + ECHECS.table }, 'pnj');
for (const s of [-1, 1]) l.push(`<circle class="pnj" cx="${X(ECHECS.x)}" cy="${Z(ECHECS.z + s * ECHECS.recul)}" r="${0.24 * E}"/>`);
texte(X(ECHECS.x), Z(ECHECS.z) + 5, 'échecs', 'petit');
// mobilier d'essai et gens (mobilier.js)
const rond = (x, z, r) => l.push(`<circle class="pnj" cx="${X(x)}" cy="${Z(z)}" r="${r * E}"/>`);
rect(BUFFET, 'pnj');
for (const t of TABOURETS) rond(t.x, t.z, 0.18);
for (const t of TABLES) {
  rond(t.x, t.z, t.r ?? TABLE.r);
  for (const c of t.chaises) rond(chaise(t, c).x, chaise(t, c).z, 0.2);
}
rond(DANSE.x, DANSE.z, DANSE.r);
texte(X(DANSE.x), Z(DANSE.z) + 5, 'danse', 'petit');
rond(GUITARE.x, GUITARE.z, 0.24);
texte(X(GUITARE.x) - 0.6 * E, Z(GUITARE.z) + 5, 'guitare', 'petit');
rond(LANCER.x, LANCER.z, 0.2);
l.push(`<line class="pnj" x1="${X(LANCER.x)}" y1="${Z(LANCER.z)}" x2="${X(CIBLE.x)}" y2="${Z(CIBLE.z)}" stroke-dasharray="4 4"/>`);
texte(X(LANCER.x) + 0.62 * E, Z(-4.2), 'fléchettes', 'petit');
const h = (p) => `hauteur ${m(p.plafond)}`;
nom('Grande salle', -0.2, -1.9, [`sous le faîtage : ${m(C.faitage)}`, `haut des murs : ${m(C.egout)}`]);
nom('Coin bas', -5.05, -1.55, [`1 marche plus haut`, h(P.coin)]);
nom('Arrière-salle', 5.5, -3.2, [h(P.arriere)]);
nom('Entrée', P.entree.x0 + 1.6, 4.2, [h(P.entree)]);
nom('Comptoir', 4.3, 0.45, []);
texte(X(4.95), Z(2.9), `comptoir ${m(C.comptoir.z1 - C.comptoir.z0)} × ${m(C.comptoir.x1 - C.comptoir.x0)}`, 'c', `transform="rotate(-90 ${X(4.95)} ${Z(2.9)}) translate(0 5)"`);
texte(X(-4.35), Z(3.75), 'Escalier', 'nom');
texte(X(-4.35), Z(3.75) + 21, `${C.mezzanine.marches} marches de ${m(C.marche.h)}`, 'c');
texte(X(-4.35), Z(3.75) + 42, `largeur ${m(C.escalier.l)}`, 'c');
const po = C.portes;
texte(X(po.entree.a), Z(D.z1) + 128, `porte ${m(po.entree.l)} × ${m(po.entree.h)}`, 'c');
texte(X(po.cour.a), Z(D.z0) - 112, `vers la cour : ${m(po.cour.l)} × ${m(po.cour.h)}`, 'c');
texte(X(P.arriere.x0) - 26, Z(po.salle.a), m(po.salle.l), 'c', 'text-anchor="end"');
texte(X(po.service.a), Z(P.arriere.z1 + C.cloison) + 22, m(po.service.l), 'c');
coteH(S.x0, S.x1, Z(D.z0) - 26);
coteV(S.z0, S.z1, X(D.x0) - 30);
const bas = Z(S.z1) - 16;
coteH(P.entree.x0, P.entree.x1, bas);
coteV(P.entree.z0, P.entree.z1, X(P.entree.x1) - 8);
coteH(S.x0, C.mezzanine.x1, Z(S.z0) + 26);
coteV(S.z0, C.mezzanine.z1, X(C.mezzanine.x1) - 22);
coteH(C.arriere.x0, S.x1, Z(S.z0) + 26);
coteV(S.z0, C.arriere.z1, X(S.x1) - 14);
coteH(C.comptoir.x1, S.x1, Z(4.4));

// ---- étage
const dx = 1180;
const dz = 25;
const Xe = (x) => X(x) + dx - 50;
const Ze = (z) => Z(z) + dz - 100;
const bloc = (b, c) => rect(b, c, dx - 50, dz - 100);
texte(Xe(D.x0), 150, 'Étage : la mezzanine', 'partie', 'text-anchor="start"');
bloc({ x0: S.x0, x1: C.mezzanine.x1, z0: S.z0, z1: C.mezzanine.z1 }, 'sol');
for (let i = 1; i <= Q.n; i++) bloc({ x0: Q.x0, x1: Q.x1, z0: Q.pied - i * C.marche.giron, z1: Q.pied - (i - 1) * C.marche.giron }, 'marche');
bloc({ x0: D.x0, x1: S.x0, z0: D.z0, z1: Q.pied }, 'mur');
bloc({ x0: S.x0, x1: C.mezzanine.x1 + 0.5, z0: D.z0, z1: S.z0 }, 'mur');
{
  const f = C.fenetres.mezzanine;
  bloc({ x0: D.x0, x1: S.x0, z0: f.a - f.l / 2, z1: f.a + f.l / 2 }, 'fenetre');
}
const xr = Xe(C.mezzanine.x1 - 0.12);
const zr = Ze(C.mezzanine.z1 - 0.12);
l.push(`<path class="garde" d="M${xr} ${Ze(S.z0)}V${zr}H${Xe(Q.x1 - 0.06)}V${Ze(Q.pied)}"/>`);
texte(Xe(-5.4), Ze(-3.3), 'Mezzanine', 'nom');
[`plancher à ${m(MEZZ - SOL)}`, `${m(P.mezzanine.plafond)} au mur, plus au milieu`, `garde-corps ${m(C.mezzanine.gardeCorps)}`].forEach((t, i) => texte(Xe(-5.4), Ze(-3.3) + 21 * (i + 1), t, 'c'));
coteH(S.x0, C.mezzanine.x1, Ze(S.z0) + 26, undefined, Xe);
coteV(S.z0, C.mezzanine.z1, Xe(C.mezzanine.x1) + 34, undefined, Ze);
coteV(Q.tete, Q.pied, Xe(Q.x1) + 34, undefined, Ze);

// ---- légende et niveaux
const yl = 875;
texte(Xe(D.x0), yl, 'Niveaux (depuis la rue)', 'partie', 'text-anchor="start"');
[[`Plancher de la salle : ${m(SOL)}, ${C.perron} marches`], [`Coin bas : ${m(COIN)}`], [`Mezzanine : ${m(MEZZ)}`], [`Pointe du toit, dessous : ${m(SOL + C.faitage)}`]].forEach(([t], i) => texte(Xe(D.x0), yl + 32 + 25 * i, t, 'g'));
const leg = [['mur', 'mur coupé'], ['fenetre', 'fenêtre'], ['poteau', 'poteau'], ['reserve', 'comptoir (essai)'], ['pnj', 'meubles et gens (essai)']];
leg.forEach(([c, t], i) => {
  const y = yl + 160 + 32 * i;
  l.push(`<rect class="${c}" x="${Xe(D.x0)}" y="${y}" width="30" height="18"/>`);
  texte(Xe(D.x0) + 42, y + 14, t, 'g');
});

const style = `text{font:16px system-ui,-apple-system,Helvetica,Arial,sans-serif;fill:#2f3a44;text-anchor:middle}
.titre{font-size:30px;font-weight:650}.sous{font-size:18px;fill:#5a6671}.partie{font-size:21px;font-weight:650}.nom{font-size:19px;font-weight:650}  .petit{font-size:13px}.g{text-anchor:start;font-size:17px}
.sol{fill:#f6f7f8;stroke:#c3cad0}.coin{fill:#e9edf0;stroke:#aab4bc}.marche{fill:#fff;stroke:#aab4bc}.mur{fill:#4a5661}.poteau{fill:#8b98a3;stroke:#4a5661}
.fenetre{fill:#cfe3f2;stroke:#4a5661}.reserve{fill:#fdf1dc;stroke:#b9822b;stroke-width:1.5;stroke-dasharray:7 5}.pnj{fill:#d9ead9;stroke:#5b8a5b}
.cote{fill:none;stroke:#1f6fa8;stroke-width:1.3}.fleche{fill:none;stroke:#4a5661;stroke-width:1.6}.garde{fill:none;stroke:#4a5661;stroke-width:3;stroke-dasharray:3 4}
.titre,.sous,.partie{text-anchor:start}`;
fs.mkdirSync('docs/bar', { recursive: true });
fs.writeFileSync('docs/bar/plan.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="${L}" height="${H}"><style>${style}</style><rect width="100%" height="100%" fill="#fff"/>\n${l.join('\n')}\n</svg>\n`);
console.log('docs/bar/plan.svg');
