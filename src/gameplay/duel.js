// Le duel contre le guerrier buffle, une image à la fois : ses coups et leurs suites sur le joueur, le verrouillage, ce que la caméra
// doit garder à l'image. Partagé par le jeu (app/Game.js) et l'arène d'essai (essais/arene/main.js) : ce qui se règle dans l'une vaut
// dans l'autre. g : { player, buffle, combat, verrou, effetsBuffle, locoFx, vie, rig, cameraCoups, portrait… }
import { menaceDe } from '../entities/buffle/gestes.js';
import { etatVisible, forceDuCoup, renverse, repousser } from '../entities/combat/adversaire.js';
import { flammeDesYeux } from './cameraCoups.js';
import { Moments } from './moments.js';

// vitesse du monde pendant le duel ; brut : temps vrai (s). L'arrêt du choc se compte en temps vrai : le ralenti attend qu'il finisse,
// sinon il l'étirerait et casserait l'élan des coups
export function rythmeDuel(g, brut) {
  if (g.player?.motor?.gel > 1e-3) return 1;
  return (g.effetsBuffle?.rythme(brut) ?? 1) * (g.portrait?.rythme(brut) ?? 1);
}

export function majDuel(g, dt) {
  const b = g.buffle;
  if (!b?.cerveau) return; // pas encore posé à son camp
  const P = g.player;
  const garde = P.loco.state === 'GUARD' ? { cap: P.facing } : null;
  const M = (g.moments ||= new Moments(g));
  b.dessous = P.motor.state === 'PASSE' || (P.motor.state === 'EXPLOIT' && P.motor.figure !== 1) || P.motor.state === 'PRIS'; // il lui passe dessous ou dessus, ou pend à sa main
  b.update(P.pos, dt, g.touchable(), garde, etatVisible(P.motor.state), P.invincible);
  for (const e of b.evenements.splice(0)) {
    if (e.type === 'touche') {
      if (e.prise && M.attraper()) {
        // pris par les chevilles : la suite est dans moments.js
      } else if (renverse(P.motor, e)) {
        if (!P.projeter(e.dirX, e.dirZ, e.vol, e.envol)) continue;
        // coup moyen : il tombe et se relève vite ; coup lourd : longtemps au sol
        if (!e.lourd) P.motor.projete = 0;
        g.vie?.projete(e.y, e.degats);
      } else {
        if (!P.toucher(e.dirX, e.dirZ, forceDuCoup(e))) continue;
        g.vie?.blesser(e.degats);
      }
    } else if (e.type === 'pare') repousser(P.motor, e.dirX, e.dirZ);
    else if (e.type === 'croise') M.final();
    else if (e.type === 'mort') g.combat.cibles.delete(b.cible);
    else if (e.type === 'revient') g.combat.cibles.add(b.cible);
    g.locoFx.buffle(e);
    g.effetsBuffle.evenement(e);
  }
  g.verrou.update(P, b, dt, g.peutCombattre() && !g.ui.panelOpen);
  g.verrou.menace = b.cerveau.etat === 'geste' ? menaceDe(b.cerveau.geste) : 0;
  g.verrou.touche = g.pad?.recent ? (g.pad.isPlayStation ? '△' : 'Y') : 'B';
  M.update(dt);
  // en combat, la caméra le garde à l'image, plus bas et plus près (sauf en vol ou en mer)
  const d = Math.hypot(b.x - P.pos.x, b.z - P.pos.z);
  const fin = b.cerveau.etat === 'mort' && b.cerveau.mortT < 2.4;
  if ((b.enCombat || fin) && d < 20 && !g.airRide?.riding && !g.sailing?.aboard) {
    const D = (g._duel ||= { x: 0, y: 0, z: 0, d: 0, tourne: true });
    Object.assign(D, { x: b.x, y: b.y, z: b.z, d, tourne: g.state.settings.motion?.shake !== false && !g.verrou.lache, ferme: g.verrou.ferme, cine: g.effetsBuffle.cine });
    g.rig.duel = D;
  }
  g.effetsBuffle.update(dt);
}

// avant la caméra de l'image ; brut : temps vrai (s)
export function cameraDuel(g, brut) {
  if (!g.buffle?.cerveau) return;
  const J = g.cameraCoups;
  const pris = !!g.verrou.pris;
  g.rig.jeu = J.update(Math.min(0.1, brut), g.player.motor, g.buffle.cerveau.geste, pris && g.locoFx?.shakeOn !== false && g.rig.libreT > 0.35, g.verrou.d);
  g.character.visage?.yeux?.flamber(flammeDesYeux(pris && g.buffle.cerveau.etat !== 'mort', J.depuis < 3 ? J.serie : 0, g.portrait.actif));
  if (g.rig.jeu) g.pipeline.secousse = (g.pipeline.secousse ?? 1) * J.nette;
}
