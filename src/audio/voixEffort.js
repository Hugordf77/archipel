// Cris de combat du garçon, synthétisés (pur : ni Web Audio ni DOM, aucun enregistrement).
// Source et filtre, comme une vraie voix, mais une voix CRIÉE : les cordes vocales claquent (fermeture brusque, peu de
// temps ouvertes, donc un son cuivré), la hauteur bondit à l'attaque, tient en tremblant puis s'effondre quand l'air
// manque ; la gorge serrée racle (battement irrégulier et souffle déchiré par les cordes) ; la bouche grande ouverte
// remonte les résonances. Le cri finit par une expiration, jamais par une coupure.

const VOYELLES = {
  a: [1080, 1720, 3150, 3850, 5200],
  e: [860, 2200, 3250, 3950, 5300],
  i: [430, 2950, 3500, 4200, 5500],
};
const LARGEURS = [210, 180, 150, 190, 380]; // 3e et 4e serrées : l'éclat d'une voix qui porte

// de → vers : voyelles ; duree (s) ; h : souffle d'attaque (s) ; t : claquement de langue ; f : hauteur à l'attaque, au
// sommet, à la fin (Hz) ; rage : raclement de la gorge ; tenue : part du cri avant la retombée
export const CRIS = {
  hya: { de: 'i', vers: 'a', duree: 0.27, h: 0.03, t: 0, f: [330, 560, 300], rage: 0.5, tenue: 0.5, niveau: 0.85 },
  hah: { de: 'a', vers: 'a', duree: 0.23, h: 0.04, t: 0, f: [350, 520, 290], rage: 0.55, tenue: 0.45, niveau: 0.8 },
  tya: { de: 'i', vers: 'a', duree: 0.25, h: 0.018, t: 0.8, f: [370, 600, 320], rage: 0.5, tenue: 0.48, niveau: 0.85 },
  heh: { de: 'e', vers: 'e', duree: 0.22, h: 0.034, t: 0, f: [340, 540, 310], rage: 0.45, tenue: 0.45, niveau: 0.8 },
  hyaaa: { de: 'i', vers: 'a', duree: 0.6, h: 0.04, t: 0, f: [340, 640, 280], rage: 0.85, tenue: 0.6, niveau: 1 },
  haaa: { de: 'e', vers: 'a', duree: 0.54, h: 0.05, t: 0, f: [330, 600, 270], rage: 0.9, tenue: 0.58, niveau: 1 },
  tyaaa: { de: 'i', vers: 'a', duree: 0.62, h: 0.02, t: 1, f: [380, 670, 290], rage: 0.85, tenue: 0.6, niveau: 1 },
};
// cris possibles par coup d'épée : 1 à 3 secs, 4 (ample) et 5 (saut vertical) à pleine gorge
export const CRIS_DU_COUP = { 1: ['hah', 'hya', 'heh'], 2: ['heh', 'hah', 'tya'], 3: ['hya', 'tya', 'hah'], 4: ['hyaaa', 'haaa'], 5: ['tyaaa', 'hyaaa'] };

function hasard(graine) {
  let s = (graine * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const lisse = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

// demi-fréquence : filtre anti-repliement puis un échantillon sur deux
function moitie(x) {
  const N = 23;
  const h = Array.from({ length: N }, (_, i) => {
    const k = i - (N - 1) / 2;
    const sinc = k === 0 ? 0.45 : Math.sin(Math.PI * 0.45 * k) / (Math.PI * k);
    return sinc * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (N - 1)));
  });
  const y = new Float32Array(x.length >> 1);
  for (let i = 0; i < y.length; i++) {
    let s = 0;
    for (let j = 0; j < N; j++) s += h[j] * (x[2 * i - j] || 0);
    y[i] = s;
  }
  return y;
}

