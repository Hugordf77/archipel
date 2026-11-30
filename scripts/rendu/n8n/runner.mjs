// Serveur local des chantiers de rendu pour n8n (Docker) : n8n ne peut pas lancer le jeu, Node ni Python du
// Mac depuis son conteneur ; il appelle ce serveur (http://host.docker.internal:5179) avec un jeton.
// Aucune dépendance : http, child_process et le WebSocket de Node 22 (protocole DevTools de Chrome).
//   npm run rendu:runner            (jeton : ~/.archipel/runner-jeton, créé au premier lancement)
// Points d'entrée (POST, JSON, en-tête Authorization: Bearer <jeton>) :
//   /statut { id? }                       état des chantiers (journal)
//   /ouvrir { id, titre, brief, metrique, sens, gain, cadrages, criteres, modele? }
//   /etat { id, vers, acteur, donnees? }  un passage d'état, vérifié par la machine (src/production/rendu.js)
//   /banc { serie, cadrages?, ab?, gpu? } série du banc dans Chrome sans fenêtre, puis métriques
//   /portes { id, avant, apres, critique? }  comparaison, verdicts des cinq portes
//   /planche { avant, apres }             planche avant | après
// GET /fichier?chemin=<série>/<nom>.png|.json  : un fichier de captures/banc (planche pour Telegram, etc.)
// Le serveur de jeu (configuration « ile », port 5174) doit tourner. Le journal reste la seule source de vérité :
// ce serveur ne fait qu'appeler chantier.mjs, qui refuse tout passage illégal.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BANC = path.join(RACINE, 'captures/banc');
const PORT = Number(process.env.ARCHIPEL_RUNNER_PORT || 5179);
// 127.0.0.1 : joignable par Docker Desktop (host.docker.internal), pas par le réseau local
const HOTE = process.env.ARCHIPEL_RUNNER_HOTE || '127.0.0.1';
const JEU = process.env.ARCHIPEL_JEU || 'http://localhost:5174';
const CHROME = process.env.ARCHIPEL_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// jeton : variable d'environnement, sinon fichier privé créé une fois
function jeton() {
  if (process.env.ARCHIPEL_RUNNER_JETON) return process.env.ARCHIPEL_RUNNER_JETON;
  const dossier = path.join(os.homedir(), '.archipel');
  const f = path.join(dossier, 'runner-jeton');
  if (!fs.existsSync(f)) {
    fs.mkdirSync(dossier, { recursive: true, mode: 0o700 });
    fs.writeFileSync(f, crypto.randomBytes(24).toString('hex'), { mode: 0o600 });
  }
  return fs.readFileSync(f, 'utf8').trim();
}
const JETON = jeton();

const ID = /^REN-\d{3}$/;
const SERIE = /^[a-z0-9_-]{1,60}$/i;
const ETAT = /^[A-Z]{4,16}$/;
const exiger = (c, m) => { if (!c) throw Object.assign(new Error(m), { code: 400 }); };

// commande sans shell (arguments passés tels quels : pas d'injection)
function lancer(cmd, args, { timeout = 600000 } = {}) {
  return new Promise((ok, ko) => {
    execFile(cmd, args, { cwd: RACINE, timeout, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) ko(Object.assign(new Error((stderr || err.message).toString().slice(-2000)), { code: 422 }));
      else ok(stdout.toString());
    });
  });
}
const json = (s) => { try { return JSON.parse(s); } catch { return { sortie: s.trim() }; } };
const chantier = (args) => lancer(process.execPath, [path.join(RACINE, 'scripts/rendu/banc/chantier.mjs'), ...args]).then(json);

