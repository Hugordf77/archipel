import * as THREE from 'three';
import { U, HEURE, LAYER_SHADOW, CHAR_ID, ORIGIN } from '../core/globals.js';
import { Adaptation } from './adaptation.js';
import { APPAREIL } from '../core/appareil.js';
import { ordreOpaque } from './ordre.js';
import { majMatrices } from './matrices.js';
import { paperTexture } from './textures.js';
import {
  FS_VERT, TENSOR_FRAG, BLUR_FRAG, KUWAHARA_ANISO_FRAG, KUWAHARA_SIMPLE_FRAG, COMPOSITE_FRAG, ASTRE_FRAG,
  COMPOSITE_REEL_FRAG, HALO_PRE_FRAG, HALO_BAS_FRAG, HALO_HAUT_FRAG,
} from './shaders/post.js';
import { OCCLUSION_FRAG, OCCLUSION_FLOU_FRAG, LISSAGE_FRAG, NETTETE_FRAG } from './shaders/contact.js';
import { FLOU_PRE_FRAG, FLOU_BAS_FRAG } from './shaders/flouLointain.js';
import { VOLUME_FRAG, REBOND_FRAG, REBOND_FLOU_FRAG } from './shaders/lumiere.js';
import { AIR_U } from '../world/sapins/airBois.js';
import { VUE } from '../world/env/portee.js';
import { PERSO, reglerPerso } from '../entities/character/reglagesPerso.js';
import { EAU, reglerEau } from '../world/env/reglagesEau.js';

// STYLE DE RENDU : 'peint' (peinture, encre, papier, toon) ou 'realiste' (lumière physique en HDR,
// tonemapping ; ni peinture, ni encre, ni papier). Réglage Pipeline.settings.style, bascule A/B « style » ;
// la cible couleur du G-buffer passe en RGBA16F en réaliste. Intensités en lumière linéaire (π compté
// dedans) : soleil et lune, lumière du ciel, gain du ciel peint passé en HDR (calé pour qu'AgX, look 0,5,
// le rende à sa valeur peinte), lueurs ; exposition par moment (jour → nuit).
export const STYLES = ['peint', 'realiste'];
export const REALISTE = {
  // lumière de la scène, jour et nuit (lune) ; normalisée le 06/12/2026 (audit, séries p0-* du banc) : avec
  // 2,4 et 0,45, soleil et ciel éclairaient 2 à 3 diaphragmes trop fort pour l'exposition (médiane de l'image
  // à 0,77, sol blanc) ; le ciel affiché (hdrCiel) et les lueurs ne changent pas
  // équilibre du 06/12/2026 (retour de l'utilisateur : « les ombres sont trop noires et tout semble moins
  // coloré ») : avec un soleil de 2 et un ciel de 0,2, une façade à l'ombre recevait 15 fois moins de lumière
  // qu'au soleil ; soleil un peu plus doux, ciel franc, et lumière chaude renvoyée par le sol (sol)
  // 22/12/2026 (« tout est trop sombre ») : ciel et lumière du sol relevés d'un quart à un tiers, exposition de jour
  // de 0,85 à 1,12 ; contrôlé à 10 h, midi, soir, nuit et sur la neige des cimes : aucun blanc brûlé
  soleil: [1.5, 0.55],
  ciel: [0.88, 0.78],
  sol: [2.85, 1.04],
  hdrCiel: 1.55,
  lueurs: 2,
  // albédo physique (audit du 06/12/2026) : gain, compression de la luminance des clairs, saturation rendue
  // aux pastels (chunks.js, albedoReel) ; saturation à 1 depuis le 06/12 : à 1,7, les enduits crème viraient
  // au jaune moutarde et la peau au marron (retour de l'utilisateur) ; compression ramenée de 1,5 à 0,35 le
  // même soir : assombri à 0,3, un crème devient kaki et une peau claire, brune
  albedo: [0.95, 0.35, 1.0],
  exposition: [1.12, 1.4],
  // halo (bloom HDR, 06/12/2026 : « effet tapant du soleil ») : seuil (canal le plus fort, après exposition),
  // force, voile de tout le reste ; réglage settings.halo (0 = coupé, nombre = force relative, null = 1)
  // 21/12/2026 : force 0,7 portée à 0,95 (« saturations de lumière »)
  halo: [1.0, 0.95, 0.06],
  // ombres de contact (shaders/contact.js) : rayon (m), force ; accentuation de l'image finale
  occlusion: [2, 4.5],
  accent: 0.5,
  // lumière (shaders/lumiere.js) : éclats du soleil ; faisceaux, soleil haut et soleil bas ; renvoi : force, rayon (m)
  eclats: 1,
  faisceaux: [0.5, 0.85],
  renvoi: [1.7, 5],
  // look de base de la composition (contraste en espace log autour de 0,18, saturation) ; calibré au banc
  // le 28/11 (séries rea1-cal*) : AgX de base délave les couleurs peintes, ACES aussi ; neutre les pousse au
  // fluo ; AgX avec look 0,8, contraste 1,1 et saturation 1,15 garde les familles d'automne et les verts
  // sans pousser le ciel et la mer peints au cyan
  contraste: 1.06,
  // 1 depuis le 06/12/2026 au soir, avec l'opérateur neutre (qui garde déjà les couleurs) : à 1,25 sur AgX,
  // enduits jaunes et peau marron ; 1,15 le même soir (équilibre) : au-delà, les enduits crème rejaunissent
  saturation: 1.15,
  // tonemapping : code du shader, exposition relative (même ciel à l'écran quel que soit l'opérateur)
  tonemaps: { agx: [0, 1], aces: [1, 0.55], neutre: [2, 0.71] },
};

// plus petite résolution de scène (part de celle de l'écran) quand la dernière passe remet à l'échelle et accentue :
// 0,65 au lieu de 0,75 rend 5,6 ms par image en ville sur un M2 (06/12/2026), plus que le coût des ombres de
// contact et du lissage (3 ms)
export const ECHELLE_MIN_LISSE = 0.65;
// plus grand décalage de l'image dans l'air remué par la lame (part de la hauteur de l'écran)
const AIR_DECALAGE = 0.012;

// halo : niveaux du filtre double (le premier au quart de la résolution)
const HALO_NIVEAUX = 5;

// Lot « lumière » (0 à 1, presque gratuit : calcul dans les shaders existants) : relief (paliers,
// ombre profonde, terminateur), rebond (lumière du sol), rim (contre-jour), brume (de hauteur et
// perspective aérienne), etalonnage (par heure, composition). Pipeline.settings[clé] (nombre) remplace
// la valeur de la qualité ; null la rend.
export const LUMIERE = ['relief', 'rebond', 'rim', 'brume', 'etalonnage'];
const LUMIERE_ON = { relief: 1, rebond: 1, rim: 1, brume: 1, etalonnage: 1 };

// Lot « ciel » (0 ou 1, même principe) : voute (voie lactée, nébuleuses, amas, étoiles à éclats et couleurs
// variés, rotation lente), vie (scintillement, étoiles filantes, étoile du berger), nettete (étoiles
// reprises nettes après la peinture), aurores (aurores boréales, world/env/nuitCeleste.js). En bas, la voûte reste sans « vie ».
export const CIEL = ['voute', 'vie', 'nettete', 'aurores'];
const CIEL_ON = { voute: 1, vie: 1, nettete: 1, aurores: 1 };

