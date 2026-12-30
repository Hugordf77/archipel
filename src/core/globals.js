import * as THREE from 'three';

// Origine flottante : coordonnées absolues du point (0, 0, 0) de la scène.
// Tout le contenu du monde vit dans un groupe décalé de -ORIGIN ; la caméra,
// le ciel et l'océan restent en coordonnées locales (petites, donc précises).
export const ORIGIN = new THREE.Vector3();

// Uniformes globaux partagés par référence entre tous les matériaux :
// modifier U.uTime.value met à jour tous les shaders d'un coup.
// force du soleil et du ciel à l'heure qu'il est (world/env/daycycle.js → Pipeline.appliqueLumiere, réaliste)
export const HEURE = { soleil: 1, ciel: 1 };

export const U = {
  uTime: { value: 0 },
  // lumière / palette (mis à jour par le cycle jour-nuit)
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, -0.4).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.97, 0.88) },
  uSkyAmbient: { value: new THREE.Color(0.75, 0.85, 0.95) },
  uGroundAmbient: { value: new THREE.Color(0.85, 0.8, 0.7) },
  uShadowTint: { value: new THREE.Color(0.55, 0.55, 0.85) },
  uRimColor: { value: new THREE.Color(1, 0.9, 0.7) },
  uFogColor: { value: new THREE.Color(0.85, 0.93, 0.95) },
  uFogRange: { value: new THREE.Vector2(170, 5200) },
  uBands: { value: new THREE.Vector3(0.36, 0.55, 0.74) },
  uNight: { value: 0 },
  uSnow: { value: 0 },
  // neige réellement tombée (weather.js), sans la neige de saison : la seule que reçoit l'herbe (matHerbe, chunks.js)
  uNeigeTombee: { value: 0 },
  uWet: { value: 0 },
  uLanternPos: { value: Array.from({ length: 10 }, () => new THREE.Vector3(0, -999, 0)) },
  uLanternColor: { value: new THREE.Color(1.0, 0.72, 0.38) },
  // lot « lumière » (0 à 1, posés à chaque image par Pipeline selon settings et QUALITY)
  uRelief: { value: 0 },
  uBounce: { value: 0 },
  uBounceColor: { value: new THREE.Color(0.66, 0.87, 0.68) },
  // couleur du sol sous l'herbe : celle du tapis du biome sous le joueur (paletteHerbe.sol ; au départ, prairie),
  // sans les pavés de la ville ni la mer que uBounceColor y mêle
  uSolHerbe: { value: new THREE.Color(0.44, 0.617, 0.27) },
  uRimBoost: { value: 0 },
  uAerial: { value: 0 },
  // part d'automne des feuillus des îles (0 à 1, FAMILLE de chunks.js ; réglé par la saison, Game)
  uAutomne: { value: 1 },
  // éclairs rouges de la tornade (world/env/tornade.js) : éclat (0 à 1) et point d'où part la lumière (scène)
  uEclair: { value: 0 },
  uEclairPos: { value: new THREE.Vector3(0, -9999, 0) },
  // lueur d'un coup d'épée (gameplay/effetsCoup.js) : place (scène) et portée (m), couleur × force (0 : éteinte)
  uCoup: { value: new THREE.Vector4(0, -9999, 0, 1) },
  uCoupCol: { value: new THREE.Vector3() },
  // étalonnage par heure (cycle jour-nuit) : ombres, hautes lumières, plancher teinté,
  // contraste (x) et saturation (y)
  uGradeLow: { value: new THREE.Color(1, 1, 1) },
  uGradeHigh: { value: new THREE.Color(1, 1, 1) },
  uGradeLift: { value: new THREE.Color(0.06, 0.05, 0.1) },
  uGradeCS: { value: new THREE.Vector2(1, 1) },
  // repère lointain gardé net et clair : château du Sommet et sa montagne (world/env/chateau.js) ; centre (scène), rayon
  // (m, 0 : aucun). Moins de voile d'air (shaders/chunks.js, applyFog), pas de flou du lointain (flouLointain.js)
  uRepere: { value: new THREE.Vector4(0, 0, 0, 0) },
  uRepere2: { value: new THREE.Vector4(0, 0, 0, 0) }, // second repère net (sans flou seulement) : la capitale céleste (world/ciel/capitale)
  // monde courbé
  uCurveOrigin: { value: new THREE.Vector3() },
  uCurveDir: { value: new THREE.Vector2(0, -1) },
  uCurvature: { value: 0.000002 },
  uCurveSide: { value: 0.2 },
  // décalage absolu de l'origine (les bruits peints restent continus au recentrage)
  uWorldOffset: { value: ORIGIN },
  // vent
  uWindDir: { value: new THREE.Vector2(0.8, 0.35).normalize() },
  uWindStrength: { value: 1 },
  // herbe en tapis autour du joueur (herbe/HerbeSystem.js) : centre x, z (scène), portée (m), 1 si elle est dessinée ;
  // le sol s'assombrit dessous, comme sous un vrai pré
  uTapis: { value: new THREE.Vector4(0, 0, 60, 0) },
  uFleurs: { value: 1 }, // nappes de fleurs blanches (Pipeline, réglage fleurs)
  // ombres
  uShadowMap: { value: null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
  uShadowTexel: { value: new THREE.Vector2(1 / 2048, 1 / 2048) },
  // ombres des nuages au sol (world/env/ombresNuages.js) : décalage x, z du motif (m), seuil, force (0 : aucune) ; et
  // glissement par mètre de hauteur, le long du soleil
  uNuageSol: { value: new THREE.Vector4(0, 0, 0.55, 0) },
  uNuagePente: { value: new THREE.Vector2() },
  // lumière détaillée du joueur (toonFrag, CHARACTER) : 0 = éclairage toon seul, 1 = complet
  uJoueur: { value: 1 },
  // peau, lèvres et yeux du joueur de près, en réaliste (shaders/peau.js) : 0 = version d'avant, 1 = complète (réglage visage)
  uVisageFin: { value: 1 },
  // seconde carte d'ombre, large et moins fine : prend le relais au-delà de la première (Pipeline, SunShadow)
  uShadowMap2: { value: null },
  uShadowMatrix2: { value: new THREE.Matrix4() },
  uShadowTexel2: { value: new THREE.Vector2(1 / 2048, 1 / 2048) },
  // joueur (pour plier l'herbe)
  uPlayerPos: { value: new THREE.Vector3(0, -99, 0) },
  // fenêtre de hauteurs des îles générées autour du joueur (eau turquoise, écume)
  uDepthTex: { value: null },
  uDepthBounds: { value: new THREE.Vector4(1e7, 1e7, 1, 1) },
  // ciel
  uSkyTop: { value: new THREE.Color(0.5, 0.75, 0.95) },
  uSkyHorizon: { value: new THREE.Color(0.9, 0.95, 0.95) },
  uSunGlow: { value: new THREE.Color(1, 0.9, 0.7) },
  uStars: { value: 0 },
  uMoonDir: { value: new THREE.Vector3(-0.4, 0.6, -0.6).normalize() },
  uSunSkyDir: { value: new THREE.Vector3(0, 1, 0) },
  uHorizonDip: { value: 0.3 },
  // temps de dérive des nuages (s ; world/env/nuages.js)
  uCloudRot: { value: 0 },
  // lot « ciel » (0 à 1, posés à chaque image par Pipeline) : voûte (voie lactée, étoiles), vie
  // (scintillement, étoiles filantes, étoile du berger), netteté (étoiles gardées nettes après la peinture)
  uVoute: { value: 0 },
  uVie: { value: 0 },
  uNettete: { value: 0 },
  // aurores boréales (world/env/nuitCeleste.js) : réglage (0 ou 1, Pipeline), force du moment, carte du ciel
  uAurores: { value: 0 },
  uAurore: { value: 0 },
  uAurTex: { value: null },
  // étoile du berger : direction en espace ciel, intensité (daycycle.js)
  uBerger: { value: new THREE.Vector4(0, 1, 0, 0) },
  uCloudLit: { value: new THREE.Color(1, 1, 1) },
  uCloudShade: { value: new THREE.Color(0.75, 0.75, 0.9) },
  // eau
  uWaterShallow: { value: new THREE.Color(0.55, 0.9, 0.85) },
  uWaterDeep: { value: new THREE.Color(0.2, 0.55, 0.75) },
  uSandColor: { value: new THREE.Color(0.95, 0.88, 0.7) },
  uRain: { value: 0 },
  // STYLE DE RENDU (Pipeline.settings.style, posés à chaque image par Pipeline.appliqueStyle) :
  // uStyle 0 = peint (couleurs en espace d'affichage, bornées à 1), 1 = réaliste (lumière linéaire, HDR,
  // tonemapping dans la composition). Réaliste : intensités du soleil (ou de la lune), de la lumière du
  // ciel et des lueurs ; gain des couleurs peintes passées telles quelles en HDR (ciel, eau, nuages :
  // versHDR, chunks.js) ; rugosité par défaut (un matériau la remplace par son uniforme ou matRough)
  uStyle: { value: 0 },
  // matières réalistes des bâtiments (photos CC0, shaders/materials.js MATIERES) : 0 = coupées, 1 = pleines
  uMatieres: { value: 1 },
  uSunI: { value: 1.0 },
  uSkyI: { value: 0.28 },
  uSolI: { value: 0.28 },
  // altitude du sol autour du joueur (posée par Pipeline) : le rebond du sol faiblit avec la hauteur
  uSolRef: { value: 0 },
  // brume posée au sol (applyFog) : décalage x, z du motif et force (Pipeline)
  uNappe: { value: new THREE.Vector3(0, 0, 0) },
  uHdrCiel: { value: 1.55 },
  uAlbedoReel: { value: new THREE.Vector3(1, 0, 1) },
  uEmisI: { value: 2 },
  uRough: { value: 0.8 },
};

// Identifiants d'objets pour les contours (1..250 encodés en 0..1).
let idCounter = 7;
export function nextId() {
  idCounter = (idCounter * 37 + 11) % 251;
  if (idCounter === 0) idCounter = 1;
  return idCounter / 255;
}

// Identifiants réservés au joueur (jamais produits par nextId, qui s'arrête à 250) :
// la composition s'en sert pour garder le personnage net et l'encrer un peu plus
// fort. Les grandes masses ont chacune leur id pour que l'encre ne trace que
// leurs frontières (corps, cheveux, tête, membres). Le cinquième, trim (255/255, la valeur la plus haute
// du canal 8 bits, qu'aucun autre objet n'écrit), sert aux garnitures qui en recouvrent d'autres (bavette,
// revers, semelles) : la composition le traite comme les quatre autres (seuil uCharId − 0,002).
export const CHAR_IDS = { body: 251 / 255, hair: 252 / 255, head: 253 / 255, limb: 254 / 255, trim: 255 / 255 };
export const CHAR_ID = CHAR_IDS.body;

export const LAYER_SHADOW = 1;
export const LAYER_OVERLAY = 2;
