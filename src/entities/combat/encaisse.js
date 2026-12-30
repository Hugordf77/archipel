// Le corps d'un ennemi qui reçoit un coup, pour tout ennemi animé par le calcul : des ressorts que chaque coup lance, ajoutés à la
// pose du moment. Le buste part dans le sens de la lame, la tête suit avec un temps de retard et fouette, les genoux cèdent, puis
// tout revient en dépassant un peu. Deux coups de suite s'ajoutent. Sans THREE ; même résultat à toute cadence d'affichage.
// Repère de l'ennemi : +Z devant lui, +X à sa gauche.

// w : raideur (rad/s) ; z : amortissement (1 : aucun rebond) ; max : amplitude admise
const RESSORTS = {
  penche: { w: 13, z: 0.42, max: 0.5 }, // buste, + vers l'avant (rad)
  vrille: { w: 13, z: 0.4, max: 0.6 }, // buste, + vers sa gauche
  roule: { w: 12, z: 0.42, max: 0.3 },
  plie: { w: 11, z: 0.55, max: 0.34 }, // les genoux cèdent (m)
  recul: { w: 10, z: 0.6, max: 0.26 }, // le bassin est chassé (m, + vers l'avant)
  bras: { w: 9, z: 0.5, max: 1 }, // le bras libre s'envole (0 à 1)
  teteP: { w: 8.5, z: 0.3, max: 0.8 }, // tête : plus lente que le buste, elle fouette
  teteL: { w: 8.5, z: 0.3, max: 0.8 },
  teteR: { w: 8.5, z: 0.32, max: 0.45 },
};
const NOMS = Object.keys(RESSORTS);
const PAS = 1 / 240;
const borne = (v, m) => Math.min(m, Math.max(-m, v));

export class Encaisse {
  constructor() {
    this.x = Object.fromEntries(NOMS.map((n) => [n, 0]));
    this.v = Object.fromEntries(NOMS.map((n) => [n, 0]));
    this.reste = 0;
    this.calme = true;
  }

  vider() {
    for (const n of NOMS) this.x[n] = this.v[n] = 0;
    this.calme = true;
  }

  /** force : 0 à 1,3 ; cote : vers sa gauche (−1 à 1) ; avant : vers l'avant (−1 : repoussé) ; haut : part du coup qui tombe d'en haut */
  frapper(force, cote, avant, haut = 0) {
    const lance = (n, amplitude) => {
      const R = RESSORTS[n];
      // vitesse qui mène le ressort à cette amplitude
      this.v[n] += (amplitude * R.w) / (1 - 0.72 * R.z);
    };
    const p = force * (0.55 * avant * (1 - haut) + 0.44 * haut);
    lance('penche', p);
    lance('vrille', force * 0.56 * cote);
    lance('roule', force * -0.24 * cote);
    lance('plie', force * (0.13 + 0.17 * haut));
    lance('recul', force * 0.2 * avant);
    lance('bras', force * 0.9);
    lance('teteP', p * 1.9);
    lance('teteL', force * 0.85 * cote);
    lance('teteR', force * -0.4 * cote);
    this.calme = false;
  }

  avancer(dt) {
    if (this.calme) return;
    let somme = 0;
    for (this.reste += dt; this.reste >= PAS; this.reste -= PAS) {
      for (const n of NOMS) {
        const R = RESSORTS[n];
        this.v[n] += (-R.w * R.w * this.x[n] - 2 * R.z * R.w * this.v[n]) * PAS;
        const x = this.x[n] + this.v[n] * PAS;
        this.x[n] = borne(x, R.max);
        if (x !== this.x[n]) this.v[n] *= 0.6; // au bout de sa course : il bute, sans à-coup
      }
    }
    for (const n of NOMS) somme += Math.abs(this.x[n]) + Math.abs(this.v[n]) * 0.05;
    if (somme < 1e-3) this.vider();
  }
}
