// Ce que l'on entend dans le bar d'essai, en image : (await import('/scripts/rendu/bar-son.js')).son('nom')
// Niveaux et spectre dehors, devant la porte, pendant qu'elle saute, pendant la blague et dans la salle ; noms des sons émis dessous.
export async function son(nom) {
  const b = window.__bar;
  const s = b.audio;
  await b.viePrete;
  s.resume();
  await s.pret;
  const c = s.ctx;
  const dors = (x) => new Promise((r) => setTimeout(r, x * 1000));
  const jusque = async (f, max = 8) => { for (let i = 0; i < max * 50 && !f(); i++) await dors(0.02); };
  const [T, J, M, t0] = [[], [], {}, c.currentTime];
  const t = () => c.currentTime - t0;
  const vrai = s.emettre;
  s.emettre = function (r, n, o, k = {}) {
    if (r === 'voix' || /coup|casse|mur|grince/.test(n)) J.push([+t().toFixed(1), n]);
    return vrai.call(this, r, n, o, k);
  };
  const an = c.createAnalyser();
  an.fftSize = 2048;
  an.smoothingTimeConstant = 0;
  s.out.connect(an);
  const [F, W] = [new Float32Array(1024), new Float32Array(2048)];
  const id = setInterval(() => {
    an.getFloatFrequencyData(F);
    an.getFloatTimeDomainData(W);
    T.push([t(), Math.sqrt(W.reduce((u, v) => u + v * v, 0) / 2048), W.reduce((u, v) => Math.max(u, Math.abs(v)), 0), Float32Array.from(F)]);
  }, 50);
  const marque = (n) => { M[n] = +t().toFixed(2); };
  b.revenir();
  marque('loin');
  await dors(2);
  b.placer(-0.4, 7, Math.PI, 0);
  marque('devant');
  await dors(2.5);
  marque('coup1');
  await jusque(() => b.porte.coups || (b.porte.frapper(b.player), false));
  await dors(1.2);
  marque('coup2');
  await jusque(() => b.porte.enfoncee || (b.porte.frapper(b.player), false));
  await jusque(() => b.vie.silence?.rire);
  marque('rire');
  await jusque(() => !b.vie.silence);
  b.placer(-0.4, 4.4, Math.PI, 0.34);
  marque('dedans');
  await dors(8);
  marque('fin');
  clearInterval(id);
  s.out.disconnect(an);
  s.emettre = vrai;
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = [T.length * 3, 420];
  const x = cv.getContext('2d');
  x.fillRect(0, 0, cv.width, 420);
  T.forEach(([, r, p, f], i) => {
    for (let y = 0; y < 320; y++) {
      const q = Math.max(0, Math.min(1, (f[Math.min(1023, Math.round((60 * 200 ** (y / 320)) / (c.sampleRate / 2048)))] + 100) / 75));
      x.fillStyle = `hsl(${260 - 220 * q} 90% ${q * 60}%)`;
      x.fillRect(i * 3, 319 - y, 3, 1);
    }
    x.fillStyle = '#6c6';
    x.fillRect(i * 3, 420 - p * 100, 3, p * 100);
    x.fillStyle = '#fff';
    x.fillRect(i * 3, 420 - r * 200, 3, r * 200);
  });
  x.font = '13px sans-serif';
  const X = (t1) => 3 * T.findIndex((q) => q[0] >= t1);
  for (const [n, t1] of Object.entries(M)) {
    x.fillRect(X(t1), 0, 1, 420);
    x.fillText(n, X(t1) + 4, 14);
  }
  J.forEach(([t1, n], k) => x.fillText(n, X(t1), 330 + (k % 5) * 14));
  fetch(`/__capture?name=${nom}`, { method: 'POST', body: cv.toDataURL('image/png') });
  const l = Object.entries(M);
  const niveaux = Object.fromEntries(l.slice(0, -1).map(([n, a], i) => {
    const q = T.filter((w) => w[0] >= a + 0.3 && w[0] < l[i + 1][1]);
    return [n, `${(20 * Math.log10(Math.sqrt(q.reduce((u, w) => u + w[1] ** 2, 0) / q.length))).toFixed(1)} dB, crête ${Math.max(...q.map((w) => w[2])).toFixed(2)}`];
  }));
  return { niveaux, M, J, conteur: b.vie.conteur?.m.pos.toArray() };
}