// Bascules A/B du banc de rendu (scripts/rendu/banc/) : chaque passe derrière un réglage de
// Pipeline.settings, la valeur « coupée » puis la valeur « active » ; une capture avant / après se fait
// dans le même état, sans rechargement. Une passe nouvelle s'ajoute ici avec son réglage.
export const PASSES = {
  peinture: { reglage: 'paint', coupe: false, active: true },
  contour: { reglage: 'outline', coupe: 0, active: 1 },
  papier: { reglage: 'paper', coupe: 0, active: 0.85 },
  ombres: { reglage: 'ombres', coupe: 0, active: null },
  astre: { reglage: 'astre', coupe: 0, active: null },
  particules: { reglage: 'particules', coupe: 0, active: 1 },
  lointain: { reglage: 'lointain', coupe: 0, active: null },
  nuages: { reglage: 'nuages', coupe: 0, active: null },
  // parois des montagnes en roche stratifiée (world/relief/falaises.js, shaders/roche.js)
  falaises: { reglage: 'falaises', coupe: 0, active: null },
  // nappes de fleurs blanches (herbe/fleurs.js et teinte du terrain au loin)
  fleurs: { reglage: 'fleurs', coupe: 0, active: null },
  // personnage : détail des mèches guides (shaders/cheveux.js) et vêtements simulés (jupeTissu.js) ;
  // coupé = état d'origine, null = valeur par défaut (entities/character/reglagesPerso.js)
  cheveux: { reglage: 'cheveux', coupe: 0, active: null },
  tissus: { reglage: 'tissus', coupe: 0, active: null },
  // mèches des cheveux simulées une à une (entities/character/cheveuxVivants.js)
  meches: { reglage: 'meches', coupe: 0, active: null },
  // filaments de cheveux sur la coupe (entities/character/filaments.js)
  fils: { reglage: 'fils', coupe: 0, active: null },
  // albédo physique du rendu réaliste (REALISTE.albedo) : coupé = palettes peintes telles quelles
  albedo: { reglage: 'albedoReel', coupe: 0, active: null },
  // halo du rendu réaliste (bloom, REALISTE.halo)
  halo: { reglage: 'halo', coupe: 0, active: null },
  // ombres de contact, lissage des bords et netteté (shaders/contact.js), en réaliste
  occlusion: { reglage: 'occlusion', coupe: 0, active: null },
  lissage: { reglage: 'lissage', coupe: 0, active: null },
  // flou du lointain (shaders/flouLointain.js), en réaliste
  flou: { reglage: 'flou', coupe: 0, active: null },
  // lumière (shaders/lumiere.js), en réaliste : étoile et reflets du soleil, faisceaux dans l'air, lumière renvoyée
  eclats: { reglage: 'eclats', coupe: 0, active: null },
  faisceaux: { reglage: 'faisceaux', coupe: 0, active: null },
  renvoi: { reglage: 'renvoi', coupe: 0, active: null },
  // eau : ancienne (coupé) | refonte du 22/12/2026 (actif) ; world/env/water.js
  eau: { reglage: 'eau', coupe: 0, active: null },
  // style de rendu : peint (coupé) | réaliste (actif)
  style: { reglage: 'style', coupe: 'peint', active: 'realiste' },
  ...Object.fromEntries([...LUMIERE, ...CIEL].map((k) => [k, { reglage: k, coupe: 0, active: null }])),
};

// occlusion : lectures par pixel des ombres de contact (0 : aucune) ; faisceaux : pas dans l'air, renvoi : lectures de
// la lumière renvoyée (shaders/lumiere.js, 0 : coupé)
export const QUALITY = {
  low: { occlusion: 0, faisceaux: 0, renvoi: 0, pixelRatio: 1, paintScale: 0.5, aniso: false, radius: 3, shadow: 1024, shadowEvery: 3, lumiere: LUMIERE_ON, ciel: { voute: 1, vie: 0, nettete: 1, aurores: 1 }, label: 'Bas' },
  medium: { occlusion: 8, faisceaux: 12, renvoi: 8, pixelRatio: 1.25, paintScale: 0.5, aniso: true, radius: 3, shadow: 2048, shadowEvery: 2, lumiere: LUMIERE_ON, ciel: CIEL_ON, label: 'Moyen' },
  high: { occlusion: 12, faisceaux: 18, renvoi: 12, pixelRatio: 1.6, paintScale: 0.55, aniso: true, radius: 3.5, kernelMul: 1.5, shadow: 2048, shadowEvery: 1, lumiere: LUMIERE_ON, ciel: CIEL_ON, label: 'Haut' },
};
for (const q of Object.values(QUALITY)) q.pixelRatio *= APPAREIL.pixels;

// ---------------------------------------------------------------------------
// Ombre portée du soleil / de la lune (carte de profondeur orthographique)
// ---------------------------------------------------------------------------
// Deux cartes : la fine (± 34 m autour du joueur, joueur et arbres proches nets) et la large (± 170 m,
// moins fine), qui prend le relais au-delà : tous les arbres visibles ont leur ombre (SHADOW, chunks.js).
// Le centre est calé sur la grille des texels de la carte : l'ombre ne scintille pas quand on marche.
const LARGE = 170;
function profondeur(size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
  rt.depthTexture = new THREE.DepthTexture(size, size);
  rt.depthTexture.type = THREE.UnsignedIntType;
  // comparaison matérielle (PCF 2x2 gratuit à chaque lecture)
  rt.depthTexture.compareFunction = THREE.LessEqualCompare;
  rt.depthTexture.minFilter = THREE.LinearFilter;
  rt.depthTexture.magFilter = THREE.LinearFilter;
  return rt;
}
const _c = new THREE.Vector3();

class SunShadow {
  constructor(size = 2048) {
    this.size = size;
    this.cam = new THREE.OrthographicCamera(-34, 34, 34, -34, 1, 200);
    this.cam.layers.set(LAYER_SHADOW);
    this.cam2 = new THREE.OrthographicCamera(-LARGE, LARGE, LARGE, -LARGE, 1, 700);
    this.cam2.layers.set(LAYER_SHADOW);
    this.mat = new THREE.MeshDepthMaterial();
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.alloc(size);
    U.uShadowOn.value = 1;
  }

  alloc(size) {
    if (this.rt) this.rt.dispose();
    if (this.rt2) this.rt2.dispose();
    this.size = size;
    this.rt = profondeur(size);
    this.rt2 = profondeur(size);
    U.uShadowMap.value = this.rt.depthTexture;
    U.uShadowTexel.value.set(1 / size, 1 / size);
    U.uShadowMap2.value = this.rt2.depthTexture;
    U.uShadowTexel2.value.set(1 / size, 1 / size);
  }

