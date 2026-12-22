import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { notesMiddleware } from './catalogue/notesStore.js';
import { productionMiddleware } from './scripts/production/actions.mjs';
import { lireCouche, versJSON, formaterCouche } from './src/world/edition/couche.js';

// Petit plugin de dev : POST /__capture?name=xxx enregistre un PNG dans ./captures
// (sert à produire les captures de chaque étape directement depuis le canvas).
function capturePlugin() {
  return {
    name: 'ile-capture',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__capture', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const name = (new URL(req.url, 'http://x').searchParams.get('name') || 'capture')
          .replace(/[^a-z0-9_-]/gi, '');
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const body = Buffer.concat(chunks).toString();
          const b64 = body.replace(/^data:image\/\w+;base64,/, '');
          const dir = path.resolve('captures');
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, `${name}.png`), Buffer.from(b64, 'base64'));
          res.end('ok');
        });
      });
    },
  };
}

// Banc de rendu (scripts/rendu/banc/) : POST /__banc?chemin=<série>/<nom>.png|.json enregistre une
// capture (data URL) ou un manifeste JSON sous captures/banc/ ; chemin limité à captures/banc
function bancPlugin() {
  return {
    name: 'ile-banc',
    apply: 'serve',
    configureServer(server) {
      const racine = path.resolve('captures/banc');
      server.middlewares.use('/__banc', (req, res) => {
        // GET : liste des séries (manifestes résumés), pour le tableau de bord (#rendu)
        if (req.method === 'GET') {
          const series = fs.existsSync(racine) ? fs.readdirSync(racine).filter((d) => fs.existsSync(path.join(racine, d, 'manifeste.json'))) : [];
          const liste = series.map((d) => {
            const m = JSON.parse(fs.readFileSync(path.join(racine, d, 'manifeste.json'), 'utf8'));
            const a = (f) => fs.existsSync(path.join(racine, d, f));
            return { serie: d, fin: m.fin, qualite: m.qualite, taille: m.taille, rejets: m.rejets, cadrages: Object.keys(m.cadrages), metriques: a('metriques.json'), comparaison: a('comparaison.json'), planche: a('planche.png'), portes: a('portes.json') };
          }).sort((x, y) => (y.fin || '').localeCompare(x.fin || ''));
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(liste));
          return;
        }
        const rel = new URL(req.url, 'http://x').searchParams.get('chemin') || '';
        const file = path.resolve(racine, rel);
        if (req.method !== 'POST' || !/^[a-z0-9_/.-]+\.(png|json)$/i.test(rel) || !file.startsWith(racine + path.sep)) {
          res.statusCode = 400;
          res.end();
          return;
        }
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const body = Buffer.concat(chunks);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          if (file.endsWith('.png')) fs.writeFileSync(file, Buffer.from(body.toString().replace(/^data:image\/\w+;base64,/, ''), 'base64'));
          else fs.writeFileSync(file, body);
          res.end('ok');
        });
      });
    },
  };
}

// Catalogue des modèles : GET / POST /__catalogue/notes lit et enregistre statuts et remarques
// dans catalogue/notes.json (versionné)
function catalogueNotesPlugin() {
  return {
    name: 'catalogue-notes',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__catalogue/notes', notesMiddleware(path.resolve('catalogue/notes.json'), process.cwd()));
      // code source brut d'un constructeur (empreinte des vignettes, ligne « ouvrir la source »),
      // limité à src/models
      server.middlewares.use('/__catalogue/source', (req, res) => {
        const rel = new URL(req.url, 'http://x').searchParams.get('path') || '';
        const file = path.resolve(rel);
        if (!file.startsWith(path.resolve('src/models') + path.sep) || !file.endsWith('.js') || !fs.existsSync(file)) {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(fs.readFileSync(file, 'utf8'));
      });
    },
  };
}

// Suivi de production de l'open world : GET / POST /__production lit le journal
// (production/journal.jsonl) et y exécute les actions du dashboard (docs/PRODUCTION.md)
function productionPlugin() {
  return {
    name: 'production',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__production', productionMiddleware(process.cwd()));
    },
  };
}

