// Sonde de l'essai Android : pilote la page de la WebView par son port de débogage (adb forward … webview_devtools_remote_<pid>).
// Ouvre directement une partie (?titre=0), attend que le jeu dessine, relève erreurs et état. node scripts/android/sonde.mjs [port]
import { writeFileSync } from 'node:fs';

const port = process.argv[2] || 9222;
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
await new Promise((ok, non) => { ws.onopen = ok; ws.onerror = non; });

let n = 0;
const attentes = new Map();
const messages = [];
ws.onclose = () => { console.log('page fermée'); process.exit(1); };
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { attentes.get(m.id)?.(m); attentes.delete(m.id); }
  if (m.method === 'Runtime.executionContextsCleared') messages.length = 0;
  if (m.method === 'Runtime.exceptionThrown') messages.push(`EXCEPTION ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
  if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type)) messages.push(`${m.params.type} ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') messages.push(`journal ${m.params.entry.text} ${m.params.entry.url || ''}`);
};
const envoyer = (method, params = {}) => new Promise((ok) => { attentes.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
// une image peut prendre des dizaines de secondes sans puce graphique : réponse attendue 90 s au plus
const lire = async (expression) => {
  const r = await Promise.race([envoyer('Runtime.evaluate', { expression, returnByValue: true }), attendre(90000)]);
  return r?.result?.result?.value;
};

for (const d of ['Page', 'Runtime', 'Log']) await Promise.race([envoyer(`${d}.enable`), attendre(20000)]);
// images dessinées, et images perdues, comptées dès le début de la page
await Promise.race([attendre(20000), envoyer('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  const s = window.__sonde = { images: 0, traces: 0, perdu: 0 };
  const tour = () => { s.images++; requestAnimationFrame(tour); }; requestAnimationFrame(tour);
  for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const o = WebGL2RenderingContext.prototype[f];
    WebGL2RenderingContext.prototype[f] = function (...a) { s.traces++; return o.apply(this, a); };
  }
  addEventListener('webglcontextlost', () => s.perdu++, true);
})()` })]);
messages.length = 0; // la page d'avant, coupée ici, se plaint de ses chargements interrompus
await Promise.race([attendre(20000), envoyer('Page.navigate', { url: 'https://appassets.androidplatform.net/index.html?leger=1&titre=0' })]);

const debut = Date.now();
let etat;
let pret = 0;
while (Date.now() - debut < 480000) {
  await attendre(15000);
  const t = await lire(`JSON.stringify({ ...window.__sonde, charge: (() => { const l = document.getElementById('loading'); return !!l && !l.hidden && !l.classList.contains('done'); })(),
    ecran: [innerWidth, innerHeight, devicePixelRatio], code: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), texte: document.getElementById('ui')?.innerText.slice(0, 120) })`);
  if (!t) { console.log(`${Math.round((Date.now() - debut) / 1000)} s : pas de réponse`); if (ws.readyState !== 1) break; continue; }
  etat = JSON.parse(t);
  console.log(`${Math.round((Date.now() - debut) / 1000)} s : ${t}`);
  // jeu affiché : on laisse encore 60 s
  if (!etat.charge && etat.traces > 0 && !pret) pret = Date.now();
  if (pret && Date.now() - pret > 60000) break;
}
writeFileSync('essai/sonde.json', JSON.stringify({ etat, messages }, null, 1));
console.log(`messages : ${messages.length}`);
for (const m of [...new Set(messages)].slice(0, 25)) console.log(`  ${m.slice(0, 600)}`);
const ok = pret && !etat.perdu && !messages.some((m) => m.startsWith('EXCEPTION') || /shader error|program info|WebGL.*error/i.test(m));
process.exit(ok ? 0 : 1);
