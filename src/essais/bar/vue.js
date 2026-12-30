// La vraie caméra du jeu (CameraRig) dans la structure d'essai : elle suit le joueur comme dehors, et prend l'angle et le recul
// d'intérieur de VueInterieure (batisse.js). Rend la fonction à appeler à chaque image, après Player.update.
import { groundAt } from '../../world/navigation.js';
import { VueInterieure } from './batisse.js';

export function brancherVue(rig, batisse) {
  const V = new VueInterieure(batisse);
  // une « salle » (CameraRig.salle) qui sait elle-même où sont ses murs
  const salle = { angle: (yaw, pitch) => V.angle(rig.focus, yaw, pitch) };
  rig.distSalle = (s, yaw, pitch) => V.distance(yaw, pitch);
  // au ras du sol, la caméra ne passe jamais sous le plancher où se tient le joueur (bord de la mezzanine)
  rig.groundFn = (x, z) => Math.max(V.pieds.y, groundAt(x, z, V.pieds.y).y);
  rig.salleK = 1;
  return (joueur, dt) => {
    const P = joueur.pos;
    V.pieds.x = P.x;
    V.pieds.y = P.y;
    V.pieds.z = P.z;
    V.dt = dt;
    V.voulu = rig.cur.distance;
    rig.target.set(P.x, P.y + 0.3, P.z);
    rig.salle = salle;
    rig.update(dt);
    // plan proche court : contre un mur, le bord de l'image ne doit pas passer au travers
    const c = rig.camera;
    if (c.near !== 0.08) {
      c.near = 0.08;
      c.updateProjectionMatrix();
    }
    if (joueur.character?.root) joueur.character.root.visible = !V.dansLeCorps(c.position);
    return V;
  };
}
