// Modèle renforcé du joueur lu sans navigateur : même forme que persoModele.js (chargerPerso), sans les images
import { readFileSync } from 'node:fs';

const TAILLES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

export function lireGlb(nom) {
  const f = readFileSync(new URL(`../../public/modeles/${nom}.glb`, import.meta.url));
  const l = f.readUInt32LE(12);
  const json = JSON.parse(f.subarray(20, 20 + l).toString());
  const bin = f.subarray(28 + l);
  const lire = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const T = TYPES[a.componentType];
    const n = a.count * TAILLES[a.type];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(Uint8Array.from(bin.subarray(o, o + n * T.BYTES_PER_ELEMENT)).buffer);
  };
  const pieces = new Map();
  for (const nd of json.nodes) {
    if (nd.mesh === undefined) continue;
    if (nd.matrix || nd.rotation || nd.scale || nd.translation) throw new Error(`${nd.name} : pièce déplacée`);
    const p = json.meshes[nd.mesh].primitives[0];
    const at = (k) => (p.attributes[k] === undefined ? null : lire(p.attributes[k]));
    pieces.set(nd.name.split('.')[0], { pos: at('POSITION'), nor: at('NORMAL'), uv: at('TEXCOORD_0'), meche: at('_MECHE'), pan: at('_PAN'), idx: lire(p.indices) });
  }
  return { pieces, extras: json.asset.extras, octets: f.length };
}

export function lirePerso() {
  const [a, b] = [lireGlb('perso'), lireGlb('perso_loin')];
  return { octets: a.octets + b.octets, modele: { niveaux: [a.pieces, b.pieces], cartes: { corps: {}, tete: {}, cheveux: {} }, ...a.extras } };
}
