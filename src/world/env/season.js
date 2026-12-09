// Saisons calées sur la date réelle (ou forcées dans les réglages).
export const SEASONS = { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' };

export function seasonOf(date = new Date(), override = 'auto') {
  if (override && override !== 'auto' && SEASONS[override]) return override;
  const m = date.getMonth();
  if (m >= 2 && m <= 4) return 'printemps';
  if (m >= 5 && m <= 7) return 'ete';
  if (m >= 8 && m <= 10) return 'automne';
  return 'hiver';
}

// Neige posée en permanence l'hiver sur les faces tournées vers le ciel (toits, pavés, roche, arbres) ; l'herbe
// n'en reçoit pas (matHerbe, render/shaders/chunks.js) : elle ne blanchit que sous la neige réellement tombée
export function seasonSnow(season) {
  return season === 'hiver' ? 0.42 : 0;
}