// --- banc dans Chrome sans fenêtre (protocole DevTools) --------------------------------------------------
async function banc({ serie, cadrages = null, ab = [], gpu = false }) {
  exiger(SERIE.test(serie || ''), 'série : lettres, chiffres, - et _');
  exiger(Array.isArray(ab) && ab.every((p) => /^\w+$/.test(p)), 'ab : noms de passes');
  exiger(cadrages === null || (Array.isArray(cadrages) && cadrages.every((c) => /^[\w-]+$/.test(c))), 'cadrages : noms');
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'archipel-banc-'));
  const port = 9300 + Math.floor(Math.random() * 600);
  // profil neuf : la partie du joueur (IndexedDB de son navigateur) n'est jamais touchée
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, '--window-size=1600,900',
    '--no-first-run', '--no-default-browser-check', '--enable-webgl', '--ignore-gpu-blocklist', 'about:blank',
  ], { stdio: 'ignore' });
  try {
    let version = null;
    for (let i = 0; i < 50 && !version; i++) {
      await new Promise((r) => setTimeout(r, 200));
      version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null);
    }
    exiger(version, 'Chrome sans fenêtre ne répond pas');
    const cible = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(`${JEU}/?titre=0`)}`, { method: 'PUT' }).then((r) => r.json());
    const ws = new WebSocket(cible.webSocketDebuggerUrl);
    await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('DevTools injoignable')); });
    let n = 0;
    const attente = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); }
    };
    const evaluer = (expression) => new Promise((ok) => {
      const id = ++n;
      attente.set(id, ok);
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, timeout: 900000 } }));
    });
    const opts = JSON.stringify({ ...(cadrages ? { cadrages } : {}), ab, gpu });
    const r = await evaluer(`(async () => {
      const t0 = Date.now();
      while (typeof __ile === 'undefined' && Date.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 300));
      if (typeof __ile === 'undefined') throw new Error('jeu non chargé (serveur ${JEU} lancé ?)');
      __ile.game.skipSave = true;
      await new Promise((r) => setTimeout(r, 2500));
      __ile.game.skipSave = true;
      const B = await import('/scripts/rendu/banc/banc.js');
      const res = await B.serie(__ile, ${JSON.stringify(serie)}, ${opts});
      __ile.game.skipSave = true;
      return res;
    })()`);
    ws.close();
    if (r.result?.exceptionDetails) throw Object.assign(new Error(r.result.exceptionDetails.exception?.description || 'banc en échec'), { code: 422 });
    const res = r.result?.result?.value;
    const metriques = json(await lancer('python3', [path.join(RACINE, 'scripts/rendu/banc/metriques.py'), 'serie', serie]));
    return { ...res, metriques, gpuMesure: gpu ? 'Chrome sans fenêtre : chiffres indicatifs' : 'non mesuré' };
  } finally {
    chrome.kill('SIGTERM');
    fs.rmSync(profil, { recursive: true, force: true });
  }
}

// --- routes ---------------------------------------------------------------------------------------------
const ROUTES = {
  '/statut': (b) => chantier(['statut', ...(b.id ? [b.id] : [])]),
  '/ouvrir': (b) => {
    exiger(ID.test(b.id || ''), 'id : REN-000');
    exiger(b.titre && b.brief && b.metrique, 'titre, brief et metrique requis');
    const args = ['ouvrir', b.id, '--titre', String(b.titre), '--brief', String(b.brief), '--metrique', String(b.metrique)];
    if (b.sens !== undefined) args.push('--sens', String(b.sens));
    if (b.gain !== undefined) args.push('--gain', String(b.gain));
    if (b.cadrages) args.push('--cadrages', [].concat(b.cadrages).join(','));
    if (b.criteres) args.push('--criteres', [].concat(b.criteres).join(','));
    if (b.modele) args.push('--modele', String(b.modele));
    return chantier(args);
  },
  '/etat': (b) => {
    exiger(ID.test(b.id || '') && ETAT.test(b.vers || ''), 'id et vers requis');
    exiger(/^[\w:-]{1,40}$/.test(b.acteur || ''), 'acteur requis');
    const args = ['etat', b.id, b.vers, '--acteur', b.acteur];
    if (b.donnees) {
      const f = path.join(os.tmpdir(), `archipel-etat-${crypto.randomBytes(6).toString('hex')}.json`);
      fs.writeFileSync(f, JSON.stringify(b.donnees));
      args.push('--donnees', f);
      return chantier(args).finally(() => fs.rmSync(f, { force: true }));
    }
    return chantier(args);
  },
  '/banc': banc,
  '/portes': (b) => {
    exiger(ID.test(b.id || '') && SERIE.test(b.avant || '') && SERIE.test(b.apres || ''), 'id, avant, apres requis');
    const args = ['portes', b.id, '--avant', b.avant, '--apres', b.apres];
    if (b.critique) {
      const f = path.join(os.tmpdir(), `archipel-critique-${crypto.randomBytes(6).toString('hex')}.json`);
      fs.writeFileSync(f, JSON.stringify(b.critique));
      args.push('--critique', f);
      return chantier(args).finally(() => fs.rmSync(f, { force: true }));
    }
    return chantier(args);
  },
  '/planche': async (b) => {
    exiger(SERIE.test(b.avant || '') && SERIE.test(b.apres || ''), 'avant et apres requis');
    await lancer('python3', [path.join(RACINE, 'scripts/rendu/banc/planche.py'), b.avant, b.apres]);
    return { planche: `${b.apres}/planche.png` };
  },
};

function repondre(res, code, corps) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(corps));
}

const serveur = http.createServer((req, res) => {
  const auth = req.headers.authorization || '';
  const attendu = `Bearer ${JETON}`;
  if (auth.length !== attendu.length || !crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(attendu))) return repondre(res, 401, { erreur: 'jeton invalide' });
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/fichier') {
    const rel = url.searchParams.get('chemin') || '';
    const f = path.resolve(BANC, rel);
    if (!/^[\w-]+\/[\w.-]+\.(png|json)$/.test(rel) || !f.startsWith(BANC + path.sep) || !fs.existsSync(f)) return repondre(res, 404, { erreur: 'fichier inconnu' });
    res.setHeader('Content-Type', f.endsWith('.png') ? 'image/png' : 'application/json; charset=utf-8');
    return fs.createReadStream(f).pipe(res);
  }
  const route = ROUTES[url.pathname];
  if (req.method !== 'POST' || !route) return repondre(res, 404, { erreur: 'route inconnue' });
  const morceaux = [];
  req.on('data', (c) => morceaux.push(c));
  req.on('end', async () => {
    try {
      const b = JSON.parse(Buffer.concat(morceaux).toString('utf8') || '{}');
      repondre(res, 200, { ok: true, resultat: await route(b) });
    } catch (err) {
      repondre(res, err.code || 500, { ok: false, erreur: err.message });
    }
  });
});

serveur.listen(PORT, HOTE, () => {
  console.log(`Serveur des chantiers de rendu : http://${HOTE}:${PORT} (depuis n8n Docker : http://host.docker.internal:${PORT})`);
  console.log('Jeton : ~/.archipel/runner-jeton (en-tête Authorization: Bearer <jeton>)');
});