// Mode Création : données du monde écrites par le serveur, fichiers versionnés non surveillés (un
// changement ne recharge pas la page). GET / POST /__poses : src/world/poses.json (poses, retraits) ;
// GET / POST /__chemins : src/world/chemins.json (cases des chemins au sol) ; GET / POST /__bourgs :
// src/world/bourgs.json (périmètres des PNJ) ; GET / POST /__ciel : src/world/ciel.json (îles du ciel posées et
// leurs cascades, src/world/ciel/posees.js).
function formaterChemins(data) {
  const calques = (data.calques || []).map((c) => {
    const lignes = [];
    for (let k = 0; k < c.cases.length; k += 12) lignes.push(c.cases.slice(k, k + 12).map(([i, j]) => `[${i}, ${j}]`).join(', '));
    return `    {\n      "style": ${JSON.stringify(c.style)},\n      "taille": ${Number(c.taille) || 1},\n      "cases": [\n        ${lignes.join(',\n        ')}\n      ]\n    }`;
  });
  return `{\n  "version": 1,\n  "calques": [${calques.length ? `\n${calques.join(',\n')}\n  ` : ''}]\n}\n`;
}

const FICHIERS_MONDE = {
  // couche d'édition du relief (Atelier du monde, outil « 6 · Monde » du mode Création) : un carreau de 256 m par
  // ligne ; relue et vérifiée (carreaux, base64) avant d'être écrite
  '/__terrain': {
    fichier: 'src/world/terrain.json',
    vide: '{"version":1,"empreinte":"811c9dc5","relief":{"carreaux":{}}}',
    ecrire(data) {
      if (data?.version !== 1 || typeof data.relief?.carreaux !== 'object') throw new Error('couche invalide');
      const c = lireCouche(data);
      return formaterCouche(versJSON(c));
    },
  },
  '/__poses': {
    fichier: 'src/world/poses.json',
    vide: '{"version":1,"poses":[],"retraits":[],"lieux":[]}',
    ecrire(data) {
      if (!Array.isArray(data.poses)) throw new Error('poses manquantes');
      const liste = (k) => (Array.isArray(data[k]) ? data[k] : []);
      return JSON.stringify({ version: 1, poses: data.poses, retraits: liste('retraits'), lieux: liste('lieux') }, null, 2) + '\n';
    },
  },
  '/__chemins': {
    fichier: 'src/world/chemins.json',
    vide: '{"version":1,"calques":[]}',
    ecrire(data) {
      if (!Array.isArray(data.calques)) throw new Error('calques manquants');
      for (const c of data.calques) {
        if (typeof c.style !== 'string' || !Array.isArray(c.cases)) throw new Error('calque invalide');
        if (!c.cases.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isInteger))) throw new Error('case invalide');
      }
      return formaterChemins(data);
    },
  },
  // îles du ciel posées et cascades (outil « 5 · Ciel » du mode Création) : une ligne par île ou cascade
  '/__ciel': {
    fichier: 'src/world/ciel.json',
    vide: '{"version":1,"iles":[],"cascades":[]}',
    // { fixes: [{ id, etat }] } : remplace l'état de ces îles seulement (etat : { ile, cascades } ou null), le
    // reste du fichier gardé (plusieurs onglets ouverts) ; sinon { iles, cascades } : tout le fichier
    ecrire(entree, lire) {
      let data = entree;
      if (Array.isArray(entree.fixes)) {
        const ancien = lire();
        data = { iles: [...(ancien.iles || [])], cascades: [...(ancien.cascades || [])] };
        for (const { id, etat } of entree.fixes) {
          if (typeof id !== 'string') throw new Error('île invalide');
          const i = data.iles.findIndex((d) => d.id === id);
          data.cascades = data.cascades.filter((c) => c.ile !== id);
          if (!etat) {
            if (i >= 0) data.iles.splice(i, 1);
            continue;
          }
          if (i >= 0) data.iles[i] = etat.ile;
          else data.iles.push(etat.ile);
          data.cascades.push(...(etat.cascades || []));
        }
      }
      if (!Array.isArray(data.iles) || !Array.isArray(data.cascades)) throw new Error('îles ou cascades manquantes');
      for (const d of data.iles) {
        if (typeof d.id !== 'string' || ![d.x, d.z, d.alt, d.r].every(Number.isFinite)) throw new Error('île invalide');
      }
      for (const c of data.cascades) {
        if (typeof c.id !== 'string' || typeof c.ile !== 'string' || !Number.isFinite(c.angle)) throw new Error('cascade invalide');
      }
      const bloc = (l) => (l.length ? `\n${l.map((o) => `    ${JSON.stringify(o)}`).join(',\n')}\n  ` : '');
      return `{\n  "version": 1,\n  "iles": [${bloc(data.iles)}],\n  "cascades": [${bloc(data.cascades)}]\n}\n`;
    },
  },
  // périmètres des habitants (PNJ) : centre et rayon de chaque bourg (world/pnj/Habitants.js)
  '/__bourgs': {
    fichier: 'src/world/bourgs.json',
    vide: '{"version":1,"bourgs":[]}',
    ecrire(data) {
      if (!Array.isArray(data.bourgs)) throw new Error('bourgs manquants');
      for (const b of data.bourgs) {
        if (typeof b.id !== 'string' || ![b.x, b.z, b.rayon].every(Number.isFinite)) throw new Error('bourg invalide');
      }
      const lignes = data.bourgs.map((b) => `    { "id": ${JSON.stringify(b.id)}, "x": ${b.x}, "z": ${b.z}, "rayon": ${b.rayon} }`);
      return `{\n  "version": 1,\n  "bourgs": [${lignes.length ? `\n${lignes.join(',\n')}\n  ` : ''}]\n}\n`;
    },
  },
};

