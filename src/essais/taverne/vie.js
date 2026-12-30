// Les habitants de la taverne : ceux du bar d'essai (../bar/vie.js), chacun avec son scénario, aux places de plan.js. Les tables, les chaises et le
// comptoir sont ici ceux de la photo : ceux que le bar dessine sont retirés. Seul le serveur a un trajet à lui, son comptoir étant tourné
// d'un quart de tour.
import './plan.js';
import * as THREE from 'three';
import { Vie } from '../bar/vie.js';
import { saluer } from '../bar/fete.js';
import { BUFFET, COMPTOIR, SERVEUR, TABOURETS } from '../bar/mobilier.js';
import { S, SOL } from './plan.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DEJA = new Set(['tabourets', 'tables', 'tables hautes', 'chaises']); // meubles que la salle a déjà
const _q = V();

// prend un verre à l'arrière-bar, le pose devant un client, essuie le comptoir, reprend le verre vidé et le range
function* serveur(p) {
  const { vie } = p;
  const haut = SOL + COMPTOIR.h;
  const devant = () => p.m.monde(-0.2, 1.12, 0.34); // il porte le verre devant lui en marchant
  const porter = function* (geste) {
    for (let r = geste.next(); !r.done; r = geste.next(yield)) p.g.droite = { p: devant(), ferme: true };
  };
  const essuyer = function* (x, s) {
    yield* p.aller(x + 0.2, SERVEUR.comptoir);
    yield* p.faire_face(0);
    p.chiffon.scale.set(0.09, 0.014, 0.07);
    for (let t = 0; t < s;) {
      t += yield;
      const c = V(x + 0.14 * Math.sin(t * 2.1), haut + 0.03, COMPTOIR.z0 + 0.2 + 0.07 * Math.sin(t * 4.2));
      p.g.droite = { p: c, ferme: t > 0.5 };
      p.chiffon.position.copy(p.m.mainMonde(-1, _q)).setY(haut + 0.012);
      p.g.vise = vie.joueurAuBar() ?? (Math.sin(t * 0.9) > 0.3 ? vie.bar[vie.tour].m.teteMonde() : c);
    }
    p.g.droite = null;
    p.chiffon.scale.setScalar(0.0001);
  };
  yield* p.attendre(1);
  for (;;) {
    const c = vie.bar[vie.tour];
    const { x } = c.m.pos;
    // il se place pour que sa main droite tombe sur le verre
    const [xBuffet, xComptoir] = [x - 0.04, x + 0.33];
    const range = V(x + 0.13, SOL + BUFFET.h, BUFFET.z1 - 0.13);
    const place = V(x + 0.13, haut, COMPTOIR.z1 - 0.36);
    p.g.vise = null;
    yield* p.aller(xBuffet, SERVEUR.buffet);
    yield* p.faire_face(Math.PI);
    p.g.vise = range;
    yield* p.prendre(c.sonVerre);
    yield* p.main(devant, 0.5, 0);
    p.g.vise = null;
    yield* porter(p.aller(xComptoir, SERVEUR.comptoir));
    yield* porter(p.faire_face(0));
    p.g.vise = c.m.teteMonde();
    yield* p.deposer(place);
    c.servi = true;
    c.gorgees = 0;
    yield* p.attendre(0.8);
    yield* essuyer(x + (vie.tour ? -0.45 : -0.15), 6);
    // le client boit trois gorgées ; le serveur attend, puis débarrasse
    for (let t = 0; t < 45 && c.gorgees < 3;) {
      t += yield;
      p.g.vise = vie.joueurAuBar() ?? c.m.teteMonde();
      p.parler(Math.sin(t * 0.8) > 0.2);
    }
    p.parler(false);
    while (c.occupe) yield;
    c.servi = false;
    yield* p.aller(xComptoir, SERVEUR.comptoir);
    yield* p.faire_face(0);
    p.g.vise = place;
    yield* p.prendre(c.sonVerre);
    yield* p.main(devant, 0.5, 0);
    p.g.vise = null;
    yield* porter(p.aller(xBuffet, SERVEUR.buffet));
    yield* porter(p.faire_face(Math.PI));
    p.g.vise = range;
    yield* p.deposer(range);
    vie.tour = 1 - vie.tour;
  }
}

export class VieTaverne extends Vie {
  // objets : ceux de Blender pour le bar (../bar/objets.js) : pintes, échecs, cible, tabourets bas ; sans eux, des formes simples
  constructor(scene, corps, objets = null) {
    const groupe = new THREE.Group();
    groupe.name = 'habitants';
    super(groupe, corps, objets);
    this.groupe = groupe;
    for (const o of [...groupe.children]) if (DEJA.has(o.name) || o.name.startsWith('mobilier-')) groupe.remove(o);
    const places = TABOURETS.filter((t) => t.client);
    this.bar.forEach((p, i) => {
      p.m.pos.set(places[i].x, SOL + 0.02, places[i].z);
      p.m.cap = Math.PI;
      p.sonVerre.position.set(places[i].x + 0.13, SOL + BUFFET.h, BUFFET.z1 - 0.13);
    });
    const s = this.serveur;
    s.m.pos.set(places[0].x + 0.5, SOL, SERVEUR.comptoir);
    s.m.cap = 0;
    s.scenario = serveur(s);
    s.scenario.next();
    this.update(0, null);
    scene.add(groupe);
  }

  // le joueur accoudé au comptoir : sa tête, sinon null
  joueurAuBar() {
    const J = this.joueur;
    return J && Math.abs(J.y - SOL) < 0.6 && J.z < COMPTOIR.z1 + 1.4 && J.z > COMPTOIR.z1 && J.x > COMPTOIR.x0 - 0.5 && J.x < COMPTOIR.x1 + 0.5 ? V(J.x, J.y + 1.35, J.z) : null;
  }

  // le joueur passe la porte : on se retourne, on lui fait signe
  entree(dt) {
    const J = this.joueur;
    const dedans = !!J && Math.abs(J.y - SOL) < 0.6 && J.z < S.z1 - 0.9;
    if (dedans && !this.dedans) {
      this.accueil = 3;
      for (const p of [...this.bar, ...this.tables.flatMap((t) => (t.ronde ? [] : t.gens))]) p.jouer(saluer(p));
    }
    if (dedans || !J || J.z > S.z1 + 0.3) this.dedans = dedans; // le seuil ne compte pas deux fois
    this.accueil = Math.max(0, this.accueil - dt);
  }
}
