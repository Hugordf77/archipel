// Îles de l'archipel décrites pour la chaîne de génération et pour le moteur.
//  - ILES : les îles entières de la carte (archipel.js) : carte, minicarte, journal, zones ;
//  - ISLANDS : ce que le moteur charge (LOD, tuiles, Worker) : les îles, et les grandes îles
//    découpées en sections de 512 m, chacune taillée dans le plan de son île (gen/sections.js).
// Module pur et déterministe (Worker, jeu, tests).
import { ARCHIPEL, ZONES, ZONE_BY_ID } from '../archipel.js';
import { reliefContext, baseHeight } from './gen/relief.js';
import { coastDist, formeExt, formeZone, SECTION, SECTION_MIN_R } from './gen/forme.js';
import { MER, ZONES_TERRE, contexteMer, coteTerre, sectionsMer, zoneMer } from './gen/mer.js';
import { COUCHE } from '../edition/terrain.js';
import { empriseTerres } from '../edition/terres.js';
import { unirBoites } from '../edition/couche.js';
import { boiteForme } from '../edition/formesDonnees.js';

// Version du générateur : enregistrée dans la sauvegarde (les différences liées à
// une ancienne génération — récoltes, terrassements — sont abandonnées proprement)
// 4 : open world de l'archipel des souvenirs (6 × 4 km)
export const GEN_VERSION = 4;

// description complète d'une île : ce que lisent plan.js, le Worker, la carte et le journal
export function islandDesc(isl) {
  return { ...isl, dist: Math.hypot(isl.x, isl.z), big: isl.r >= 110 };
}

export const ILES = ARCHIPEL.islands.map(islandDesc);
// la mer (gen/mer.js) y est aussi : île entière de ses sections ; elle n'est ni dans ILES ni dans le journal
export const ILE_BY_ID = new Map([...ILES, MER].map((d) => [d.id, d]));

// Sections d'une grande île : carrés de 512 m alignés sur sa grille, gardés s'ils touchent la terre
// ou les hauts-fonds. Identifiant stable « île~i-j ».
export function sectionsOf(d) {
  const ext = formeExt(d);
  const k = (2 * ext) / SECTION;
  const c = reliefContext(d);
  const out = [];
  for (let j = 0; j < k; j++) {
    for (let i = 0; i < k; i++) {
      const cx = -ext + SECTION / 2 + i * SECTION;
      const cz = -ext + SECTION / 2 + j * SECTION;
      let land = false;
      for (let v = -SECTION / 2 - 24; v <= SECTION / 2 + 24 && !land; v += 24) {
        for (let u = -SECTION / 2 - 24; u <= SECTION / 2 + 24; u += 24) {
          if (baseHeight(c, cx + u, cz + v) > -6) {
            land = true;
            break;
          }
        }
      }
      if (!land) continue;
      out.push({
        id: `${d.id}~${i}-${j}`, parent: d.id, name: d.name, zone: d.zone, biome: d.biome, seed: d.seed, ilot: false,
        x: d.x + cx, z: d.z + cz, r: (SECTION / 2) * Math.SQRT2, dist: Math.hypot(d.x + cx, d.z + cz), big: true,
        section: { cx, cz, i, j },
      });
    }
  }
  return out;
}

export const ISLANDS = ILES.flatMap((d) => (d.r >= SECTION_MIN_R ? sectionsOf(d) : [d]));
export const ISLAND_BY_ID = new Map(ISLANDS.map((d) => [d.id, d]));

// Terres nouvelles de l'Atelier : sections de la mer ajoutées au démarrage puis à chaque geste (Worker et fil
// principal, chacun sa liste). Une section reste même si sa terre est annulée : elle est vide, sans dessin.
export function majSectionsMer(couche = COUCHE) {
  const neuves = sectionsMer(couche).filter((d) => !ISLAND_BY_ID.has(d.id));
  for (const d of neuves) {
    ISLANDS.push(d);
    ISLAND_BY_ID.set(d.id, d);
  }
  return neuves;
}

// Emprise du monde (carte, brouillard, limite du large) : celle d'archipel.js, agrandie pour garder 300 m de mer
// autour des terres nouvelles et des formes posées. L'objet ARCHIPEL.bounds est modifié en place (tout le jeu le lit) ; vrai s'il change.
const EMPRISE = { ...ARCHIPEL.bounds };
const LARGE = 300;
export function majEmprise(couche = COUCHE) {
  let b = empriseTerres(couche);
  for (const f of couche.formes) if (f.t !== 'cuvette') b = unirBoites(b, boiteForme(f));
  const B = ARCHIPEL.bounds;
  // au pas de 32 m : les cases du brouillard restent alignées
  const bas = (v) => Math.floor(v / 32) * 32;
  const haut = (v) => Math.ceil(v / 32) * 32;
  const n = b
    ? {
        minX: Math.min(EMPRISE.minX, EMPRISE.minX + bas(b[0] - LARGE - EMPRISE.minX)), maxX: Math.max(EMPRISE.maxX, EMPRISE.maxX + haut(b[2] + LARGE - EMPRISE.maxX)),
        minZ: Math.min(EMPRISE.minZ, EMPRISE.minZ + bas(b[1] - LARGE - EMPRISE.minZ)), maxZ: Math.max(EMPRISE.maxZ, EMPRISE.maxZ + haut(b[3] + LARGE - EMPRISE.maxZ)),
      }
    : EMPRISE;
  const change = Object.keys(n).some((k) => B[k] !== n[k]);
  Object.assign(B, n);
  return change;
}
majSectionsMer();
majEmprise();

// îles du moteur dont le disque touche le cercle (x, z, range)
export function islandsInRange(x, z, range) {
  return ISLANDS.filter((d) => Math.hypot(d.x - x, d.z - z) < range + d.r);
}

// Zone nommée au point (x, z) du monde : sur une île (jusqu'à 40 m au large de sa côte), la zone de
// l'île la plus proche ; en mer, la zone dont l'aire contient le point.
export function zoneAt(x, z) {
  // terre nouvelle : sa zone, sauf sur l'île qu'elle prolonge
  const cm = COUCHE.terres.size ? contexteMer(COUCHE) : null;
  const neuve = cm && coteTerre(cm, x, z) > -40;
  for (const d of ILES) {
    if (Math.abs(x - d.x) > d.r + 120 || Math.abs(z - d.z) > d.r + 120) continue;
    const c = reliefContext(d);
    const lx = x - d.x;
    const lz = z - d.z;
    if (coastDist(c, lx, lz) > (neuve ? 0 : -40)) return ZONE_BY_ID.get(c.zones[formeZone(c, lx, lz)].id) || null;
  }
  if (neuve) return ZONES_TERRE[zoneMer(cm, x, z)];
  let best = null;
  for (const zn of ZONES) {
    if (zn.ile) continue;
    const e = ((x - zn.x) / zn.rx) ** 2 + ((z - zn.z) / zn.rz) ** 2;
    if (e < 1 && (!best || e < best.e)) best = { e, zn };
  }
  return best ? best.zn : null;
}