// Un cri : échantillons mono, crête à `niveau`. La graine change légèrement la voix.
export function crieEffort(nom = 'hya', graine = 1, frequence = 48000) {
  const C = CRIS[nom] || CRIS.hya;
  const r = hasard(graine * 13 + nom.length * 7 + nom.charCodeAt(0));
  const fe = frequence * 2; // les impulsions sont raides : calcul à double fréquence
  const n = Math.round((C.h + C.duree + 0.14) * fe);
  const x = new Float32Array(n);
  const ton = 0.97 + r() * 0.07;
  const de = VOYELLES[C.de];
  const vers = VOYELLES[C.vers];
  const y1 = [0, 0, 0, 0, 0];
  const y2 = [0, 0, 0, 0, 0];
  const A = [0, 0, 0, 0, 0];
  const B = [0, 0, 0, 0, 0];
  const K = [0, 0, 0, 0, 0];
  const montee = Math.min(0.075, C.duree * 0.3); // s : la voix bondit
  let phase = 0;
  let ecart = 1; // irrégularité de la période en cours
  let force = 1;
  let gorge = r() * 6.28; // battement des fausses cordes
  let derive = 0;
  let pente = 0;
  let clair = 0.5;
  let rose = 0;
  let voix = 0;
  let rage = 0;
  let f0 = C.f[0];
  for (let i = 0; i < n; i++) {
    const t = i / fe;
    const tv = t - C.h; // depuis le début de la voix
    const u = tv / C.duree;
    if (i % 32 === 0) {
      const bond = lisse(tv / montee);
      const chute = Math.max(0, Math.min(1, (u - C.tenue) / (1.05 - C.tenue))) ** 1.5;
      derive += (r() - 0.5) * 0.012 - derive * 0.03;
      // léger dépassement au sommet, tremblement de l'effort, puis l'effondrement
      const sommet = C.f[1] * (1 + 0.05 * Math.exp(-(((tv - montee) / 0.03) ** 2)) - 0.06 * Math.max(0, u));
      const tremble = 1 + derive + 0.012 * Math.sin(2 * Math.PI * 7.5 * tv) * bond;
      f0 = (C.f[0] + (sommet - C.f[0]) * bond + (C.f[2] - sommet) * chute) * ton * tremble;
      voix = lisse((tv + 0.008) / 0.014) * (1 - lisse((u - C.tenue) / (1.04 - C.tenue))) ** 0.8;
      rage = C.rage * bond * (0.55 + 0.45 * lisse(u * 2) + 0.6 * chute);
      clair = 0.34 + 0.42 * bond * (1 - chute); // cri à pleine force : son plus cuivré
      const glisse = lisse(tv / Math.max(0.07, C.duree * 0.28));
      for (let k = 0; k < 5; k++) {
        // la bouche s'ouvre en grand, puis se referme sur la fin
        const f = (de[k] + (vers[k] - de[k]) * glisse) * (k < 2 ? 1 + 0.05 * bond - 0.2 * chute : 1) * (1 + derive * 0.5);
        const w = LARGEURS[k] * (1 + 1.2 * (1 - voix));
        const c = -Math.exp((-2 * Math.PI * w) / fe);
        K[k] = c;
        B[k] = 2 * Math.exp((-Math.PI * w) / fe) * Math.cos((2 * Math.PI * f) / fe);
        A[k] = 1 - B[k] - c;
      }
    }
    phase += (f0 * ecart) / fe;
    gorge += (2 * Math.PI * 83) / fe;
    if (phase >= 1) {
      phase -= 1;
      ecart = 1 + (r() - 0.5) * (0.02 + 0.07 * rage);
      // gorge serrée : les périodes sont inégales, et un battement grave les module
      force = (1 - 0.42 * rage * (0.5 + 0.5 * Math.sin(gorge))) * (1 - 0.3 * rage * r());
    }
    // débit d'air (dérivée) : peu de temps ouvert, fermeture qui claque
    const p = phase / 0.42;
    const impulsion = p < 1 ? (2 * p - 3 * p * p) * force : 0;
    pente += (impulsion - pente) * clair;
    const blanc = r() * 2 - 1;
    rose += (blanc - rose) * 0.6;
    const air = lisse(t / 0.01) * (1 - lisse((u - 0.95) / (0.12 / C.duree)));
    const attaque = 1 - lisse((tv - 0.005) / 0.025);
    const fin = lisse((u - C.tenue - 0.1) / 0.3);
    // langue : bref éclat sec avant la voix
    const langue = C.t * Math.exp(-(((t - 0.006) / 0.004) ** 2)) * 1.4;
    const bruit = rose * (air * (0.1 + 0.42 * attaque + 0.34 * rage * (p < 1 ? 1 : 0.25) * voix + 0.16 * fin) + langue);
    let s = pente * voix + bruit;
    for (let k = 0; k < 5; k++) {
      const y = A[k] * s + B[k] * y1[k] + K[k] * y2[k];
      y2[k] = y1[k];
      y1[k] = y;
      s = y;
    }
    x[i] = s;
  }
  const y = moitie(x);
  // présence : un cri porte entre 2 et 5 kHz, on y remonte ce que la cascade de résonances affaiblit
  let passe = 0;
  const kp = 1 - Math.exp((-2 * Math.PI * 2600) / frequence);
  let crete = 0;
  for (let i = 0; i < y.length; i++) {
    passe += (y[i] - passe) * kp;
    y[i] += (y[i] - passe) * 1.5;
    crete = Math.max(crete, Math.abs(y[i]));
  }
  // voix forcée : crêtes écrasées (le cri reste plein du début à la fin), puis retrait du grondement sous 180 Hz
  let bas = 0;
  let max = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 180) / frequence);
  const fondu = Math.round(0.03 * frequence);
  for (let i = 0; i < y.length; i++) {
    const v = Math.tanh((y[i] / crete) * 2.1);
    bas += (v - bas) * k;
    y[i] = (v - bas) * Math.min(1, (y.length - 1 - i) / fondu);
    max = Math.max(max, Math.abs(y[i]));
  }
  for (let i = 0; i < y.length; i++) y[i] *= C.niveau / max;
  return y;
}