  // une carte : caméra de l'astre au-dessus du centre (calé sur la grille de ses texels), rendu des seuls
  // objets du calque d'ombre en profondeur
  carte(renderer, scene, center, cam, rt, matrice, recul, demi) {
    const dir = U.uSunDir.value;
    cam.position.set(center.x + dir.x * recul, center.y + dir.y * recul, center.z + dir.z * recul);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    const texel = (2 * demi) / this.size;
    _c.copy(center).applyMatrix4(cam.matrixWorldInverse);
    const dx = Math.round(_c.x / texel) * texel - _c.x;
    const dy = Math.round(_c.y / texel) * texel - _c.y;
    cam.position.addScaledVector(_c.set(1, 0, 0).applyQuaternion(cam.quaternion), dx);
    cam.position.addScaledVector(_c.set(0, 1, 0).applyQuaternion(cam.quaternion), dy);
    cam.updateMatrixWorld();
    matrice.copy(this.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear();
    renderer.render(scene, cam);
  }

  // carte large à refaire ? (06/12/2026, phase 1 de l'audit : 9 ms de processeur par tracé, une image sur
  // deux) : seulement quand son centre a bougé de plus de 12 m, que l'astre a tourné de plus de 0,3°, ou au
  // plus tard toutes les 120 images (ombres lointaines des PNJ et des bateaux ; 4 m et 30 images jusqu'au
  // 06/12/2026 : en courant dans le bourg, toute la ville repassait dans la carte deux fois par seconde) ; son centre étant calé sur
  // ses texels et sa matrice gardée, l'ombre reste juste entre deux tracés
  largeAFaire(center) {
    const d = U.uSunDir.value;
    const l = this.derniereLarge;
    const ok = l && l.age < 120 && l.c.distanceToSquared(center) < 144 && l.d.dot(d) > 0.99998;
    if (ok) {
      l.age++;
      return false;
    }
    this.derniereLarge = { c: center.clone(), d: d.clone(), age: 0 };
    return true;
  }

  // quelles : 1 = carte fine, 2 = carte large, 3 = les deux
  render(renderer, scene, center, quelles = 3) {
    const prev = scene.overrideMaterial;
    scene.overrideMaterial = this.mat;
    if (quelles & 1) this.carte(renderer, scene, center, this.cam, this.rt, U.uShadowMatrix.value, 90, 34);
    if (quelles & 2) this.carte(renderer, scene, center, this.cam2, this.rt2, U.uShadowMatrix2.value, 350, LARGE);
    scene.overrideMaterial = prev;
  }
}

// sRGB (affichage) → linéaire, pour une composante
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

const _dir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _p = new THREE.Vector3();
const _uv = new THREE.Vector2();

// ---------------------------------------------------------------------------
// Passe plein écran
// ---------------------------------------------------------------------------
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
fsGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

class FSPass {
  constructor(fragmentShader, uniforms, defines = {}) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader,
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(fsGeo, this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
  }

  get u() {
    return this.material.uniforms;
  }

  render(renderer, target) {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, fsCam);
  }
}

function makeRT(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    ...opts,
  });
}

