// Mesures de la course et des virages, sans affichage : npx vite-node scripts/rendu/mesure_course.js [parcours…]
// Glissement : vitesse au sol du point de semelle le plus bas pendant qu'il touche (0 : pied planté).
import * as THREE from 'three';
import { rejouer, PARCOURS } from './parcours_course.js';
import { Coureur } from './coureur.js';

const noms = process.argv.slice(2).filter((n) => PARCOURS[n]);
const DEG = 180 / Math.PI;
const moy = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const f = (x, n = 2) => x.toFixed(n).padStart(7);

console.log('parcours       |  v moy  v min | rot max | penche max | glisse moy  p95 (m/s) | par appui (cm) torsion (°) | sous sol (cm) | à-coup des os (°/img²) moy max');
for (const nom of noms.length ? noms : Object.keys(PARCOURS)) {
  const P = PARCOURS[nom];
  const c = new Coureur();
  const vs = [], om = [], pen = [], gl = [], app = [], tors = [], ac = [];
  let sous = 0, saut = 0, quel = '';
  const cours = { 1: null, [-1]: null };
  rejouer(nom, (p, t, dt) => {
    const r = c.image(p, dt);
    if (t < P.de) return;
    vs.push(p.actualSpeed);
    om.push(Math.abs(p.loco.omega));
    pen.push(Math.abs(c.j.bodyRoll));
    ac.push(r.acoup);
    if (r.acoup > saut) { saut = r.acoup; quel = `${r.os} ${t.toFixed(2)}s ${p.loco.state}`; }
    for (const k of [1, -1]) {
      const s = r.pieds[k];
      sous = Math.max(sous, -s.bas);
      if (s.touche && s.glisse !== null) {
        gl.push(s.glisse);
        const a = (cours[k] ||= { d: 0, y: 0 });
        a.d += s.glisse * dt;
        a.y += s.tourne;
      } else if (!s.touche && cours[k]) {
        app.push(cours[k].d * 100);
        tors.push(Math.abs(cours[k].y) * DEG);
        cours[k] = null;
      }
    }
  });
  gl.sort((a, b) => a - b);
  console.log(`${nom.padEnd(14)} |${f(moy(vs))}${f(Math.min(...vs))} |${f(Math.max(...om))}  |${f(Math.max(...pen) * DEG, 1)}     |${f(moy(gl))} ${f(gl[Math.floor(gl.length * 0.95)] || 0)}       |${f(moy(app), 1)}  ${f(moy(tors), 1)}          |${f(sous * 100, 1)}        |${f(moy(ac) * DEG, 1)} ${f(saut * DEG, 1)} ${quel}`);
}
