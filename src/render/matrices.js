// Matrices du monde de la scène (22/12/2026, cadence) : même résultat que scene.updateMatrixWorld(), mais un objet qui n'a
// pas bougé n'est pas recalculé. three recompose à chaque image la matrice de tous les objets, puis celle de tous leurs
// enfants : 2 à 4 ms sur un M2 pour 4 500 objets, presque tous immobiles.
import { Object3D } from 'three';

const majOrigine = Object3D.prototype.updateMatrixWorld;
const composeOrigine = Object3D.prototype.updateMatrix;
const N = 17;

// état gardé par objet : place, rotation, échelle, et de quoi voir que ses matrices ont été écrites ailleurs entre-temps
function etat(o, e) {
  const { position: p, quaternion: q, scale: s } = o;
  const m = o.matrix.elements;
  const w = o.matrixWorld.elements;
  e[0] = p.x; e[1] = p.y; e[2] = p.z;
  e[3] = q.x; e[4] = q.y; e[5] = q.z; e[6] = q.w;
  e[7] = s.x; e[8] = s.y; e[9] = s.z;
  e[10] = m[0]; e[11] = m[6]; e[12] = m[12];
  e[13] = w[0]; e[14] = w[6]; e[15] = w[12]; e[16] = w[14];
}
const _e = new Float64Array(N);

function monde(o, parent) {
  if (parent) o.matrixWorld.multiplyMatrices(parent.matrixWorld, o.matrix);
  else o.matrixWorld.copy(o.matrix);
  o.matrixWorldNeedsUpdate = false;
}

export function majMatrices(o, force = false) {
  // objets à mise à jour propre (peaux, caméras, lumières) : la leur, avec tout ce qu'ils portent
  if (o.updateMatrixWorld !== majOrigine) {
    o.updateMatrixWorld(true);
    return;
  }
  const parent = o.parent;
  if (o.matrixAutoUpdate && o.matrixWorldAutoUpdate && o.updateMatrix === composeOrigine) {
    const garde = (o._etatMatrices ||= { e: new Float64Array(N).fill(NaN), parent: null });
    let change = force || o.matrixWorldNeedsUpdate || garde.parent !== parent;
    if (!change) {
      etat(o, _e);
      const { e } = garde;
      for (let i = 0; i < N && !change; i++) change = e[i] !== _e[i];
    }
    if (change) {
      o.updateMatrix();
      monde(o, parent);
      etat(o, garde.e);
      garde.parent = parent;
      force = true;
    }
  } else {
    // matrice écrite à la main : on ne sait pas si elle a changé, donc refaite, avec tout ce qu'elle porte
    if (o.matrixAutoUpdate) o.updateMatrix();
    if (o.matrixWorldAutoUpdate) monde(o, parent);
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const { children } = o;
  for (let i = 0, l = children.length; i < l; i++) majMatrices(children[i], force);
}