// ---------------------------------------------------------------------------
// Pipeline complet
// ---------------------------------------------------------------------------
export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.settings = {
      quality: 'medium',
      paint: true,
      paintStrength: 1,
      outline: 1,
      paper: 0.85,
      wobble: 1,
      // lot « lumière » : null = valeur de la qualité, sinon 0 à 1
      relief: null,
      rebond: null,
      rim: null,
      brume: null,
      etalonnage: null,
      // lot « ciel » : null = valeur de la qualité, sinon 0 ou 1
      voute: null,
      vie: null,
      nettete: null,
      aurores: null,
      // nuages en volume (world/env/nuages.js) : null = actifs, 0 = ciel sans nuages, sinon force (0 à 1)
      nuages: null,
      // lumière de l'astre (rayons occultés, voile) : null = active, 0 = coupée, sinon force (0 à 1,5)
      astre: null,
      // ombres portées : null = actives, 0 = coupées (bascule A/B du banc de rendu)
      ombres: null,
      // paysages lointains factices (world/env/lointain.js) : null = actifs, 0 = coupés
      lointain: null,
      // parois des montagnes (world/relief/falaises.js) : null = actives, 0 = coupées (état d'origine)
      falaises: null,
      // nappes de fleurs blanches (herbe/fleurs.js) : null = actives, 0 = coupées
      fleurs: null,
      // style de rendu ('peint' | 'realiste', STYLES) ; réaliste : opérateur de tonemapping ('agx' | 'aces'
      // | 'neutre'), exposition (null = par moment, sinon multiplicateur), look d'AgX (0 à 1), vignette (0 à 1)
      style: 'realiste', // par défaut depuis le 05/12/2026 (docs/DA.md §1)
      tonemap: 'neutre', // depuis le 06/12/2026 au soir (banc d-neutre-b) : AgX ternissait crèmes et peaux
      exposition: null,
      punch: 0.8,
      vignette: 1,
      // halo (bloom) du rendu réaliste : null = REALISTE.halo, 0 = coupé, nombre = force relative
      halo: null,
      // ombres de contact : null = selon la qualité, 0 = coupées, sinon force (0 à 1) ; lissage : 0 = coupé
      occlusion: null,
      lissage: null,
      // flou du lointain : null = 1, 0 = coupé, sinon force (0 à 1)
      flou: null,
      // éclats du soleil, faisceaux dans l'air, lumière renvoyée : null = 1, 0 = coupés, sinon force
      eclats: null,
      faisceaux: null,
      renvoi: null,
      // albédo physique du rendu réaliste (REALISTE.albedo) : null = 1, 0 = palettes peintes telles quelles
      albedoReel: null,
      // look de base : null = valeur de REALISTE
      contraste: null,
      saturation: null,
      // personnage : accesseurs posés juste après (reglagesPerso.js)
      cheveux: null,
      tissus: null,
      meches: null,
      fils: null,
      visage: null,
      // eau : accesseur posé juste après (world/env/reglagesEau.js) ; 0 = ancienne eau
      eau: null,
    };
    // personnage (chantier « cheveux et vêtements vivants ») : cheveux 0 coupé, 1 frange, 2 toute la coupe ;
    // tissus 0 coupé, 1 jupe et robe simulées ; meches 0 coupé, 1 mèches simulées ;
    // fils 0 coupé, 1 filaments ; visage 0 coupé, 1 peau et yeux détaillés ; lus par le personnage à chaque image (reglagesPerso.js)
    for (const cle of ['cheveux', 'tissus', 'meches', 'fils', 'visage']) {
      Object.defineProperty(this.settings, cle, { enumerable: true, get: () => PERSO[cle], set: (v) => reglerPerso(cle, v) });
    }
    Object.defineProperty(this.settings, 'eau', { enumerable: true, get: () => (EAU.nouvelle ? 1 : 0), set: reglerEau });
    // teinte du rebond visée (biome sous le joueur, Game.updateZone) ; U.uBounceColor la rejoint
    this.rebondCible = U.uBounceColor.value.clone();
    // couleur du sol herbeux visée (tapis du biome, Game.updateZone) ; U.uSolHerbe la rejoint
    this.solHerbeCible = U.uSolHerbe.value.clone();
    // hauteur du sol sous le joueur (Game.updateZone), rejointe en douceur par U.uSolRef : un saut ne change rien
    this.solCible = 0;
    this.focusDim = 0;
    this.dynScale = 1; // résolution adaptative (0.7 à 1 ; réaliste lissé : dès ECHELLE_MIN_LISSE)
    this.bois = 0; // part de bois de sapins autour du joueur (Game, 0 à 1)
    this.adaptation = new Adaptation();
    this.renderer.setOpaqueSort(ordreOpaque);
    this.shadow = new SunShadow(2048);
    this.shadowCenter = new THREE.Vector3(0, 1, 0);
    this.paper = paperTexture();

    this.tensorPass = new FSPass(TENSOR_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.blurPass = new FSPass(BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.kuwaPass = new FSPass(KUWAHARA_ANISO_FRAG, {
      tSrc: { value: null },
      tTensor: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uRadius: { value: 4 },
      uHardness: { value: 8 },
      uSharpness: { value: 8 },
      uAlpha: { value: 1 },
      uBrush: { value: 1 },
    }, { KR: 5 });
    this.kuwaSimplePass = new FSPass(KUWAHARA_SIMPLE_FRAG, {
      tSrc: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uRadius: { value: 3 },
    }, { KR: 3 });
    // rayons de l'astre, au quart de la résolution (post.js, ASTRE_FRAG)
    this.astrePass = new FSPass(ASTRE_FRAG, {
      tDepth: { value: null },
      tScene: { value: null },
      uSoleil: { value: new THREE.Vector2(0.5, 0.5) },
      uAspect: { value: 1 },
      uRayon: { value: 0.3 },
    });
    this.compPass = new FSPass(COMPOSITE_FRAG, {
      tAstre: { value: null },
      uSoleil: { value: new THREE.Vector2(0.5, 0.5) },
      uAstreCol: { value: new THREE.Color() },
      uAstre: { value: new THREE.Vector2() },
      uAspect: { value: 1 },
      tPaint: { value: null },
      tScene: { value: null },
      uCharId: { value: CHAR_ID },
      tNormal: { value: null },
      tDepth: { value: null },
      tPaper: { value: this.paper },
      uResolution: { value: new THREE.Vector2() },
      uTime: U.uTime,
      uNear: { value: 0.1 },
      uFar: { value: 2000 },
      uOutline: { value: 1 },
      uOutlineWidth: { value: 1.8 },
      uInk: { value: new THREE.Vector3(0.5, 0.42, 0.6) },
      uPaper: { value: 1 },
      uWobble: { value: 1 },
      // netteté : trait stable (0 = ne bout plus), accent des aplats (CAS), papier serré
      uBoil: { value: 0 },
      uSharp: { value: 0.6 },
      uPaintTexel: { value: new THREE.Vector2() },
      uGrainScale: { value: 2.5 },
      uGrade: { value: 1 },
      uFocusDim: { value: 0 },
      uPool: { value: 1 },
      uGradeLow: U.uGradeLow,
      uGradeHigh: U.uGradeHigh,
      uGradeLift: U.uGradeLift,
      uGradeCS: U.uGradeCS,
      uHourGrade: { value: 0 },
    });
    // air remué par la lame (entities/character/traineeLame.js) : décalage de l'image, au quart de la résolution,
    // rendu seulement pendant un coup (this.air : { sceneAir, uniforms }, posé par la traînée)
    this.air = null;
    Object.assign(this.compPass.u, { tAir: { value: null }, uAir: { value: 0 } });
    this.compReelPass = new FSPass(COMPOSITE_REEL_FRAG, {
      uTourneVue: { value: new THREE.Matrix3() },
      uCinetique: { value: new THREE.Vector4() },
      tAir: this.compPass.u.tAir,
      uAir: this.compPass.u.uAir,
      tScene: { value: null },
      tAstre: { value: null },
      uSoleil: this.compPass.u.uSoleil,
      uAstreCol: { value: new THREE.Color() },
      uAstre: this.compPass.u.uAstre,
      uAspect: this.compPass.u.uAspect,
      uExposure: { value: 1 },
      uTonemap: { value: 0 },
      uPunch: { value: 0.5 },
      uVignette: { value: 1 },
      uFocusDim: { value: 0 },
      uContraste: { value: 1 },
      uSaturation: { value: 1 },
      tHalo: { value: null },
      uHalo: { value: 0 },
      tDepth: { value: null },
      uPlans: { value: new THREE.Vector2(0.1, 4500) },
      tOcclusion: { value: null },
      uOccTexel: { value: new THREE.Vector2() },
      uOcclusion: { value: 0 },
      tFlou1: { value: null },
      tFlou2: { value: null },
      uFlou: { value: 0 },
      uFlouPlage: { value: new THREE.Vector2(...VUE.flou) },
      uFlouTexel: { value: new THREE.Vector2() },
      uNet: { value: new THREE.Vector4() },
      uNet2: { value: new THREE.Vector4() },
      uNord: { value: new THREE.Vector4(0, 0, 0, -1) },
      uVueTan: { value: new THREE.Vector2(1, 1) },
      tVolume: { value: null },
      tRebond: { value: null },
      uQuart: { value: new THREE.Vector2() },
      uVolumeCol: { value: new THREE.Vector3() },
      uBrumeCol: { value: new THREE.Vector3() },
      uRebond: { value: 0 },
      uEclats: { value: 0 },
      uTourne: { value: 0 },
    });
    // lumière (shaders/lumiere.js) : faisceaux dans l'air et lumière renvoyée, au quart de la résolution
    const vue = { tDepth: { value: null }, uPlans: this.compReelPass.u.uPlans, uTan: { value: new THREE.Vector2(1, 1) } };
    this.volumePass = new FSPass(VOLUME_FRAG, {
      ...vue,
      uVueInv: { value: new THREE.Matrix4() },
      uSunDir: U.uSunDir,
      uSolRef: U.uSolRef,
      uBoisSol: AIR_U.uBoisSol,
      uBoisBoite: AIR_U.uBoisBoite,
      uBoisAir: AIR_U.uBoisAir,
      uWorldOffset: U.uWorldOffset,
      uTime: U.uTime,
      uShadowMap: U.uShadowMap,
      uShadowMatrix: U.uShadowMatrix,
      uShadowOn: U.uShadowOn,
      uShadowTexel: U.uShadowTexel,
      uShadowMap2: U.uShadowMap2,
      uShadowMatrix2: U.uShadowMatrix2,
      uShadowTexel2: U.uShadowTexel2,
      uNuageSol: U.uNuageSol,
      uNuagePente: U.uNuagePente,
    }, { N_VOL: 12 });
    this.rebondPass = new FSPass(REBOND_FRAG, { ...vue, tScene: { value: null }, tNormal: { value: null }, uRayonR: { value: 5 } }, { N_REB: 8 });
    this.rebondFlouPass = new FSPass(REBOND_FLOU_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.netVue = new THREE.Vector3();
    this.flouPrePass = new FSPass(FLOU_PRE_FRAG, {
      tSrc: { value: null },
      tDepth: { value: null },
      uPlans: this.compReelPass.u.uPlans,
      uTexel: { value: new THREE.Vector2() },
      uFlouPlage: this.compReelPass.u.uFlouPlage,
    });
    this.flouBasPass = new FSPass(FLOU_BAS_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    // ombres de contact (demi-résolution), lissage des bords, passage à la résolution de l'écran
    this.occlusionPass = new FSPass(OCCLUSION_FRAG, {
      tDepth: { value: null },
      tNormal: { value: null },
      uPlans: this.compReelPass.u.uPlans,
      uTan: { value: new THREE.Vector2(1, 1) },
      uRayon: { value: 1.5 },
      uForce: { value: 2 },
    }, { N_OCC: 8 });
    this.occlusionFlouPass = new FSPass(OCCLUSION_FLOU_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.lissagePass = new FSPass(LISSAGE_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.nettetePass = new FSPass(NETTETE_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uZoom: { value: 0 }, uAccent: { value: 0.5 } });
    // halo : pré-filtre, descentes, remontées (shaders/post.js, HALO_*) ; cibles dans setSize
    this.haloPre = new FSPass(HALO_PRE_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uSeuil: { value: 1 }, uVoile: { value: 0 } });
    this.haloBas = new FSPass(HALO_BAS_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.haloHaut = new FSPass(HALO_HAUT_FRAG, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.haloBasRT = [];
    this.haloHautRT = [];
    this.setSize(window.innerWidth, window.innerHeight);
  }

  get realiste() {
    return this.settings.style === 'realiste';
  }

  get q() {
    return QUALITY[this.settings.quality];
  }

  setQuality(name) {
    if (!QUALITY[name]) return;
    this.settings.quality = name;
    this.forceShadow = true;
    this.dynScale = 1;
    this.adaptation.reset();
    if (this.shadow.size !== this.q.shadow) this.shadow.alloc(this.q.shadow);
    this.setSize(this.width, this.height);
  }

  // taille du noyau Kuwahara figée à la compilation (boucles déroulées)
  updateKernel() {
    const strength = this.settings.paintStrength || 1;
    const kr = Math.max(2, Math.min(8, Math.round(this.q.radius * strength * (this.q.kernelMul || 1.35))));
    const ks = Math.max(2, Math.min(6, Math.round(this.q.radius * strength)));
    if (this.kuwaPass.material.defines.KR !== kr) {
      this.kuwaPass.material.defines.KR = kr;
      this.kuwaPass.material.needsUpdate = true;
    }
    if (this.kuwaSimplePass.material.defines.KR !== ks) {
      this.kuwaSimplePass.material.defines.KR = ks;
      this.kuwaSimplePass.material.needsUpdate = true;
    }
  }

  setSize(w, h) {
    this.width = w;
    this.height = h;
    // réaliste : la toile garde la résolution de l'écran, seule la scène suit la résolution adaptative (pr) ; la
    // dernière passe (NETTETE_FRAG) met l'image à l'échelle. Peint : la toile à la taille de la scène
    this.lisse = this.realiste && this.settings.lissage !== 0;
    const pr = Math.max(this.lisse ? ECHELLE_MIN_LISSE : 0.75, Math.min(window.devicePixelRatio || 1, this.q.pixelRatio) * this.dynScale);
    this.renderer.setPixelRatio(this.lisse ? Math.max(pr, Math.min(window.devicePixelRatio || 1, this.q.pixelRatio)) : pr);
    this.renderer.setSize(w, h, false);
    const W = Math.max(1, Math.floor(w * pr));
    const H = Math.max(1, Math.floor(h * pr));
    this.W = W;
    this.H = H;
    if (this.sceneRT) this.sceneRT.dispose();
    // réaliste : couleur en lumière linéaire HDR (RGBA16F) ; normales, identifiant et style restent en 8 bits
    this.hdr = this.realiste;
    this.sceneRT = new THREE.WebGLRenderTarget(W, H, {
      count: 2,
      type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    this.sceneRT.textures[1].type = THREE.UnsignedByteType;
    this.sceneRT.textures[1].minFilter = THREE.NearestFilter;
    this.sceneRT.textures[1].magFilter = THREE.NearestFilter;
    this.sceneRT.depthTexture = new THREE.DepthTexture(W, H);
    this.sceneRT.depthTexture.type = THREE.UnsignedIntType;

    const pw = Math.max(1, Math.floor(W * this.q.paintScale));
    const ph = Math.max(1, Math.floor(H * this.q.paintScale));
    this.PW = pw;
    this.PH = ph;
    for (const k of ['tensorRT', 'blurRT', 'blurRT2', 'paintRT', 'astreRT', 'occRT', 'occRT2', 'flouRT', 'flouRT2', 'volRT', 'volRT2', 'rebRT', 'rebRT2', 'finalRT', 'finalRT2', 'airRT']) {
      this[k]?.dispose();
      this[k] = null;
    }
    this.astreRT = makeRT(Math.max(1, Math.floor(W / 4)), Math.max(1, Math.floor(H / 4)));
    const half = { type: THREE.HalfFloatType };
    if (this.realiste) {
      const proche = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      const ow = Math.max(1, Math.floor(W / 2));
      const oh = Math.max(1, Math.floor(H / 2));
      this.occRT = makeRT(ow, oh, proche);
      this.occRT2 = makeRT(ow, oh, proche);
      this.compReelPass.u.uOccTexel.value.set(1 / ow, 1 / oh);
      this.flouRT = makeRT(ow, oh, half);
      const qw = Math.max(1, Math.floor(W / 4));
      const qh = Math.max(1, Math.floor(H / 4));
      for (const k of ['volRT', 'volRT2', 'rebRT', 'rebRT2']) this[k] = makeRT(qw, qh, proche);
      this.compReelPass.u.uQuart.value.set(1 / qw, 1 / qh);
      this.flouRT2 = makeRT(Math.max(1, Math.floor(W / 4)), Math.max(1, Math.floor(H / 4)), half);
      if (this.lisse) {
        this.finalRT = makeRT(W, H);
        this.finalRT2 = makeRT(W, H);
      }
    }
    this.tensorRT = makeRT(pw, ph, half);
    this.blurRT = makeRT(pw, ph, half);
    this.blurRT2 = makeRT(pw, ph, half);
    this.paintRT = makeRT(pw, ph);
    // halo : cinq niveaux, du quart de la résolution au 1/64 (descente), quatre de remontée ; le quart et
    // non plus la moitié depuis le 06/12/2026 (lag en ville : quatre fois moins de pixels, même halo)
    for (const t of [...this.haloBasRT, ...this.haloHautRT]) t.dispose();
    this.haloBasRT = [];
    this.haloHautRT = [];
    for (let i = 0; i < HALO_NIVEAUX; i++) {
      const hw = Math.max(1, Math.floor(W / 2 ** (i + 2)));
      const hh = Math.max(1, Math.floor(H / 2 ** (i + 2)));
      this.haloBasRT.push(makeRT(hw, hh, half));
      if (i < HALO_NIVEAUX - 1) this.haloHautRT.push(makeRT(hw, hh, half));
    }
    this.compPass.u.uResolution.value.set(W, H);
    this.compPass.u.uAspect.value = W / H;
    this.astrePass.u.uAspect.value = W / H;
  }

  // Lumière de l'astre : sa place à l'écran (direction du disque peint : espace ciel relevé de uHorizonDip,
  // sky.js), sa couleur et la force des rayons et du voile ; rend false si rien n'est à ajouter (nuit,
  // pluie, astre couché ou dans le dos de la caméra).
  soleil(camera) {
    const k = this.settings.astre;
    if (k === 0) return false;
    const s = U.uSunSkyDir.value;
    const el = Math.asin(Math.max(-1, Math.min(1, s.y))) - U.uHorizonDip.value;
    const h = Math.hypot(s.x, s.z) || 1;
    const dir = _dir.set((s.x / h) * Math.cos(el), Math.sin(el), (s.z / h) * Math.cos(el));
    camera.getWorldDirection(_fwd);
    const face = THREE.MathUtils.smoothstep(dir.dot(_fwd), 0.05, 0.45);
    const jour = (1 - U.uNight.value) * (1 - U.uRain.value) * THREE.MathUtils.smoothstep(dir.y, -0.03, 0.04);
    const force = face * jour * (k === null || k === undefined ? 1 : Math.max(0, Math.min(1.5, +k)));
    if (force < 0.01) return false;
    _p.copy(camera.position).addScaledVector(dir, 1000).project(camera);
    const uv = _uv.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5);
    // bas sur l'horizon, l'astre est plus chaud et ses rayons plus longs
    const bas = THREE.MathUtils.smoothstep(0.45 - dir.y, 0, 0.45);
    const cu = this.compPass.u;
    cu.uSoleil.value.copy(uv);
    cu.uAstreCol.value.copy(U.uSunColor.value).lerp(U.uSunGlow.value, 0.35 + bas * 0.4);
    // voile : faible soleil haut (il blanchissait toute l'image face au soleil le matin), entier au coucher
    // sous les sapins (bois, posé par Game) : l'œil est à l'ombre, le soleil perce entre les branches en gerbes plus franches
    cu.uAstre.value.set(force * (0.7 + bas * 0.4) * (1 + 0.6 * this.bois), force * (0.1 + bas * 0.26) * (1 + 0.5 * this.bois));
    this.astrePass.u.uSoleil.value.copy(uv);
    this.astrePass.u.uRayon.value = 0.3 + bas * 0.2;
    return true;
  }

  // Ajuste la résolution pour tenir ~60 images/s (appelé avec la durée réelle de l'image)
  adapt(frameMs) {
    if (document.hidden || !(frameMs > 0) || frameMs > 200) return;
    // trop lent : d'abord moins d'herbe (onSlow rend true s'il a allégé), puis la résolution ; cadence tenue : la
    // résolution d'abord, puis l'herbe (onFast)
    const next = this.adaptation.image(frameMs, this.dynScale, this.lisse ? ECHELLE_MIN_LISSE : 0.7, this.onSlow, this.onFast);
    if (Math.abs(next - this.dynScale) > 0.001) {
      this.dynScale = next;
      this.setSize(this.width, this.height);
    }
  }

  // valeur d'un réglage du lot « lumière » (0 à 1)
  lumiere(k) {
    const v = this.settings[k];
    return v === null || v === undefined ? this.q.lumiere?.[k] ?? 0 : Math.max(0, Math.min(1, +v || 0));
  }

  // valeur d'un réglage du lot « ciel » (0 ou 1)
  ciel(k) {
    const v = this.settings[k];
    return v === null || v === undefined ? this.q.ciel?.[k] ?? 0 : +v > 0.5 ? 1 : 0;
  }

  appliqueLumiere() {
    U.uVoute.value = this.ciel('voute');
    U.uVie.value = this.ciel('vie');
    U.uNettete.value = this.ciel('nettete');
    U.uAurores.value = this.ciel('aurores');
    U.uRelief.value = this.lumiere('relief');
    U.uBounce.value = this.lumiere('rebond');
    U.uRimBoost.value = this.lumiere('rim');
    U.uAerial.value = this.lumiere('brume');
    // brume posée au sol : pleine quand le soleil est bas, plus légère à midi ; elle dérive avec le vent (0,8 m/s)
    {
      const t = U.uTime.value * 0.8;
      const haut = THREE.MathUtils.smoothstep(U.uSunDir.value.y, 0.15, 0.65);
      U.uNappe.value.set(U.uWorldOffset.value.x - U.uWindDir.value.x * t, U.uWorldOffset.value.z - U.uWindDir.value.y * t, 1 - 0.35 * haut);
    }
    this.compPass.u.uHourGrade.value = this.lumiere('etalonnage');
    U.uBounceColor.value.lerp(this.rebondCible, 0.03);
    U.uSolHerbe.value.lerp(this.solHerbeCible, 0.03);
    U.uSolRef.value += (this.solCible - U.uSolRef.value) * (Math.abs(this.solCible - U.uSolRef.value) > 30 ? 1 : 0.03);
    this.appliqueStyle();
  }

  // style de rendu : uniformes de la scène (U.uStyle, intensités), cible HDR, réglages de la composition
  appliqueStyle() {
    const reel = this.realiste;
    if (reel !== this.hdr || this.lisse !== (reel && this.settings.lissage !== 0)) this.setSize(this.width, this.height);
    U.uStyle.value = reel ? 1 : 0;
    U.uVisageFin.value = PERSO.visage;
    U.uFleurs.value = this.settings.fleurs === 0 ? 0 : 1;
    if (!reel) return;
    // this.R : constantes du rendu réaliste, remplaçables à chaud pour l'étalonnage au banc (copie de REALISTE)
    const R = this.R || REALISTE;
    const n = U.uNight.value;
    U.uSunI.value = THREE.MathUtils.lerp(R.soleil[0], R.soleil[1], n) * HEURE.soleil;
    U.uSkyI.value = THREE.MathUtils.lerp(R.ciel[0], R.ciel[1], n) * HEURE.ciel;
    U.uSolI.value = THREE.MathUtils.lerp(R.sol[0], R.sol[1], n);
    U.uHdrCiel.value = R.hdrCiel;
    U.uEmisI.value = R.lueurs;
    const s = this.settings;
    // albédo physique : réglage albedoReel (0 = coupé, nombre = force, null = 1)
    const fa = s.albedoReel ?? 1;
    U.uAlbedoReel.value.set(THREE.MathUtils.lerp(1, R.albedo[0], fa), R.albedo[1] * fa, THREE.MathUtils.lerp(1, R.albedo[2], fa));
    const [code, relatif] = R.tonemaps[s.tonemap] || R.tonemaps.agx;
    const cu = this.compReelPass.u;
    cu.uTonemap.value = code;
    const auto = THREE.MathUtils.lerp(R.exposition[0], R.exposition[1], n);
    cu.uExposure.value = (s.exposition === null || s.exposition === undefined ? auto : +s.exposition) * relatif;
    cu.uPunch.value = s.punch ?? 0.5;
    cu.uVignette.value = s.vignette ?? 1;
    cu.uContraste.value = s.contraste ?? R.contraste;
    cu.uSaturation.value = s.saturation ?? R.saturation;
    const fh = s.halo ?? 1;
    cu.uHalo.value = (R.halo[1] * fh * 6) / HALO_NIVEAUX;
    this.haloPre.u.uExposure.value = cu.uExposure.value;
    this.haloPre.u.uSeuil.value = R.halo[0];
    this.haloPre.u.uVoile.value = R.halo[2];
  }

  // halo du rendu réaliste (bloom) : de la scène HDR à haloHautRT[0], que la composition ajoute
  rendreHalo(r) {
    const src = this.sceneRT.textures[0];
    const pre = this.haloPre.u;
    pre.tSrc.value = src;
    pre.uTexel.value.set(1 / this.W, 1 / this.H);
    this.haloPre.render(r, this.haloBasRT[0]);
    const bas = this.haloBas.u;
    for (let i = 1; i < HALO_NIVEAUX; i++) {
      const t = this.haloBasRT[i - 1];
      bas.tSrc.value = t.texture;
      bas.uTexel.value.set(1 / t.width, 1 / t.height);
      this.haloBas.render(r, this.haloBasRT[i]);
    }
    const haut = this.haloHaut.u;
    let petit = this.haloBasRT[HALO_NIVEAUX - 1];
    for (let i = HALO_NIVEAUX - 2; i >= 0; i--) {
      haut.tSrc.value = petit.texture;
      haut.tBase.value = this.haloBasRT[i].texture;
      haut.uTexel.value.set(0.5 / petit.width, 0.5 / petit.height);
      this.haloHaut.render(r, this.haloHautRT[i]);
      petit = this.haloHautRT[i];
    }
    return this.haloHautRT[0].texture;
  }

  // ombres de contact (shaders/contact.js), à la demi-résolution : occlusion, puis flou en deux passes ; la
  // composition les lit (tOcclusion)
  rendreOcclusion(r, camera) {
    const R = this.R || REALISTE;
    const n = this.q.occlusion || 0;
    const force = this.settings.occlusion ?? 1;
    const cr = this.compReelPass.u;
    cr.tDepth.value = this.sceneRT.depthTexture;
    cr.uPlans.value.set(camera.near, camera.far);
    cr.uOcclusion.value = n ? force : 0;
    if (!cr.uOcclusion.value) return;
    const o = this.occlusionPass;
    if (o.material.defines.N_OCC !== n) {
      o.material.defines.N_OCC = n;
      o.material.needsUpdate = true;
    }
    o.u.tDepth.value = this.sceneRT.depthTexture;
    o.u.tNormal.value = this.sceneRT.textures[1];
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    o.u.uTan.value.set(t * camera.aspect, t);
    o.u.uRayon.value = R.occlusion[0];
    o.u.uForce.value = R.occlusion[1];
    o.render(r, this.occRT);
    const f = this.occlusionFlouPass;
    f.u.tSrc.value = this.occRT.texture;
    f.u.uDir.value.set(1 / this.occRT.width, 0);
    f.render(r, this.occRT2);
    f.u.tSrc.value = this.occRT2.texture;
    f.u.uDir.value.set(0, 1 / this.occRT.height);
    f.render(r, this.occRT);
    cr.tOcclusion.value = this.occRT.texture;
  }

  // lumière (shaders/lumiere.js) : éclats du soleil, faisceaux dans l'air, lumière renvoyée. astre : soleil en vue.
  // Après rendreOcclusion, qui pose la profondeur et les plans de la caméra
  rendreLumiere(r, camera, astre) {
    const R = this.R || REALISTE;
    const s = this.settings;
    const cr = this.compReelPass.u;
    const c = U.uSunColor.value;
    const force = (k) => Math.max(0, s[k] ?? 1);
    cr.uEclats.value = astre && s.quality !== 'low' ? force('eclats') * R.eclats * Math.min(1, cr.uAstre.value.x * 1.8) : 0;
    camera.getWorldDirection(_fwd);
    cr.uTourne.value = (Math.atan2(_fwd.x, _fwd.z) + _fwd.y) * 0.5;

    const nV = this.q.faisceaux || 0;
    const nR = this.q.renvoi || 0;
    const el = U.uSunDir.value.y;
    const bas = THREE.MathUtils.smoothstep(0.6 - el, 0, 0.5);
    // lune : faisceaux plus discrets ; pluie : l'astre est caché
    const fv = nV && U.uShadowOn.value ? force('faisceaux') * THREE.MathUtils.lerp(R.faisceaux[0], R.faisceaux[1], bas) * (1 - 0.65 * U.uNight.value) * (1 - 0.8 * U.uRain.value) * THREE.MathUtils.smoothstep(el, 0, 0.06) : 0;
    const fr = nR ? force('renvoi') * R.renvoi[0] : 0;
    cr.uVolumeCol.value.set(lin(c.r), lin(c.g), lin(c.b)).multiplyScalar(fv * U.uSunI.value);
    // brume du bois : le ciel de l'horizon, tamisé par les branches
    const b = U.uSkyHorizon.value;
    cr.uBrumeCol.value.set(lin(b.r), lin(b.g), lin(b.b)).multiplyScalar(U.uHdrCiel.value * 0.48);
    cr.uRebond.value = fr;
    cr.tVolume.value = this.volRT.texture;
    cr.tRebond.value = this.rebRT.texture;
    if (!fv && !fr) return;

    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    const passe = (p, nom, n) => {
      if (p.material.defines[nom] !== n) {
        p.material.defines[nom] = n;
        p.material.needsUpdate = true;
      }
      p.u.tDepth.value = this.sceneRT.depthTexture;
      p.u.uTan.value.set(t * camera.aspect, t);
    };
    const flou = (f, a, b) => {
      f.u.tSrc.value = a.texture;
      f.u.uDir.value.set(1 / a.width, 0);
      f.render(r, b);
      f.u.tSrc.value = b.texture;
      f.u.uDir.value.set(0, 1 / a.height);
      f.render(r, a);
    };
    // les faisceaux portent aussi la profondeur qui guide la lecture des deux (LUMIERE_LIRE)
    passe(this.volumePass, 'N_VOL', fv ? nV : 1);
    this.volumePass.u.uVueInv.value.copy(camera.matrixWorld);
    this.volumePass.render(r, this.volRT);
    if (fv) flou(this.occlusionFlouPass, this.volRT, this.volRT2);
    if (!fr) return;
    passe(this.rebondPass, 'N_REB', nR);
    this.rebondPass.u.tScene.value = this.sceneRT.textures[0];
    this.rebondPass.u.tNormal.value = this.sceneRT.textures[1];
    this.rebondPass.u.uRayonR.value = R.renvoi[1];
    this.rebondPass.render(r, this.rebRT);
    flou(this.rebondFlouPass, this.rebRT, this.rebRT2);
  }

  // flou du lointain (shaders/flouLointain.js) : la scène lointaine à la demi-résolution, puis au quart ; la
  // composition les lit. Après rendreOcclusion, qui pose la profondeur et les plans de la caméra
  rendreFlou(r, camera) {
    const cr = this.compReelPass.u;
    cr.uFlou.value = Math.max(0, Math.min(1, this.settings.flou ?? 1));
    if (!cr.uFlou.value) return;
    // château du Sommet et sa montagne : gardés nets (U.uRepere, dans le repère de la caméra)
    const { x, y, z, w } = U.uRepere.value;
    const c = this.netVue.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
    cr.uNet.value.set(c.x, c.y, c.z, w);
    // et la capitale céleste (U.uRepere2)
    const r2 = U.uRepere2.value;
    c.set(r2.x, r2.y, r2.z).applyMatrix4(camera.matrixWorldInverse);
    cr.uNet2.value.set(c.x, c.y, c.z, r2.w);
    // au nord-est, derrière le volcan, seules les îles de l'archipel : nettes elles aussi ((x - z) / √2 > 4 300 m, coordonnées absolues)
    const vn = camera.matrixWorldInverse.elements;
    const cw = camera.matrixWorld.elements;
    const k = Math.SQRT1_2;
    cr.uNord.value.set(k * (vn[0] - vn[8]), k * (vn[1] - vn[9]), k * (vn[2] - vn[10]), k * (cw[12] + ORIGIN.x - cw[14] - ORIGIN.z) - 4300);
    const e = camera.projectionMatrix.elements;
    cr.uVueTan.value.set(1 / e[0], 1 / e[5]);
    const p = this.flouPrePass;
    p.u.tSrc.value = this.sceneRT.textures[0];
    p.u.tDepth.value = this.sceneRT.depthTexture;
    p.u.uTexel.value.set(0.5 / this.W, 0.5 / this.H);
    p.render(r, this.flouRT);
    const b = this.flouBasPass;
    b.u.tSrc.value = this.flouRT.texture;
    b.u.uTexel.value.set(1 / this.flouRT.width, 1 / this.flouRT.height);
    b.render(r, this.flouRT2);
    cr.uFlouTexel.value.copy(b.u.uTexel.value);
    cr.tFlou1.value = this.flouRT.texture;
    cr.tFlou2.value = this.flouRT2.texture;
  }

  // (secousse, 0 à 1 : part gardée pendant que l'image tremble, sinon tout devient illisible : Game.majBuffle)
  // flou cinétique quand la caméra tourne (réglage settings.cinetique : 0 = coupé, sinon force) ; un saut de vue n'en fait pas
  flouCinetique(camera) {
    const c = (this._cin ||= { q: camera.quaternion.clone(), m: new THREE.Matrix4(), d: new THREE.Quaternion() });
    const u = this.compReelPass.u;
    const angle = c.q.angleTo(camera.quaternion);
    c.d.copy(c.q).invert().multiply(camera.quaternion);
    u.uTourneVue.value.setFromMatrix4(c.m.makeRotationFromQuaternion(c.d));
    c.q.copy(camera.quaternion);
    const e = camera.projectionMatrix.elements;
    const force = angle > 0.0005 && angle < 0.5 ? 0.35 * (this.settings.cinetique ?? 1) * (this.secousse ?? 1) : 0;
    u.uCinetique.value.set(1 / e[0], 1 / e[5], force, camera.position.distanceTo(U.uPlayerPos.value) + 1);
  }

  // air remué par la lame : le ruban de la traînée, en décalage (rouge, vert : −1 à 1, nul à 128)
  rendreAir(r, camera) {
    const air = this.air;
    const u = this.compPass.u;
    u.uAir.value = air ? AIR_DECALAGE : 0;
    if (!air) return;
    this.airRT ||= makeRT(Math.max(1, Math.floor(this.W / 4)), Math.max(1, Math.floor(this.H / 4)));
    air.uniforms.uResAir.value.set(this.airRT.width, this.airRT.height);
    r.setRenderTarget(this.airRT);
    r.setClearColor(0x808000, 1);
    r.clear();
    r.render(air.sceneAir, camera);
    u.tAir.value = this.airRT.texture;
  }

  // Matrices du monde une seule fois par image (06/12/2026, phase 1 de l'audit) : sinon chaque
  // renderer.render (carte d'ombre fine, carte large, G-buffer) recalcule celles de toute la scène, environ
  // 6 500 objets et 3 ms par appel sur un M2 ; aucun objet ne bouge entre ces appels.
  render(scene, camera, overlayScene = null) {
    const auto = scene.matrixWorldAutoUpdate;
    if (auto) majMatrices(scene);
    scene.matrixWorldAutoUpdate = false;
    try {
      this.rendre(scene, camera, overlayScene);
    } finally {
      scene.matrixWorldAutoUpdate = auto;
    }
  }

  rendre(scene, camera, overlayScene) {
    const r = this.renderer;
    const s = this.settings;
    r.autoClear = false;
    this.appliqueLumiere();
    // 0. nuages : quelques tuiles de leur carte, lue par le dôme
    this.nuages?.rendre(r, camera, s.quality, s.nuages ?? 1);
    EAU.qualite = s.quality;
    this.aurores?.rendre(r, s.quality);

    // 1. ombres (pas forcément à chaque image : la scène bouge peu) ; la carte large deux fois moins
    // souvent que la fine, sur d'autres images
    this.frameNo = (this.frameNo || 0) + 1;
    const every = this.q.shadowEvery || 1;
    let quelles = this.frameNo % every === 0 ? 1 : 0;
    // carte large : sur une autre image que la fine, et seulement si elle a changé (SunShadow.largeAFaire)
    if (this.frameNo % (every * 2) === (every > 1 ? 1 : 0) && this.shadow.largeAFaire(this.shadowCenter)) quelles |= 2;
    if (this.forceShadow) {
      quelles = 3;
      // tracé forcé : la carte large repart de cet état
      this.shadow.derniereLarge = null;
      this.shadow.largeAFaire(this.shadowCenter);
    }
    U.uShadowOn.value = s.ombres === 0 ? 0 : 1;
    if (s.ombres === 0) {
      quelles = 0;
      this.shadow.derniereLarge = null;
    }
    if (quelles) {
      this.shadow.render(r, scene, this.shadowCenter, quelles);
      this.forceShadow = false;
    }

    // 1 bis. brins d'herbe calculés une fois (render/herbe/cuisson.js), avec les ombres de cette image
    this.avantScene?.(r, camera);

    // 2. scène → G-buffer (couleur + normales/id) + profondeur
    r.setRenderTarget(this.sceneRT);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    r.render(scene, camera);

    // 2 bis. rayons de l'astre (quart de résolution), d'après la profondeur de la scène
    const astre = this.soleil(camera);
    if (astre) {
      this.astrePass.u.tDepth.value = this.sceneRT.depthTexture;
      this.astrePass.u.tScene.value = this.sceneRT.textures[0];
      this.astrePass.render(r, this.astreRT);
    } else this.compPass.u.uAstre.value.set(0, 0);
    this.compPass.u.tAstre.value = this.astreRT.texture;
    this.rendreAir(r, camera);

    // 3 et 4 en réaliste : composition HDR (lumière de l'astre, exposition, tonemapping), sans peinture
    if (this.realiste) {
      const cr = this.compReelPass.u;
      cr.tScene.value = this.sceneRT.textures[0];
      cr.tAstre.value = this.astreRT.texture;
      // couleur de l'astre en lumière linéaire, au gain du ciel
      const c = this.compPass.u.uAstreCol.value;
      cr.uAstreCol.value.setRGB(lin(c.r), lin(c.g), lin(c.b)).multiplyScalar(REALISTE.hdrCiel * 0.6);
      cr.uFocusDim.value = this.focusDim;
      cr.tHalo.value = cr.uHalo.value > 0 ? this.rendreHalo(r) : null;
      this.rendreOcclusion(r, camera);
      this.rendreLumiere(r, camera, astre);
      this.rendreFlou(r, camera);
      this.flouCinetique(camera);
      if (this.lisse) {
        const tx = 1 / this.W;
        const ty = 1 / this.H;
        this.compReelPass.render(r, this.finalRT);
        this.lissagePass.u.tSrc.value = this.finalRT.texture;
        this.lissagePass.u.uTexel.value.set(tx, ty);
        this.lissagePass.render(r, this.finalRT2);
        const nu = this.nettetePass.u;
        nu.tSrc.value = this.finalRT2.texture;
        nu.uTexel.value.set(tx, ty);
        nu.uZoom.value = r.domElement.width > this.W + 1 ? 1 : 0;
        nu.uAccent.value = (this.R || REALISTE).accent;
        r.setRenderTarget(null);
        r.clear(true, true, true);
        this.nettetePass.render(r, null);
      } else {
        r.setRenderTarget(null);
        r.clear(true, true, true);
        this.compReelPass.render(r, null);
      }
      // carte 3D (carte3d/brumeCarte.js) : brouillard de découverte par-dessus l'image finale
      this.calqueCarte?.(r, camera, this.sceneRT.depthTexture);
      if (overlayScene) {
        r.clearDepth();
        r.render(overlayScene, camera);
      }
      return;
    }

    // 3. peinture
    let paintTex = this.sceneRT.textures[0];
    if (s.paint) {
      this.updateKernel();
      const tx = 1 / this.PW;
      const ty = 1 / this.PH;
      if (this.q.aniso) {
        this.tensorPass.u.tSrc.value = this.sceneRT.textures[0];
        this.tensorPass.u.uTexel.value.set(tx, ty);
        this.tensorPass.render(r, this.tensorRT);
        this.blurPass.u.tSrc.value = this.tensorRT.texture;
        this.blurPass.u.uDir.value.set(tx, 0);
        this.blurPass.render(r, this.blurRT);
        this.blurPass.u.tSrc.value = this.blurRT.texture;
        this.blurPass.u.uDir.value.set(0, ty);
        this.blurPass.render(r, this.blurRT2);
        this.kuwaPass.u.tSrc.value = this.sceneRT.textures[0];
        this.kuwaPass.u.tTensor.value = this.blurRT2.texture;
        this.kuwaPass.u.uTexel.value.set(tx, ty);
        this.kuwaPass.u.uRadius.value = this.q.radius * s.paintStrength;
        this.kuwaPass.render(r, this.paintRT);
      } else {
        this.kuwaSimplePass.u.tSrc.value = this.sceneRT.textures[0];
        this.kuwaSimplePass.u.uTexel.value.set(tx, ty);
        this.kuwaSimplePass.u.uRadius.value = Math.round(this.q.radius * s.paintStrength);
        this.kuwaSimplePass.render(r, this.paintRT);
      }
      paintTex = this.paintRT.texture;
    }

    // 4. composition finale
    const cu = this.compPass.u;
    cu.tPaint.value = paintTex;
    cu.tScene.value = this.sceneRT.textures[0];
    cu.tNormal.value = this.sceneRT.textures[1];
    cu.tDepth.value = this.sceneRT.depthTexture;
    cu.uNear.value = camera.near;
    cu.uFar.value = camera.far;
    cu.uOutline.value = s.outline;
    cu.uPaper.value = s.paper;
    cu.uWobble.value = s.wobble;
    cu.uFocusDim.value = this.focusDim;
    cu.uPool.value = s.paint ? 1 : 0;
    cu.uSharp.value = s.paint ? (s.sharp ?? 0.6) : 0;
    cu.uPaintTexel.value.set(1 / this.PW, 1 / this.PH);
    r.setRenderTarget(null);
    r.clear(true, true, true);
    this.compPass.render(r, null);
    this.calqueCarte?.(r, camera, this.sceneRT.depthTexture);

    // 5. calque superposé (pluie, neige) dessiné sans peinture
    if (overlayScene) {
      r.clearDepth();
      r.render(overlayScene, camera);
    }
  }

  // Capture du canvas (rend une image puis lit le tampon)
  capture(scene, camera, overlayScene) {
    this.render(scene, camera, overlayScene);
    return this.renderer.domElement.toDataURL('image/png');
  }
}
