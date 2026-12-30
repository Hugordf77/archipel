// Tête d'un ennemi, sans THREE : ce qu'il retient de son adversaire, et comment il choisit son prochain coup.
// Il ne connaît que ce qui se voit (l'état du corps d'en face), avec un temps de réaction humain ; jamais les touches.

const fond = (k, dt) => Math.exp(-dt / k);

export class Habitudes {
  // reaction (s) : ce qu'il voit lui arrive avec ce retard
  constructor({ reaction = 0.28 } = {}) {
    this.reaction = reaction;
    this.file = [];
    this.oublier();
  }

  oublier() {
    this.file.length = 0;
    this.temps = 0;
    this.etat = 'libre';
    this.garde = 0; // s de garde tenue, sans la baisser
    this.fuite = 0; // s passées à s'éloigner
    this.tot = 0; // 0 à 1 : il esquive bien avant le coup
    this.esquives = 0; // esquives récentes, qui s'oublient
  }

  // etat : libre, garde, esquive, frappe, air, terre ; avant (s) : temps avant que le coup en cours ne porte (null s'il n'y en a pas)
  voir(dt, etat, recul, avant) {
    this.temps += dt;
    const f = this.file;
    if (etat !== this.recu) {
      this.recu = etat;
      f.push({ t: this.temps + this.reaction, etat, avant });
    }
    while (f.length && f[0].t <= this.temps) {
      const e = f.shift();
      this.etat = e.etat;
      if (e.etat === 'esquive') {
        this.esquives++;
        // une bonne esquive part dans le dernier tiers de seconde
        if (e.avant != null) this.tot += ((e.avant > 0.32 ? 1 : 0) - this.tot) * 0.34;
      }
    }
    this.garde = this.etat === 'garde' ? this.garde + dt : 0;
    this.fuite = recul > 1.5 ? Math.min(3, this.fuite + dt) : Math.max(0, this.fuite - 2 * dt);
    this.esquives *= fond(6, dt);
  }
}

// tirage pondéré : liste de { poids } ; null si rien n'a de poids
export function tirer(liste, hasard) {
  let s = 0;
  for (const c of liste) s += Math.max(0, c.poids);
  if (!(s > 0)) return null;
  let u = hasard() * s;
  for (const c of liste) {
    u -= Math.max(0, c.poids);
    if (u < 0) return c;
  }
  return liste[liste.length - 1];
}

// suite de nombres reproductible (simulateur, tests)
export function graine(n) {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Un coup prêt à jouer : la fiche d'une technique, ses instants recalés. vite (≤ 1) : préparation raccourcie dans un
 * enchaînement ; retard (s) : l'élan est retenu à l'instant `tenu` de la fiche, puis repart ; fer, rend : durée du coup lui-même
 * et du retour, rapportée à la fiche ; lie : temps entre la fin d'un coup et le départ du suivant. Un geste plus court va plus vite : son pas aussi (presse), il couvre la même distance.
 */
export function preparer(nom, G, { vite = 1, retard = 0, fer = 1, rend = 1, lie = 1 } = {}) {
  const avant = G.actif ? G.actif[0] : 0;
  const tenu = G.tenu ?? Infinity;
  const apres = G.actif ? G.actif[1] : 0;
  const instant = (t) => Math.min(t, avant) * vite + Math.max(0, Math.min(t, apres) - avant) * fer + Math.max(0, t - Math.max(avant, apres)) * rend + (t > tenu ? retard : 0);
  const paire = (p) => p && [instant(p[0]), instant(p[1])];
  const zero = (t) => (t == null ? undefined : instant(t));
  return {
    nom, G, t: 0, instant, vite, retard, presse: G.actif ? 2 / (vite + fer) : 1 / rend,
    actif: paire(G.actif), vise: zero(G.vise) ?? 0, fin: instant(G.cles[G.cles.length - 1][0]),
    siffle: zero(G.siffle), sol: zero(G.sol), onde: zero(G.onde), saute: paire(G.saute), salto: paire(G.salto), sillage: paire(G.sillage), jongle: paire(G.jongle), gueule: paire(G.gueule), signe: zero(G.signe),
    moulins: (G.moulins || []).map(([x, y, n, axe]) => [instant(x), instant(y), n, axe]), orbite: paire(G.orbite), plante: paire(G.plante), lance: paire(G.lance), bloc: paire(G.bloc), libre: zero(G.libre) ?? Infinity,
    tirs: (G.tirs || []).map((q) => ({ ...q, t: instant(q.t), parti: false })),
    a: G.a == null ? undefined : G.actif ? instant(apres) + (instant(G.a) - instant(apres)) * lie : instant(G.a), aFeinte: zero(G.aFeinte),
    pas: (G.pas || []).map((p) => ({ ...p, t: paire(p.t), parti: false })),
    touche: false, branche: false,
  };
}
