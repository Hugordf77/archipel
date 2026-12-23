// Mobilier du départ : pupitre du hibou (STR-023), panneau de la place (STR-024), banc de bois (STR-025), lanterne
// de jardin (STR-026) et miroir sur pied (sans fiche). Chaque fonction ajoute ses pièces à un Builder à la
// position donnée ; ils sont posés devant la ville et au port (world/PlaceDepart.js).
import { G } from '../../../render/builder.js';
import { PAL } from '../../kit/palette.js';
import { fiche, ile, DEPART_VILLE } from '../../kit/fiches.js';

// Pupitre, perchoir et chariot de livres du hibou
export function pupitreHibou(p, o, oy) {
  p.add(G.cyl(0.12, 0.18, 1.0, 10), PAL.woodDark, { p: [o.x, oy + 0.5, o.z] });
  p.add(G.box(0.8, 0.1, 0.55, 0.04), PAL.wood, { p: [o.x, oy + 1.04, o.z], r: [0.25, 0, 0] });
  p.add(G.cyl(0.4, 0.45, 0.12, 14), PAL.woodDark, { p: [o.x, oy + 0.06, o.z] });
  // perchoir
  p.add(G.cyl(0.05, 0.05, 1.3, 8), PAL.woodDark, { p: [o.x + 1.0, oy + 0.65, o.z - 0.1] });
  p.add(G.cyl(0.05, 0.05, 0.8, 8), PAL.woodDark, { p: [o.x + 1.0, oy + 1.3, o.z - 0.1], r: [0, 0, Math.PI / 2] });
  // chariot de livres
  const cx = o.x - 1.7;
  const cz = o.z - 0.5;
  p.add(G.box(1.1, 0.7, 0.55, 0.06), PAL.wood, { p: [cx, oy + 0.6, cz] });
  for (const wx of [-0.4, 0.4]) p.add(G.cyl(0.14, 0.14, 0.08, 12), PAL.woodDark, { p: [cx + wx, oy + 0.15, cz + 0.3], r: [Math.PI / 2, 0, 0] });
  const books = [PAL.coral, PAL.sky, PAL.butter, PAL.mint, PAL.lilac, PAL.roof];
  for (let i = 0; i < 6; i++) {
    p.add(G.box(0.13, 0.36 + (i % 3) * 0.05, 0.4, 0.03), books[i], { p: [cx - 0.38 + i * 0.15, oy + 1.12, cz], r: [0, 0, (i === 5 ? 0.25 : 0)] });
  }
}

// Panneau indicateur à trois flèches
export function panneauPlace(b, x, y, z) {
  b.add(G.cyl(0.08, 0.09, 1.7, 8), PAL.woodDark, { p: [x, y + 0.85, z] });
  b.add(G.box(0.9, 0.24, 0.07, 0.04), PAL.woodLight, { p: [x + 0.35, y + 1.5, z], r: [0, 0.3, 0] });
  b.add(G.box(0.9, 0.24, 0.07, 0.04), PAL.wood, { p: [x - 0.35, y + 1.2, z], r: [0, -0.5, 0] });
  b.add(G.box(0.8, 0.22, 0.07, 0.04), PAL.woodLight, { p: [x, y + 0.92, z + 0.2], r: [0, 1.4, 0] });
}

// Banc de bois (orienté de 0,5 rad)
export function bancBois(b, x, y, z) {
  b.add(G.box(1.4, 0.1, 0.45, 0.04), PAL.woodLight, { p: [x, y + 0.45, z], r: [0, 0.5, 0] });
  b.add(G.box(1.4, 0.32, 0.08, 0.04), PAL.wood, { p: [x - Math.sin(0.5) * 0.22, y + 0.72, z - Math.cos(0.5) * 0.22], r: [0, 0.5, 0] });
  for (const s of [-0.55, 0.55]) b.add(G.box(0.08, 0.45, 0.4, 0.03), PAL.woodDark, { p: [x + Math.cos(0.5) * s, y + 0.22, z - Math.sin(0.5) * s], r: [0, 0.5, 0] });
}

// Lanterne de jardin sur poteau (vitre lumineuse la nuit)
export function lanterneJardin(b, glass, x, y, z) {
  b.add(G.cyl(0.07, 0.09, 1.55, 8), PAL.woodDark, { p: [x, y + 0.77, z] });
  b.add(G.cyl(0.18, 0.2, 0.08, 10), PAL.woodDark, { p: [x, y + 0.04, z] });
  b.add(G.cone(0.28, 0.2, 10), PAL.roofTeal, { p: [x, y + 1.95, z] });
  b.add(G.sphere(0.05, 6, 6), PAL.butter, { p: [x, y + 2.08, z] });
  b.add(G.cyl(0.13, 0.13, 0.05, 10), PAL.woodDark, { p: [x, y + 1.55, z] });
  glass.add(G.box(0.24, 0.3, 0.24, 0.07), PAL.glass, { p: [x, y + 1.72, z] });
}

// Miroir sur pied, face vers +Z : on y change d'apparence
export function miroirPied(b) {
  for (const sx of [-0.3, 0.3]) {
    b.add(G.box(0.1, 0.06, 0.42, 0.02), PAL.woodDark, { p: [sx, 0.03, 0] });
    b.add(G.cyl(0.03, 0.035, 0.95, 6), PAL.wood, { p: [sx, 0.5, 0] });
  }
  b.add(G.torus(0.36, 0.045, 6, 22), PAL.woodLight, { p: [0, 1.1, 0], s: [0.72, 1, 1] });
  b.add(G.sphere(0.04, 6, 4), PAL.butter, { p: [0, 1.5, 0.01] });
  b.add(G.cyl(0.34, 0.34, 0.02, 20), '#dcecf2', { p: [0, 1.1, 0], r: [Math.PI / 2, 0, 0], s: [0.72, 1, 1] });
  b.add(G.box(0.05, 0.36, 0.012, 0.005), PAL.white, { p: [-0.08, 1.15, 0.016], r: [0, 0, 0.3] });
}

export default [
  fiche('STR-023', 'pupitre-hibou', 'Pupitre et perchoir du hibou', ile('pupitreHibou', (b) => pupitreHibou(b, { x: 0, z: 0 }, 0), undefined, DEPART_VILLE), { tags: ['hibou'] }),
  fiche('STR-024', 'panneau-place', 'Panneau de la place', ile('panneauPlace', (b) => panneauPlace(b, 0, 0, 0), undefined, DEPART_VILLE), { tags: ['chemins'] }),
  fiche('STR-025', 'banc-bois', 'Banc de bois', ile('bancBois', (b) => bancBois(b, 0, 0, 0), undefined, DEPART_VILLE), { tags: ['assise'] }),
  fiche('STR-026', 'lanterne-jardin', 'Lanterne de jardin', ile('lanterneJardin', (b, glass) => lanterneJardin(b, glass, 0, 0, 0), undefined, DEPART_VILLE), { tags: ['lumineux'] }),
];
