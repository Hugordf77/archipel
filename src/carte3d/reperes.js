// Carte 3D (M) : repères en surimpression (noms des zones, îles, lieux, ville et port, bateau, épingles, traces de
// trésor, joueur), projetés à chaque image depuis le monde. Leur taille ne dépend pas de l'altitude ; quand deux
// repères se chevauchent, celui de plus haute priorité reste.
import * as THREE from 'three';
import { ORIGIN } from '../core/globals.js';
import { ILES } from '../world/islands/regions.js';
import { ZONES } from '../world/archipel.js';
import { isRevealed } from '../world/fog.js';
import { VILLE, PORT } from '../world/depart.js';
import { rotationCap } from '../ui/minimap.js';

const el = (cls, texte = '') => {
  const d = document.createElement('div');
  d.className = cls;
  if (texte) d.textContent = texte;
  return d;
};

const FLECHE = '<svg viewBox="-12 -14 24 28" width="26" height="30"><path d="M0 -12 L9 10 L0 5 L-9 10 Z" fill="#f6d78a" stroke="#3d3049" stroke-width="2.2" stroke-linejoin="round"/></svg>';

export class Reperes {
  constructor(parent) {
    this.root = el('carte3d-reperes');
    parent.appendChild(this.root);
    this.liste = [];
    this._v = new THREE.Vector3();
    this._w = new THREE.Vector3();
    this.joueur = el('carte3d-joueur');
    this.joueur.innerHTML = FLECHE;
    this.root.appendChild(this.joueur);
    this.tHauteurs = 0;
  }

  // liste des repères d'après l'état de la partie (à l'ouverture et après une épingle)
  construire(game, sol) {
    for (const r of this.liste) r.node.remove();
    this.liste = [];
    const ex = game.state.explorer;
    const add = (x, z, texte, genre, prio, pale = false) => {
      const node = el(`carte3d-repere ${genre}${pale ? ' pale' : ''}`);
      if (texte) node.appendChild(el('nom', texte));
      this.root.appendChild(node);
      this.liste.push({ x, z, y: Math.max(0, sol(x, z)), genre, prio, node, w: 0, h: 0 });
    };
    // zones : toujours, pâles tant qu'on n'y est pas allé
    const zonesVues = new Set(Object.keys(ex.islands).map((id) => ILES.find((d) => d.id === id)?.zone));
    for (const zn of ZONES) add(zn.lx, zn.lz, zn.name, 'zone', 2, !(zonesVues.has(zn.id) || isRevealed(ex.fog, zn.lx, zn.lz)));
    // îles connues dont le nom diffère de celui de leur zone
    for (const d of ILES) {
      if (!ex.islands[d.id] || d.ilot) continue;
      const zname = ZONES.find((zn) => zn.id === d.zone)?.name;
      if (d.name !== zname) add(d.x, d.z, d.name, 'ile', 3);
    }
    add(VILLE.x, VILLE.z, VILLE.nom, 'ville', 1);
    add(PORT.x, PORT.z, 'Le port', 'ville', 4);
    for (const p of Object.values(ex.pois || {})) add(p.x, p.z, p.name, p.type === 'village' ? 'village' : 'lieu', 5);
    for (const t of ex.treasures || []) if (!t.found) add(t.x, t.z, '', 'tresor', 0);
    for (const p of ex.pins) add(p.x, p.z, '', 'epingle', 0);
    if (!game.sailing?.aboard && game.state.boat) add(game.state.boat.x, game.state.boat.z, 'Ton bateau', 'bateau', 1);
    this.liste.sort((a, b) => a.prio - b.prio);
  }

  // à chaque image ; la hauteur des repères est relue de temps en temps (le relief proche arrive après l'ouverture)
  update(dt, game, camera, sol) {
    const W = window.innerWidth;
    const H = window.innerHeight;
    this.tHauteurs -= dt;
    if (this.tHauteurs <= 0) {
      this.tHauteurs = 1;
      for (const r of this.liste) r.y = Math.max(0, sol(r.x, r.z));
      // titre et aide de la carte : aucun nom dessous (boîtes relues ici, pas à chaque image)
      this.reserves = [...(this.root.parentElement?.querySelectorAll('.carte3d-titre, .carte3d-aide') || [])].map((el) => {
        const b = el.getBoundingClientRect();
        return [b.left - 6, b.top - 4, b.right + 6, b.bottom + 4];
      });
    }
    const pris = [...(this.reserves || [])];
    const libre = (x0, y0, x1, y1) => {
      for (const b of pris) if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false;
      return true;
    };
    // joueur d'abord : il ne s'efface jamais
    const P = game.player.pos;
    const v = this.projeter(camera, P.x, P.y + 1, P.z, W, H);
    if (v) {
      const vx = v.x;
      const vy = v.y;
      const cap = game.sailing?.aboard ? game.sailing.heading : game.player.facing;
      // direction du cap à l'écran : on projette un point 30 m plus loin
      const w = this.projeter(camera, P.x + Math.sin(cap) * 30, P.y + 1, P.z + Math.cos(cap) * 30, W, H, this._w);
      const ang = w ? Math.atan2(w.x - vx, -(w.y - vy)) : rotationCap(cap);
      this.joueur.style.display = '';
      this.joueur.style.transform = `translate(${vx}px, ${vy}px) translate(-50%, -50%) rotate(${ang}rad)`;
      pris.push([vx - 16, vy - 16, vx + 16, vy + 16]);
    } else this.joueur.style.display = 'none';
    for (const r of this.liste) {
      const p = this.projeter(camera, r.x, r.y + 2, r.z, W, H);
      if (!p || p.x < -80 || p.y < -40 || p.x > W + 80 || p.y > H + 40) {
        r.node.style.display = 'none';
        continue;
      }
      if (!r.w) {
        r.node.style.display = '';
        r.w = r.node.offsetWidth || 12;
        r.h = r.node.offsetHeight || 12;
      }
      const x0 = p.x - r.w / 2;
      const y0 = p.y - r.h / 2;
      // épingles et trésors restent toujours (petits) ; le reste s'efface s'il chevauche
      if (r.prio > 0 && !libre(x0, y0, x0 + r.w, y0 + r.h)) {
        r.node.style.display = 'none';
        continue;
      }
      pris.push([x0, y0, x0 + r.w, y0 + r.h]);
      r.node.style.display = '';
      r.node.style.transform = `translate(${x0}px, ${y0}px)`;
    }
  }

  projeter(camera, x, y, z, W, H, out = this._v) {
    out.set(x - ORIGIN.x, y, z - ORIGIN.z).project(camera);
    if (out.z <= -1 || out.z >= 1) return null;
    out.x = (out.x * 0.5 + 0.5) * W;
    out.y = (-out.y * 0.5 + 0.5) * H;
    return out;
  }

  dispose() {
    this.root.remove();
  }
}
