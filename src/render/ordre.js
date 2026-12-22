// Ordre de dessin des objets opaques (22/12/2026, cadence). L'image est la même dans tous les ordres : la profondeur décide
// de ce qui se voit. Le travail, non : un pixel déjà couvert n'est pas recalculé. three range par matériau, dans l'ordre où
// ils ont été créés ; ici, du plus proche au plus loin par bandes (dans une bande, par matériau : peu de changements d'état),
// et les matières percées (feuilles, pétales, mousse, sol troué : « discard ») à la fin. Sur les puces Apple, une matière
// percée dessinée au milieu des autres force la carte graphique à calculer tout ce qui est en attente dessous.
const rangs = new WeakMap();

// Le shader peut-il jeter un pixel ? discard hors des blocs #ifdef que les defines du matériau n'ouvrent pas
export function perce(m) {
  if (m.alphaTest > 0) return true;
  const src = m.fragmentShader || '';
  if (!src.includes('discard')) return false;
  const D = m.defines || {};
  const pile = [];
  for (const ligne of src.split('\n')) {
    const t = ligne.trim();
    const x = /^#\s*(ifdef|ifndef|if|elif|else|endif)\b\s*(\w*)/.exec(t);
    if (!x) {
      if (/\bdiscard\b/.test(t.replace(/\/\/.*/, '')) && !pile.includes(false)) return true;
    } else if (x[1] === 'ifdef') pile.push(x[2] in D);
    else if (x[1] === 'ifndef') pile.push(!(x[2] in D));
    else if (x[1] === 'if') pile.push(null); // condition calculée : dans le doute, ouverte
    else if (x[1] === 'elif') pile[pile.length - 1] = null;
    else if (x[1] === 'else') {
      const ouvert = pile.pop();
      pile.push(ouvert === null ? null : !ouvert);
    }
    else pile.pop();
  }
  return false;
}

// 0 herbe (devant tout, sans place utile pour three) ; 1 objets ; 2 sol ; 3 matières percées ; 4 sol troué
export function rang(m) {
  // le relief gagne ou perd son trou en cours de jeu (IslandManager.applyHole) : relu à chaque version
  const su = rangs.get(m);
  if (su && su.version === m.version) return su.r;
  const sol = !!m.defines && 'TERRAIN' in m.defines;
  const r = m.name === 'herbe' || m.name === 'herbe-loin' ? 0 : perce(m) ? (sol ? 4 : 3) : sol ? 2 : 1;
  rangs.set(m, { r, version: m.version });
  return r;
}

// bandes de distance, de plus en plus larges : 0 à 8 m, 16, 32, 64…
export const bande = (z) => (z > 8 ? Math.ceil(Math.log2(z / 8)) : 0);

export function ordreOpaque(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const ra = rang(a.material);
  const rb = rang(b.material);
  if (ra !== rb) return ra - rb;
  if (ra) {
    const ba = bande(a.z);
    const bb = bande(b.z);
    if (ba !== bb) return ba - bb;
  }
  return a.material.id - b.material.id || a.z - b.z || a.id - b.id;
}