function mondePlugin() {
  return {
    name: 'monde',
    apply: 'serve',
    configureServer(server) {
      for (const [route, def] of Object.entries(FICHIERS_MONDE)) {
        const file = path.resolve(def.fichier);
        server.middlewares.use(route, (req, res) => {
          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : def.vide);
            return;
          }
          if (req.method !== 'POST') {
            res.statusCode = 405;
            res.end();
            return;
          }
          const chunks = [];
          req.on('data', (c) => chunks.push(c));
          req.on('end', () => {
            try {
              const lire = () => JSON.parse(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : def.vide);
              fs.writeFileSync(file, def.ecrire(JSON.parse(Buffer.concat(chunks).toString()), lire));
              // fichier ignoré par la surveillance : sans cela, un rechargement relirait l'ancienne version gardée par
              // Vite (terrain.json est importé par le jeu et par le Worker de génération)
              for (const m of server.moduleGraph.getModulesByFile(file) || []) server.moduleGraph.invalidateModule(m);
              res.end('ok');
            } catch (e) {
              res.statusCode = 400;
              res.end(String(e.message));
            }
          });
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [capturePlugin(), bancPlugin(), catalogueNotesPlugin(), productionPlugin(), mondePlugin()],
  // IPv4 explicite : « localhost » et 127.0.0.1 fonctionnent dans tous les navigateurs ;
  // les notes du catalogue s'écrivent sans recharger la page
  server: { host: '127.0.0.1', port: 5173, strictPort: true, watch: { ignored: ['**/catalogue/notes.json', '**/production/journal.jsonl', '**/production/.journal.lock', '**/src/world/poses.json', '**/src/world/chemins.json', '**/src/world/bourgs.json', '**/src/world/ciel.json', '**/src/world/terrain.json'] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    // pages : le jeu, le catalogue des modèles et le tableau de bord
    rollupOptions: { input: { main: path.resolve('index.html'), catalogue: path.resolve('catalogue.html'), dashboard: path.resolve('dashboard.html') } },
  },
  // l'ancienne version (archive/) n'est plus testée
  test: { include: ['tests/**/*.test.js'] },
});
