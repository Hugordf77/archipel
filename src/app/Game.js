import * as THREE from 'three';
import { World } from '../world/World.js';
import { Pipeline } from '../render/Pipeline.js';
import { U, ORIGIN } from '../core/globals.js';
import { IslandManager } from '../world/islands/IslandManager.js';
import { IslandFauna } from '../entities/fauna/islandFauna.js';
import { Habitants } from '../world/pnj/Habitants.js';
import { Habillage } from '../world/decor/Habillage.js';
import { ILES, ILE_BY_ID, zoneAt } from '../world/islands/regions.js';
import { rebondSol, paletteHerbe } from '../world/islands/biomes.js';
import { HerbeLoin } from '../render/herbe/herbeLoin.js';
import { IlesCelestes } from '../world/ciel/IlesCelestes.js';
import { IlesPosees } from '../world/ciel/IlesPosees.js';
import { Capitale } from '../world/ciel/capitale/Capitale.js';
import { POI_LABELS } from '../world/islands/gen/pois.js';
import { mulberry32 } from '../core/random.js';
import { Sailing } from '../entities/Sailing.js';
import { AirRide } from '../entities/AirRide.js';
import { BOATS } from '../models/boats/bateaux.js';
import { reveal } from '../world/fog.js';
import { worldLimit } from '../world/archipel.js';
import { BUFFLE_CAMP, DEPART, GOLEM, MOBILIER, PORT, RONDE_GOLEM, VILLE } from '../world/depart.js';
import { PlaceDepart } from '../world/PlaceDepart.js';
import { CameraRig } from './CameraRig.js';
import { Input } from '../core/Input.js';
import { GamepadInput } from '../core/Gamepad.js';
import { LocoFeedback } from '../entities/locomotion/feedback.js';
import { Character } from '../entities/character/Character.js';
import { Player } from '../entities/Player.js';
import { Owl } from '../entities/Owl.js';
import { Cheval } from '../entities/cheval/Cheval.js';
import { Golem } from '../entities/golem/Golem.js';
import { Buffle } from '../entities/buffle/Buffle.js';
import { CameraCoups } from '../gameplay/cameraCoups.js';
import { A_TERRE } from '../entities/combat/adversaire.js';
import { cameraDuel, majDuel, rythmeDuel } from '../gameplay/duel.js';
import { Portrait } from '../gameplay/portrait.js';
import { EffetsBuffle } from '../gameplay/effetsBuffle.js';
import { affronte } from '../audio/musique.js';
import { CITE } from '../world/cite/plan.js';
import { REVERS } from '../entities/golem/revers.js';
import { VoixEnfant } from '../gameplay/VoixEnfant.js';
import { Chenes } from '../world/chenes/Chenes.js';
import { BUISSON } from '../world/chenes/buissons.js';
import { Sapins } from '../world/sapins/Sapins.js';
import { SousBois } from '../world/sapins/SousBois.js';
import { AirBois, boisAutour } from '../world/sapins/airBois.js';
import { Aiguilles } from '../world/sapins/Aiguilles.js';
import { chuteVue } from '../world/sapins/chute.js';
import { Blocs } from '../world/massif/Blocs.js';
import { COUCHE } from '../world/edition/terrain.js';
import { BUISSONS, CHENES, SAPINS } from '../world/arbres.js';
import { Interactions } from '../gameplay/Interactions.js';
import { Collectibles, KINDS } from '../gameplay/collectibles.js';
import { Inventory } from '../gameplay/Inventory.js';
import { Gather } from '../gameplay/Gather.js';
import { arme, armeCombat, rangementDos } from '../gameplay/armes.js';
import { RouletteArmes } from '../ui/rouletteArmes.js';
import { pickGround, projectCurved, groundAt, blockedByObstacle, setWaterProvider, obstacleAt, waterDepth, distanceMer, solCharge, setGroundRef } from '../world/navigation.js';
import { loadSave, writeSave } from '../core/db.js';
import { migrate, todayKey, relinkDiscoveries } from '../core/state.js';
import { Decor, CATALOG, nearbyStations } from '../gameplay/decor.js';
import { Poses } from '../gameplay/poses.js';
import { Vie } from '../gameplay/Vie.js';
import { Combat } from '../gameplay/Combat.js';
import { Verrou } from '../gameplay/Verrou.js';
import { Creation, TOUCHE_MODE } from '../gameplay/creation/Creation.js';
import { Chemins } from '../world/chemins/Chemins.js';
import { Balises } from '../world/chemins/Balises.js';
import { UI } from '../ui/UI.js';
import { h } from '../ui/dom.js';
import { openShopPanel } from '../ui/shopPanel.js';
import { openLogbookPanel, openMapPanel, openCartographerPanel } from '../ui/explorePanels.js';
import { Carte3D } from '../carte3d/Carte3D.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { Weather } from '../world/env/weather.js';
import { ChaleurVolcan } from '../world/volcan/Chaleur.js';
import { openSettingsPanel } from '../ui/settingsPanel.js';
import { Hotbar } from '../ui/inventoryUI.js';
import { openInventoryScreen } from '../ui/inventoryScreen.js';
import { openMirrorPanel } from '../ui/mirrorPanel.js';
import { seasonOf, seasonSnow } from '../world/env/season.js';
import { Particules } from '../world/env/particules.js';
import { PetiteFaune } from '../entities/fauna/PetiteFaune.js';
import { Chateau } from '../world/env/chateau.js';
import { Taverne } from '../world/env/taverne.js';
import { Lointain } from '../world/env/lointain.js';
import { VUE } from '../world/env/portee.js';
import { Falaises } from '../world/relief/falaises.js';
import { Titre, titreAPasser } from './Titre.js';
import { cacherChargement, imageFluide } from '../ui/chargement.js';
import { APPAREIL, bornerImages, surveillerImage } from '../core/appareil.js';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export class Game {
  constructor(root) {
    this.root = root;
    this.canvas = root.querySelector('#scene');
    this.uiRoot = root.querySelector('#ui');
    this.dirty = false;
    this.saveTimer = 0;
    this.clock = new THREE.Clock();
    this.mode = 'free';
    this._v = new THREE.Vector3();
    this._lf = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  async init() {
    // --- rendu ---
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    // Android : images bornées, et relance plus légère si la puce graphique lâche (core/appareil.js)
    bornerImages(this.renderer);
    surveillerImage(this.canvas, () => this.state && this.saveNow());
    // l'archipel fait 6 × 4 km : les repères (Sommet givré, volcan) se voient de l'autre bout
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, VUE.plan);
    this.world = new World();
    // contenu du monde en coordonnées absolues (le groupe racine porte l'origine flottante)
    this.scene = this.world.root;
    this.pipeline = new Pipeline(this.renderer);
    // carte de la voûte nocturne : une passe de shader, une fois
    this.world.sky.prepare(this.renderer);
    this.pipeline.nuages = this.world.sky.nuages;
    this.pipeline.aurores = this.world.sky.aurores;
    this.rig = new CameraRig(this.camera);
    // cadrage de jeu par défaut
    this.defaultCam = { dist: 14, pitch: 0.56 };
    this.rig.distance = this.rig.cur.distance = this.defaultCam.dist;
    this.rig.pitch = this.rig.cur.pitch = this.defaultCam.pitch;
    // plancher de la caméra : relief, plus la saillie des corniches de falaise (décor seulement)
    // relief, et murs du château-cité : la caméra passe au-dessus ou se rapproche au lieu d'entrer dans une maison
    this.rig.groundFn = (x, z) => Math.max(groundAt(x, z).y + (this.falaises?.surelevation(x, z) || 0), this.chateau?.batisse.dessus(x, z) ?? -Infinity, this.capitale?.dessus(x, z) ?? -Infinity, this.taverne?.dessus(x, z) ?? -Infinity);

    // --- sauvegarde ---
    const brut = await loadSave();
    // une partie existe-t-elle ? (« Continuer » sur l'écran-titre)
    this.saveExiste = !!brut;
    this.state = migrate(brut);
    this.audio = new AudioEngine(this.state.settings.volumes);

    // --- archipel : les îles du monde ouvert (archipel.js), sections comprises ---
    this.islands = new IslandManager({
      root: this.world.root,
      leafTex: this.world.leafTex,
      onDiscover: (desc) => this.discoverIsland(desc),
      // différences de sauvegarde : récoltes (identifiants stables) et terrassements
      hiddenItems: (id) => [...Object.keys(this.state.harvest?.[id] || {}), ...(this.poses?.retiresDe(id) || [])],
      // lieux générés retirés en mode Création (données du monde : src/world/poses.json)
      lieuxRetires: (id) => this.poses?.lieuxRetiresDe(id) || null,
      terraDiffs: (id) => this.state.terra?.[id] || null,
      onNear: (e, on) => this.onIslandNear(e, on),
      onPoi: (e, p) => this.discoverPoi(e, p),
    });
    setWaterProvider((x, z) => this.islands.waterLevelAt(x, z));
    // herbe en tapis : anneaux de brins autour du joueur, coupés au champ de la caméra
    this.islands.herbe.camera = this.camera;
    // et des touffes de la fin du tapis à 290 m
    this.herbeLoin = new HerbeLoin({ id: this.islands.terrainId, herbe: this.islands.herbe });
    this.islands.posJoueur = () => this.player?.pos;
    this.pipeline.onSlow = () => this.islands.herbe.stepDown();
    this.pipeline.onFast = () => this.islands.herbe.stepUp();
    this.pipeline.avantScene = (r, camera) => {
      if (this.taverne?.clos) return; // dans la salle, porte fermée : pas d'herbe en vue
      this.islands.herbe.cuire(r, camera);
      this.herbeLoin.cuire(r, camera);
    };
    this.relinkDiscoveries();
    for (const id of Object.keys(this.state.explorer.islands)) this.islands.discovered.add(id);
    for (const id of Object.keys(this.state.explorer.pois || {})) this.islands.seenPois.add(Number(id));

    // --- navigation ---
    // îles célestes : îles flottantes du nord, marchables (sol : navigation.js, cielSous)
    this.ciel = new IlesCelestes({ root: this.world.root, mats: this.islands.mats });
    // îles du ciel posées en mode Création (src/world/ciel.json), lues avant la mise en place du joueur
    this.cielPose = new IlesPosees({ root: this.world.root, ciel: this.ciel });
    // capitale céleste : grande île-cité au nord du Plateau venté, où l'on se pose et marche
    this.capitale = new Capitale({ root: this.world.root, joueur: this.state.player });

    // --- personnages ---
    this.character = new Character(this.state.avatar);
    this.scene.add(this.character.root);
    // la poussière est calculée en coordonnées de scène (locales)
    this.world.scene.add(this.character.dust);
    this.world.scene.add(this.character.foam);
    this.player = new Player(this.character);
    const p = this.state.player;
    this.recenter(p.x, p.z);
    setGroundRef(Number.isFinite(p.y) ? p.y + 1 : 0);
    this.player.place(p.x, p.z, Math.PI);
    this.player.onStep = (surface, speed, pan) => { if (!this.taverne?.surPlanches()) this.audio?.step(surface, speed, pan); };
    this.rig.target.copy(this.player.pos);
    this.rig.focus.copy(this.player.pos);

    // bateau du joueur et navigation
    this.sailing = new Sailing(this);
    this.airRide = new AirRide(this);


    // --- interactions ---
    this.buildClickMarker();
    this.interactions = new Interactions();
    this.registerInteractions();
    // mobilier du départ (échoppe, hibou, miroir, banc) et port du bateau : posés quand leur île est chargée
    this.placeDepart = new PlaceDepart({ world: this.world, surVille: (r) => this.installerVille(r), surPort: (r) => this.installerPort(r) });
    this.collectibles = new Collectibles(this.scene, this.interactions, (item) => this.pickUp(item));

    // --- interface ---
    this.ui = new UI(this.uiRoot, this);
    this.ui.setShells(this.state.shells);
    // vie du joueur (demi-cœurs) et sa jauge, seul élément permanent de l'interface épurée
    this.vie = new Vie(this);
    this.ui.setHud(this.state.settings.hud, this.state.settings.minicarte);
    this.ui.coeurs.regler(this.vie.pv, this.vie.max);
    // La récolte et l'inventaire étaient présents dans le projet mais n'étaient
    // pas encore connectés à la boucle principale.
    this.inv = new Inventory(this.state.bag);
    this.state.sel = Number.isInteger(this.state.sel) ? Math.max(0, Math.min(7, this.state.sel)) : 0;
    this.inv.onChange = () => {
      this.state.bag = this.inv.serialize();
      this.markDirty();
      this.hotbar?.render();
    };
    this.hotbar = new Hotbar(this);
    // roulette d'armes : Tab ou L1 maintenus (ui/rouletteArmes.js, gameplay/armes.js)
    this.roulette = new RouletteArmes(this);
    this.character.porterArme(rangementDos(this.state.player.arme));
    this.gather = new Gather(this);
    // faune des îles générées
    this.islands.fauna = new IslandFauna(this);
    // habitants (PNJ) : déambulent autour de leurs bourgs, regardent le joueur quand ils le voient
    // retirés du monde le 17/12/2026 (demande de l'utilisateur) ; presents: true pour les faire revenir
    this.habitants = new Habitants(this, { presents: false });
    // périmètres réglés en mode Création (src/world/bourgs.json, relu sur le disque en dev)
    this.habitants.charger().catch((e) => console.warn('[bourgs]', e));
    // cheval d'essai (modèle Meshy, rig repris : scripts/modeles/cheval/preparer.py) : erre dans un pré près
    // du départ (installerCheval, une fois le relief chargé)
    this.cheval = new Cheval({ root: this.world.root });
    // golem de pierre (scripts/modeles/golem/blender) : gardien à l'entrée de la ville (installerVille)
    this.golem = new Golem({ root: this.world.root });
    // guerrier buffle (scripts/modeles/buffle/blender) : premier ennemi, dans son camp (installerVille)
    this.buffle = new Buffle({ root: this.world.root });
    this.cameraCoups = new CameraCoups(); // la caméra joue les coups
    this.portrait = new Portrait(this); // gros plan au ralenti sur un coup puissant
    this.effetsBuffle = new EffetsBuffle(this); // traînée de la hache, herbe fauchée, poussière, onde
    // vieux chênes (scripts/modeles/chene/blender), seuls arbres de la carte (world/arbres.js)
    this.chenes = new Chenes({ root: this.world.root, arbres: CHENES });
    this.chenes.semerZone(COUCHE); // terres nouvelles de l'Atelier du monde
    // grands sapins (scripts/modeles/sapin/blender), au pied de la Grande Chaîne ; le relief retouché les repose avec les chênes
    this.sapins = new Sapins({ root: this.world.root, arbres: SAPINS });
    this.sousBois = new SousBois({ root: this.world.root, pousseurs: this.islands.herbe?.shared?.uPushers });
    this.airBois = new AirBois(); // brume, rayons et sons du bois
    // buissons au pied des chênes et en fourrés : feuilles du même fichier
    this.buissons = new Chenes({ root: this.world.root, arbres: BUISSONS, espece: BUISSON });
    this.chenes.heritiers = [this.buissons, { installer: (gltf) => this.capitale.installerArbres(gltf) }];
    this.blocs = new Blocs({ root: this.world.root }); // éboulis et rochers autour de la Grande Chaîne
    this.chenes.compagnons = [this.sapins, this.sousBois, this.airBois, this.buissons, this.blocs];
    this.fade = h('div', { class: 'paper-fade' });
    document.body.append(this.fade);
    // rouge des dégâts : bords de l'écran (blessure)
    this.rouge = h('div', { class: 'degats-ecran' });
    document.body.append(this.rouge);

    // --- décorations, météo ---
    this.decor = new Decor(this);
    this.decor.sync();
    // modifications du monde (données versionnées, hors sauvegarde) : modèles du catalogue posés à la main
    // et éléments générés retirés (src/world/poses.json), chemins au sol (src/world/chemins.json)
    this.poses = new Poses(this);
    this.poses.charger().catch((e) => console.warn('[poses]', e));
    this.chemins = new Chemins(this);
    this.chemins.charger().catch((e) => console.warn('[chemins]', e));
    this.balises = new Balises(this); // sentiers de montagne : panneaux, bancs, cairns
    // habillage des bourgs : lierre, fleurs, cordes à fanions, rigoles (world/decor/Habillage.js)
    this.habillage = new Habillage(this);
    // mode Création (dev, touche K) : vol libre et outils d'édition du monde, sauvegarde verrouillée
    this.creation = new Creation(this);
    // carte 3D (M) : la vue d'oiseau du vrai monde (carte3d/Carte3D.js) ; la carte 2D reste dans le menu (Échap)
    this.carte3d = new Carte3D(this);
    this.weather = new Weather(this.overlayScene);
    // lumière magmatique du cratère du volcan, dessinée par-dessus la peinture (calque superposé)
    this.chaleurVolcan = new ChaleurVolcan({ scene: this.overlayScene, root: this.world.root });
    // poussière dorée et lucioles (par-dessus la peinture, cachées par le décor)
    this.particules = new Particules(this.overlayScene);
    this.aiguilles = new Aiguilles(this.overlayScene);
    // sauterelles, volées de passereaux et moucherons des prés, qui réagissent au joueur
    this.petiteFaune = new PetiteFaune({ racine: this.world.root, calque: this.overlayScene, herbe: this.islands.herbe, audio: this.audio });
    // tornade noire à éclairs rouges (prototype, décor seul) : retirée le 20/12/2026 à la demande de l'utilisateur
    // (« enlève le tourbillon ») ; le module reste (world/env/tornade.js), il suffit de la recréer ici
    this.tornade = null;
    // château-cité du Sommet (MON-015) : repère central, dessiné en permanence sur son éperon
    this.chateau = new Chateau(this.world.scene);
    // taverne « Au Lys Couronné », au nord-est du départ : chargée à l'approche
    this.taverne = new Taverne(this);
    // paysages lointains factices : trois anneaux de reliefs peints à 5,9 – 6,8 km, centrés sur la caméra
    this.lointain = new Lointain(this.world.scene);
    // parois des montagnes en roche stratifiée : matière et corniches (décor seulement ; world/relief/falaises.js)
    this.falaises = new Falaises(this.world.scene, this.islands, this.pipeline.settings);
    this.weather.setMode(this.state.settings.weather);
    this.refreshDay();

    // --- entrées ---
    this.input = new Input(this.canvas);
    // manette (DualSense, DualShock, Xbox…) : mêmes actions que le clavier
    this.pad = new GamepadInput(this);
    this.input.pad = this.pad;
    // sons, bouffées, vibrations et caméra de la locomotion
    this.locoFx = new LocoFeedback(this);
    // épée dans le monde : arc, traînée, herbe, cibles
    this.verrou = new Verrou();
    this.combat = new Combat(this);
    this.voixEnfant = new VoixEnfant(this); // l'enfant parle face au golem, sous-titré
    this.overlayScene.add(this.combat.trainee.mesh);
    this.onLocoEvent = (e) => this.locoFx.handle(e);
    this.input.onDrag = (dx, dy, bouton) => {
      if (this.carte3d?.actif) return this.carte3d.glisser(dx, dy, bouton);
      if (this.titre?.actif || this.creation?.captureGlisser) return;
      // devant le miroir, on fait pivoter le personnage plutôt que la caméra
      if (this.mirror) this.player.facing += dx * 0.012;
      else {
        this.rig.rotate(-dx * 0.006, dy * 0.004);
        this.sailing.lastDrag = performance.now();
      }
    };
    this.input.onWheel = (d) => {
      if (this.carte3d?.actif) return this.carte3d.molette(d);
      if (!this.titre?.actif) this.rig.zoom(d > 0 ? 1.08 : 0.93);
    };
    this.input.onClick = (x, y) => this.handleClick(x, y);
    this.input.onKey = (code, e) => this.handleKey(code, e);

    this.applySettings();
    const wake = () => this.audio.resume();
    // au relâchement aussi : Safari peut refuser le son à l'appui (pointerdown) et ne l'accorder qu'ensuite
    for (const geste of ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']) window.addEventListener(geste, wake);
    this.uiRoot.addEventListener('click', (e) => {
      if (e.target.closest('button')) this.audio.pop(1.15);
    });
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => this.onVisibility());
    window.addEventListener('pagehide', () => this.saveNow());
    this.resize();

    // écran-titre (Titre.js) : l'enfant adossé à un chêne ; la partie commence depuis son menu. ?titre=0, ou le rechargement d'une
    // nouvelle partie, le passe.
    if (!titreAPasser()) this.titre = new Titre(this, { sauvegarde: this.saveExiste });
    this.titre?.preparer();

    // les îles visibles depuis le départ sont prêtes avant le titre
    await this.islands.preload(this.player.pos.x, this.player.pos.z);
    this.poserJoueur();
    this.clock.start();
    this.renderer.setAnimationLoop(() => this.frame());
    if (import.meta.env.DEV) window.__ile = this.devTools();
    if (this.titre) this.titre.ouvrir();
    else {
      this.demarrerPartie();
      await imageFluide();
    }
    cacherChargement();
  }

  // La partie commence : tout de suite, ou depuis le menu de l'écran-titre
  demarrerPartie() {
    this.state.launches = (this.state.launches || 0) + 1;
    this.markDirty();
    if (!this.state.intro) {
      this.state.intro = true;
      this.markDirty();
      setTimeout(() => this.ui.toast('Bienvenue devant la ville ! Marche avec ZQSD ou les flèches.', { icon: 'leaf', duration: 5200 }), 800);
      setTimeout(() => this.ui.toast('Le hibou cartographe t\'attend à l\'entrée : l\'archipel est à explorer.', { icon: 'owl', duration: 5600 }), 3400);
    }
    // sauvegarde du temps de la petite île : dire une fois où tout est passé
    const D = this.state.demenagement;
    if (D) {
      delete this.state.demenagement;
      const rendu = D.decor || D.pousses ? ' Ce que tu avais posé sur la petite île t\'est rendu dans ton inventaire.' : '';
      setTimeout(() => this.ui.toast(`L'aventure part maintenant de la ville ; ton bateau t'attend au port, sur la plage au sud.${rendu}`, { icon: 'map', duration: 7000 }), 1200);
    }

    // une seule fois : le miroir pour choisir son apparence (fermable, rien de bloquant)
    if (!this.state.avatarIntro) {
      setTimeout(() => {
        if (!this.ui.panelOpen && !this.state.avatarIntro) this.openMirror({ first: true });
      }, this.state.launches <= 1 ? 6200 : 1200);
    }
  }

  // ---------------------------------------------------------------------------
  // Interactions du décor
  // ---------------------------------------------------------------------------
  registerInteractions() {
    const I = this.interactions;

    // le bateau : on embarque depuis la rive (ou à la nage)
    const boatItem = I.add({
      id: 'boat',
      pos: new THREE.Vector3(),
      radius: 4.2,
      priority: 0.6,
      label: () => `Embarquer (${BOATS[this.state.boat.type].name.toLowerCase()})`,
      enabled: () => !this.sailing?.aboard,
      action: () => this.sailing.board(),
    });
    this.boatItem = boatItem;
  }

  // Port (PlaceDepart) : s'asseoir au bout du ponton, rappeler le bateau
  installerPort({ ponton: P }) {
    const I = this.interactions;
    const B = PORT.bateau;
    I.add({
      id: 'pier',
      pos: new THREE.Vector3(P.x, P.h + 0.8, P.z1 - 0.3),
      approach: { x: P.x, z: P.z1 - 0.9 },
      radius: 1.8,
      label: 'Contempler la mer',
      action: () => this.player.sitAt({ x: P.x, z: P.z1 - 0.15, y: P.h + 0.2, facing: 0, pose: 'dangle', exit: { x: P.x, z: P.z1 - 1.2 } }),
    });
    I.add({
      id: 'pier-recall',
      pos: new THREE.Vector3(P.x, P.h + 0.9, P.z0 + 3),
      approach: { x: P.x, z: P.z0 + 3 },
      radius: 1.6,
      label: 'Appeler le bateau',
      enabled: () => this.sailing && !this.sailing.aboard && this.sailing.distanceTo(B.x, B.z) > 25,
      action: () => this.recallBoat(B.x, B.z, B.cap),
    });
  }

  // Entrée sud de la ville (PlaceDepart) : hibou cartographe, échoppe, miroir, banc ; le cheval d'essai à côté
  installerVille({ hibou, echoppe, miroir, banc }) {
    const I = this.interactions;
    this.owl = new Owl(hibou);
    this.scene.add(this.owl.root);
    I.add({
      id: 'owl',
      pos: hibou.perch.clone().add(new THREE.Vector3(0, 0.9, 0)),
      approach: hibou.devant,
      radius: 2.6,
      label: 'Parler au cartographe',
      action: () => this.openCartographer(),
    });
    I.add({
      id: 'shop',
      pos: new THREE.Vector3(echoppe.x, echoppe.y + 1.6, echoppe.z),
      approach: echoppe.devant,
      radius: 2.2,
      label: "L'échoppe : décos et vêtements",
      action: () => this.openShop(),
    });
    I.add({
      id: 'mirror',
      pos: new THREE.Vector3(miroir.x, miroir.y + 1.7, miroir.z),
      approach: miroir.devant,
      radius: 1.6,
      label: 'Se regarder dans le miroir',
      action: () => this.openMirror(),
    });
    I.add({
      id: 'bench',
      pos: new THREE.Vector3(banc.x, banc.y + 0.9, banc.z),
      approach: banc.devant,
      radius: 1.8,
      label: "S'asseoir sur le banc",
      action: () => this.player.sitAt({ x: banc.x, z: banc.z, y: banc.y + 0.44, facing: banc.cap, pose: 'sit', exit: banc.sortie }),
    });
    this.installerCheval();
    // chargé à part, comme le cheval : sans le fichier, le jeu tourne sans lui
    this.golem.poser(GOLEM).suivre(RONDE_GOLEM);
    this.golem.charger().catch((e) => console.warn('[golem]', e));
    this.buffle.poser(BUFFLE_CAMP);
    this.buffle.charger().then(() => this.combat.cibles.add(this.buffle.cible)).catch((e) => console.warn('[buffle]', e));
    this.chenes.pret = this.chenes.charger().catch((e) => console.warn('[chenes]', e));
    this.sapins.charger().catch((e) => console.warn('[sapins]', e));
    this.sousBois.charger().catch((e) => console.warn('[sous-bois]', e));
  }

  // Cheval d'essai : dans le pré au sud du départ ; chargé à part, le jeu tourne sans lui si le fichier manque
  installerCheval() {
    const pre = Cheval.prePres(DEPART.x, DEPART.z + 26);
    if (!pre) return;
    this.cheval.placer(pre.x, pre.z, Math.atan2(DEPART.x - pre.x, DEPART.z - pre.z));
    this.cheval.pre.r = pre.r;
    this.interactions.add({
      id: 'cheval',
      pos: this.cheval.ancre,
      approach: this.cheval.approche,
      radius: 2.6,
      label: 'Caresser le cheval',
      enabled: () => this.cheval.charge && this.cheval.etat !== 'fuite',
      action: () => {
        this.cheval.caresser(this.player);
        this.ui.toast('Le cheval souffle doucement dans ta main.', { icon: 'leaf' });
      },
    });
    this.cheval.charger().catch((e) => console.warn('[cheval]', e));
  }

  // ---------------------------------------------------------------------------
  // Boucle principale
  // ---------------------------------------------------------------------------
  frame() {
    const rawDt = this.clock.getDelta();
    // roulette d'armes ouverte : le monde ralentit (ui/rouletteArmes.js), la roulette garde le temps réel
    this.roulette?.update(Math.min(0.05, rawDt));
    const dt = Math.min(0.05, rawDt) * (this.titre?.actif ? 1 : this.roulette?.ralenti ?? 1) * (this.taverne?.rythme(rawDt) ?? 1) * rythmeDuel(this, rawDt);
    const st = this.state;
    this.fps = this.fps ? this.fps * 0.95 + (1 / Math.max(rawDt, 1e-3)) * 0.05 : 60;
    // jeu en pause (inventaire plein écran) : le monde n'est plus mis à jour ni redessiné,
    // l'image reste figée sous le voile ; seuls la manette et l'aperçu de l'écran tournent
    if (this.paused) {
      this.pad.poll(dt);
      this.pauseFrame?.(dt);
      return;
    }
    // écran-titre : fond noir, rien à dessiner ; puis le monde tourne derrière le menu, sans que la partie avance
    if (this.titre?.actif && !this.titre.frame(dt)) return;
    const titre = !!this.titre?.actif;
    // carte 3D ouverte : le monde est en pause, la carte a sa caméra et son image (carte3d/Carte3D.js)
    if (this.carte3d?.actif) {
      this.pad.poll(dt);
      this.carte3d.frame(dt, rawDt);
      return;
    }
    this.pipeline.adapt(rawDt * 1000);

    // machine lente : au-delà de 0,05 s par image, le monde ralentit. Contre le buffle, le combat garde sa vraie vitesse
    if (rawDt > 0.05 && !titre && this.effetsBuffle?.duel()) this.pasCombat((Math.min(rawDt, 0.1) - 0.05) * (dt / 0.05));

    // joueur (mi-clos après 23 h)
    const hour = this.world.dayCycle.hour;
    this.character.sleepy = hour >= 23 || hour < 5;
    if (!titre) this.pad.poll(dt);
    this.sailing.update(dt, this.input);
    const intent = titre ? null : this.buildIntent();
    // mode Création : vol libre à la place de la locomotion (ni gravité, ni dégâts, ni endurance)
    if (this.creation?.actif) this.creation.voler(dt);
    else if (this.airRide.riding) this.airRide.update(dt, this.input);
    else {
      this.taverne?.avant(dt);
      this.player.update(dt, intent);
    }
    this.taverne?.apres(dt);
    this.airRide.preparer(dt);
    this.consumeLocoEvents();
    if (!titre) this.combat.update(dt);
    this.locoFx?.update(dt);
    if (this.aPoser) this.poserJoueur();
    this.updateGrass(dt);
    this.rig.followVelocity.copy(this.player.vel);
    this.rig.followSpeed = this.player.actualSpeed;
    this.rig.followWater = this.player.swimming;
    // sur un tronc : la caméra tourne avec le personnage autour de l'axe
    const L = this.player.loco;
    // (sur un mur, elle reste de trois quarts derrière lui)
    const onTrunk = !this.airRide.riding && this.player.climbing;
    this.rig.climbFollow(onTrunk, L.climbTheta, L.state === 'CLIMB_TOP');
    if (!titre && !this.creation?.actif) this.gather?.update(dt);
    this.islands.fauna?.update(dt, this.player);
    this.habitants?.update(dt, this.player);
    this.cheval?.update(dt, this.player);
    if (!titre) this.golem?.update(this.player.pos, dt, this.touchable());
    if (this.golem?.evenements.length) {
      for (const e of this.golem.evenements.splice(0)) {
        if (e.type === 'arme') this.golemArme = true; // musique (updateAudio)
        if (e.type === 'touche') {
          // esquivé (roulade, salto) : le coup passe
          const a = Math.atan2(e.dirX, e.dirZ) + (Math.random() * 2 - 1) * REVERS.ecart;
          const f = 0.88 + Math.random() * 0.24;
          if (!this.player.projeter(Math.sin(a), Math.cos(a), REVERS.vol * f, REVERS.envol * f)) continue;
          this.vie?.projete(e.y, REVERS.degats);
        }
        this.voixEnfant.golem(e, e.type === 'touche'); // avant le cri du choc, qui le coupe
        this.locoFx.golem(e);
      }
    }
    if (!titre) this.majBuffle(dt);
    this.portrait.update(dt);
    this.chenes?.update(this.player.pos, dt, this.camera);
    this.buissons?.update(this.player.pos, dt, this.camera);
    this.sapins?.update(this.player.pos, dt, this.camera);
    this.blocs?.update(this.player.pos, this.camera);
    this.sousBois?.update(this.player.pos, this.camera);
    this.bois = boisAutour(this.player.pos.x, this.player.pos.z);
    this.pipeline.bois += (this.bois - this.pipeline.bois) * Math.min(1, dt * 1.5); // l'œil s'habitue
    this.airBois.update(this.player.pos, this.world.dayCycle.hour, this.weather.rain);
    this.petiteFaune?.update(dt, this.player, this.camera, { pluie: this.weather.rain, aPied: !this.airRide.riding && !this.sailing.aboard && !this.creation?.actif });
    if (this.player.swimming && !this.creation?.actif) this.swimCurrent(dt);
    if (!titre) {
      this.vie?.update(dt);
      this.voixEnfant.update(dt);
    }

    // caméra
    if (this.rig.mode === 'follow') {
      if (this.sailing.aboard) this.sailing.updateCamera(dt);
      else this.rig.target.set(this.player.pos.x, this.player.pos.y + 0.3, this.player.pos.z);
    } else if (this.rig.mode === 'portrait') {
      this.updatePortrait();
    }
    // le panneau du miroir a été remplacé par un autre : on sort proprement
    if (this.mirror && this.ui.panel?.sheet !== this.mirror.sheet && this.mirror.sheet) this.exitMirror();
    // origine flottante : on recentre au-delà de 2 km
    const P = this.player.pos;
    if (Math.hypot(P.x - ORIGIN.x, P.z - ORIGIN.z) > 2000) this.recenter(P.x, P.z);
    // dans la salle d'un bâtiment visitable (poses du mode Création) : caméra d'intérieur
    this.rig.salle = this.rig.mode === 'follow' && !this.creation?.actif && !this.sailing.aboard && !this.airRide.riding ? this.taverne?.camera(dt) || this.poses?.salleA(P.x, P.y, P.z) || null : null;
    cameraDuel(this, rawDt);
    this.rig.update(dt);
    this.portrait.cadrer(this.camera);
    if (this.buffle?.charge) this.verrou.marquer(this.buffle, this.camera, this.ui.root);
    const f = this.rig.focus;
    const lf = this._lf.set(f.x - ORIGIN.x, f.y, f.z - ORIGIN.z);
    // ombres : centrées sur la cible, à sa hauteur (sur le Plateau venté, à 60 m, un centre à y = 1 laissait le sol hors du volume d'ombre).
    // Cette ligne avait disparu le 22/10 (commit ace1d3f, remplacée par un second islands.update) : les
    // ombres restaient centrées sur l'origine flottante, jusqu'à 2 km du joueur.
    this.pipeline.shadowCenter.copy(lf);
    this.ciel.update(dt);
    this.cielPose.update(dt);

    // archipel
    this.islands.update(dt, P.x, P.z);
    this.herbeLoin.update(this.islands.entries, P.x, P.z);
    this.world.followOcean(lf.x, lf.z);
    this.placeDepart.update(P.x, P.z);
    if (this.lastPos && !titre) {
      const step = Math.hypot(P.x - this.lastPos.x, P.z - this.lastPos.z);
      if (step < 30) this.state.explorer.distance += step;
    }
    this.lastPos = { x: P.x, z: P.z };

    // météo et monde
    this.weather.update(dt, lf);
    this.world.rain = this.weather.rain;
    this.world.update(dt, this.camera);
    this.updateAudio(dt);
    this.owl?.update(dt, this.player.pos);
    if (!titre && !this.creation?.actif) this.collectibles.update(dt);
    this.decor.update(dt, this.input.pointer, this.camera);
    this.poses?.update(dt);
    this.chemins?.update(dt, this.player.pos);
    this.balises?.update(dt, this.player.pos);
    this.habillage?.update(dt, this.player.pos);
    this.creation?.update(dt);
    this.updateClickMarker(dt);
    this.updateHooks?.forEach((fn) => fn(dt));
    this.taverne?.update(dt);

    // invite d'interaction et étiquettes du monde
    if (!titre) this.updatePrompt();
    this.updateOwlBubble();
    // noms des habitants au-dessus de leur tête, bulle de la conversation
    this.habitants?.etiquettes(this.camera, this.ui, { masquer: this.ui.panelOpen || !!this.titre?.actif });
    if (!titre) this.updateNavHud(dt);
    // masquée (réglage), la mini-carte n'est pas redessinée
    if (this.ui.minicarte && !titre) this.ui.minimap.update(dt);

    // HUD
    this.hudTimer = (this.hudTimer || 0) - dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.5;
      this.updateClock();
      if (todayKey() !== this.dayKey) this.refreshDay();
    }

    // rendu
    this.particules?.update(this.pipeline, this.camera, this.pipeline.settings.particules ?? 1);
    this.aiguilles.update(this.pipeline, this.bois > 0);
    this.petiteFaune?.avantRendu(this.pipeline, this.camera);
    this.tornade?.update(dt, this.camera);
    this.chateau?.update(this.camera, this.pipeline.shadowCenter, this.renderer);
    this.capitale?.update(this.camera, this.renderer, this.player.pos, dt);
    this.lointain?.update(this.camera, this.pipeline.settings.lointain);
    this.falaises?.update(this.camera, this.pipeline.settings.falaises);
    this.chaleurVolcan?.update(dt, this.camera, this.renderer, this.pipeline.sceneRT?.depthTexture);
    const dessiner = () => this.pipeline.render(this.world.scene, this.camera, this.overlayScene);
    if (this.taverne) this.taverne.dessiner(dessiner);
    else dessiner();

    // sauvegarde différée (au titre, la position de la partie reste celle d'avant)
    if (titre) return;
    // jamais une position sur un tronc : Player donne alors le pied de l'arbre
    const sp = this.player.savePosition ? this.player.savePosition(this._savePos ||= { x: 0, z: 0 }) : this.player.pos;
    st.player.x = sp.x;
    st.player.z = sp.z;
    // hauteur : retrouver le dessus d'une île céleste au chargement (sinon la mer en dessous)
    st.player.y = Math.round(this.player.pos.y * 10) / 10;
    this.saveTimer -= dt;
    if (this.dirty && this.saveTimer <= 0) this.saveNow();
  }

  updatePrompt() {
    this.nearPnj = null;
    if (this.airRide?.riding) {
      this.nearItem = null;
      this.nearAnimal = null;
      // en vol, en chute libre et dans la scène de l'oiseau : l'image reste nue (les touches sont dites en montant, AirRide.js)
      this.ui.hidePrompt();
      return;
    }
    if (this.sailing.aboard) {
      // à bord : on propose de débarquer quand une plage est à portée
      this.landT = (this.landT || 0) - 1;
      if (this.landT <= 0) {
        this.landT = 12;
        this.landSpot = Math.abs(this.sailing.speed) < 2.5 ? this.sailing.landingSpot() : null;
      }
      this.nearItem = null;
      if (!this.landSpot || this.ui.panelOpen) {
        this.ui.hidePrompt();
        return;
      }
      const p = projectCurved(this._v2.set(this.landSpot.x, groundAt(this.landSpot.x, this.landSpot.z).y + 0.6, this.landSpot.z), this.camera, window.innerWidth, window.innerHeight, this._v);
      if (p.visible) this.ui.showPrompt('Débarquer', p.x, p.y);
      else this.ui.hidePrompt();
      return;
    }
    // sur un tronc : ni objet, ni animal, ni récolte à portée (✕ saute du tronc, □ ne coupe pas l'arbre)
    if (this.ui.panelOpen || this.decor?.placing || this.player.mode === 'seated' || this.player.mode === 'action' || this.player.climbing) {
      this.ui.hidePrompt();
      this.nearItem = null;
      this.nearAnimal = null;
      return;
    }
    const it = this.interactions.nearest(this.player.pos, this.player.facing);
    this.nearItem = it;
    this.nearAnimal = null;
    // un habitant tout près : on peut lui parler (E), puis passer à la réplique suivante
    this.nearPnj = !it && !this.creation?.actif ? this.habitants?.proche(this.player.pos, this.player.facing) : null;
    if (this.nearPnj) {
      const h = this.nearPnj;
      const r = this.habitants.replique();
      const label = r?.h === h ? (r.derniere ? 'Au revoir' : 'Suite') : `Parler à ${h.nom}`;
      // pendant la conversation, l'invite passe sous le PNJ (la bulle est au-dessus de son nom)
      const y = r?.h === h ? h.y + 0.2 : h.y + ((h.pnj || h.loin)?.prop.hauteur ?? 1.7) + 0.95;
      const p = projectCurved(this._v2.set(h.x, y, h.z), this.camera, window.innerWidth, window.innerHeight, this._v);
      if (p.visible) {
        this.ui.showPrompt(label, p.x, r?.h === h ? p.y + 40 : p.y - 8);
        return;
      }
    }
    if (!it && this.gather?.target) {
      const p0 = this.gather.promptPos();
      const p = p0 && projectCurved(this._v2.set(p0.x, p0.y, p0.z), this.camera, window.innerWidth, window.innerHeight, this._v);
      if (p?.visible) {
        this.ui.showPrompt(this.gather.target.label, p.x, p.y - 8);
        return;
      }
    }
    if (!it) {
      // un animal tout près : on peut le caresser
      const an = this.buffle?.enCombat ? null : this.islands.fauna?.nearest(this.player.pos.x, this.player.pos.z, 2.2);
      if (an) {
        this.nearAnimal = an;
        const p = projectCurved(this._v2.set(an.x, an.y + an.def.scale * 1.1, an.z), this.camera, window.innerWidth, window.innerHeight, this._v);
        if (p.visible) {
          this.ui.showPrompt(`Caresser : ${this.islands.fauna.label(an).toLowerCase()}`, p.x, p.y - 8);
          return;
        }
      }
      this.ui.hidePrompt();
      return;
    }
    const p = projectCurved(it.pos, this.camera, window.innerWidth, window.innerHeight, this._v);
    if (!p.visible) {
      this.ui.hidePrompt();
      return;
    }
    this.ui.showPrompt(this.interactions.labelOf(it), p.x, p.y - 8);
  }

  updateOwlBubble() {
    const o = this.owl?.spot;
    if (!o) return;
    const d = Math.hypot(this.player.pos.x - o.devant.x, this.player.pos.z - o.devant.z);
    const show = d < 4.2 && !this.ui.panelOpen;
    if (show) {
      if (!this.owlLine) {
        const lines = ['Hou hou ! Le large t\'appelle ?', 'Mes cartes sont pleines de blancs…', 'Chaque île a son secret.'];
        this.owlLine = lines[Math.floor(Math.random() * lines.length)];
      }
      const pos = o.perch.clone().add(new THREE.Vector3(0, 1.9, 0));
      const p = projectCurved(pos, this.camera, window.innerWidth, window.innerHeight, this._v);
      this.ui.bubble('owl', this.owlLine, p.x, p.y, p.visible);
    } else {
      this.owlLine = null;
      this.ui.bubble('owl', null);
    }
  }

  updateClock() {
    const d = new Date();
    const h = this.world.dayCycle.hour;
    const hh = Math.floor(h);
    const mm = Math.floor((h - hh) * 60);
    const name = this.world.dayCycle.state.name || '';
    this.ui.setClock(`${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${name}`);
    if (this.decor?.placing) return;
    // l'aide ne s'affiche qu'aux 3 premières visites, ou si l'on reste immobile 20 s
    const idle = performance.now() - (this.input?.lastMove || 0) > 20000 && this.player.vel.lengthSq() < 0.01;
    const showHint = (this.state.launches || 0) <= 3 || idle;
    const hint = this.pad?.recent ? this.pad.hint() : 'ZQSD : courir · Maj : sprint · Alt : marcher · Espace : sauter · C : roulade · V : épée · X : garde (+ Espace : esquive) · Tab : armes · E : interagir · M : carte · glisser : tourner';
    this.ui.setHint(showHint ? hint : '');
  }

  // ---------------------------------------------------------------------------
  // Entrées
  // ---------------------------------------------------------------------------
  handleKey(code, e) {
    // écran-titre : le menu reçoit les touches (sauf sous le panneau des réglages)
    if (this.titre?.actif && !this.ui.panelOpen) return this.titre.touche(code, e);
    // roulette d'armes ouverte : ses touches d'abord ; ZQSD et flèches passent (elles visent, voir RouletteArmes.update)
    if (this.roulette?.ouverte) return this.roulette.touche(code, e);
    if (this.carte3d?.actif) return this.carte3d.touche(code, e);
    if (code === 'Escape') {
      if (this.ui.panelOpen) {
        if (this.ui.panel.dismissable !== false) this.ui.closePanel();
        return true;
      }
      if (this.player.mode === 'seated' && !this.player.locked) {
        this.player.stand();
        return true;
      }
      if (this.decor?.placing) {
        this.decor.cancelPlacement();
        return true;
      }
      if (this.creation?.actif) return this.creation.echap();
      // interface épurée : rien d'ouvert, Échap (le bouton Retour du téléphone) ouvre le menu à onglets
      if (!this.titre?.actif) {
        this.openInventory();
        return true;
      }
      return false;
    }
    if (this.ui.panelOpen) return false;
    if (e.repeat) return false;
    // mode Création (dev) : K bascule entre Aventure et Création ; en Création, ses touches passent d'abord
    if (import.meta.env.DEV && code === TOUCHE_MODE && !e.repeat && !e.ctrlKey && !e.metaKey) {
      this.creation.basculer();
      return true;
    }
    if (this.creation?.actif) {
      const r = this.creation.touche(code, e);
      if (r !== undefined) return r;
    }
    if (code === 'KeyG') {
      this.airRide.summon();
      return true;
    }
    if (code === 'KeyF') {
      this.airRide.freeFall();
      return true;
    }
    if (code === 'KeyV') {
      if (this.peutCombattre()) this.player.attaquer();
      return true;
    }
    // B : technique, face à un ennemi verrouillé (après des coups : une suite)
    if (code === 'KeyB' && this.enDuel()) {
      this.player.technique();
      return true;
    }
    // Tab maintenu : roulette d'armes (relâcher prend l'arme visée)
    if (code === 'Tab') {
      if (this.peutChoisirArme()) {
        this.input.keys.add('Tab'); // la touche est consommée ici : on la note tenue pour la roulette
        this.roulette.ouvrir('clavier');
      }
      return true;
    }
    if (this.airRide.riding) {
      if (code === 'KeyE' || code === 'Enter') {
        if (this.airRide.flightPhase === 'freefall') {
          this.airRide.catchBird();
          return true;
        }
        this.airRide.requestLanding();
        return true;
      }
      // En vol, Espace et Ctrl pilotent l'altitude ; E reste l'action d'atterrissage.
      if (code === 'Space') return false;
    }
    if (this.decor?.placing) {
      if (code === 'KeyR') {
        this.decor.rotate();
        return true;
      }
      if (code === 'Delete' || code === 'Backspace') {
        this.decor.storePlacement();
        return true;
      }
    }
    // 1 à 8 : case de la barre rapide
    if (/^Digit[1-8]$/.test(code)) {
      this.hotbar.select(Number(code[5]) - 1);
      return true;
    }
    switch (code) {
      case 'KeyE':
      case 'Enter':
        return this.interactPrimary(true);
      // Espace saute (voir buildIntent) ; pendant la pêche, il ferre
      case 'Space':
        return this.gather?.fishing ? this.gather.strike() : false;
      case 'KeyJ':
        this.openJournal();
        return true;
      case 'KeyM':
        this.openMap();
        return true;
      case 'KeyP':
        this.openSettings();
        return true;
      case 'KeyI':
        this.openInventory();
        return true;
      // H (habits) : changer de tenue, à tout moment
      case 'KeyH':
        this.openInventory('tenue');
        return true;
      case 'KeyN':
        this.toggleMute();
        return true;
      default:
        return false;
    }
  }

  // Action principale (E, Entrée, ✕) : ferrer, débarquer, outil, caresser, interagir,
  // poser une station, se lever. allowTool = false : la manette garde □ pour l'outil
  // et ✕ saute quand il n'y a rien d'autre à faire.
  interactPrimary(allowTool = true) {
    if (this.gather?.fishing) return this.gather.strike();
    if (this.sailing.aboard) {
      this.sailing.disembark();
      return true;
    }
    // parler à un habitant (avant l'outil : un arbre derrière lui ne vole pas la conversation)
    if (this.nearPnj && !this.nearItem) {
      this.habitants.parler(this.nearPnj);
      this.audio?.pop?.(1.25);
      return true;
    }
    if (allowTool && this.gather?.target && !this.nearItem) {
      this.gather.act();
      return true;
    }
    if (this.nearAnimal && !this.nearItem) {
      this.petAnimal(this.nearAnimal);
      return true;
    }
    if (this.nearItem) {
      this.interact(this.nearItem);
      return true;
    }
    // Une station fabriquée se pose depuis la barre rapide, dans le même
    // mode de placement que les décorations achetées.
    if (this.gather?.selectedItem()?.station) {
      this.decor.startPlacement(this.gather.selectedItem().id);
      return true;
    }
    if (this.player.mode === 'seated' && !this.player.locked) {
      this.player.stand();
      return true;
    }
    return false;
  }

  // Épée, garde et esquives : à pied seulement (ni à bord, ni en vol, ni à la nage, ni assis, ni sur un tronc, ni
  // pendant une action, une pêche ou une pose de décor)
  // La roulette s'ouvre à pied ou à la nage, hors bateau, vol, placement, pêche, Création et miroir
  peutChoisirArme() {
    return !!this.roulette && !this.ui.panelOpen && !this.titre?.actif && !this.player.locked && !this.sailing.aboard
      && !this.airRide.riding && !this.decor?.placing && !this.gather?.fishing && !this.creation?.actif && !this.mirror;
  }

  // Arme choisie dans la roulette : gardée dans la sauvegarde ; une arme qui ne frappe pas range l'épée
  choisirArme(id) {
    const a = arme(id);
    this.state.player.arme = a.id;
    this.markDirty();
    this.character.porterArme(rangementDos(a.id));
    // (le geste de rangement, comme après 3 s sans coup : epeeEnMain.js)
    const e = this.character.epee;
    if (!a.combat && e?.sortie && e.rangeT < 0) e.rangeT = 0;
    this.audio?.pop(a.combat ? 1.25 : 0.95);
    this.ui.toast(a.combat ? `${a.nom} en main` : a.nom, { duration: 1600 });
  }

  peutCombattre() {
    const p = this.player;
    if (!armeCombat(this.state.player.arme)) return false;
    return !(p.locked || p.mode === 'action' || p.mode === 'seated' || p.climbing || p.swimming
      || this.sailing.aboard || this.airRide.riding || this.decor?.placing || this.gather?.fishing || this.creation?.actif || this.mirror);
  }

  // face à un ennemi verrouillé, épée permise
  enDuel() {
    return !!this.verrou?.pris && this.peutCombattre();
  }

  // Intention de déplacement de l'image : direction (relative à la caméra), allure,
  // appuis de saut et de roulade (clavier ou manette)
  buildIntent() {
    const I = (this._intent ||= { move: new THREE.Vector3(), stick: { x: 0, y: 0 }, sprint: false, walk: false, jump: false, jumpHeld: false, roll: false, guard: false, armed: true });
    const input = this.input;
    const blocked = this.ui.panelOpen || this.sailing.aboard || !!this.roulette?.ouverte;
    if (blocked) I.move.set(0, 0, 0);
    else input.moveVector(this.rig.forward, I.move);
    // axes bruts, indépendants de la caméra : sur un tronc, haut / bas = monter / descendre
    const ax = blocked ? null : input.axes();
    I.stick.x = ax ? ax.x : 0;
    I.stick.y = ax ? ax.y : 0;
    const k = input.keys;
    I.sprint = !blocked && input.run;
    I.walk = !blocked && (k.has('AltLeft') || k.has('AltRight'));
    const jump = input.consumeTap('Space') || this.pad.consume('jump');
    const roll = input.consumeTap('KeyC') || this.pad.consume('roll');
    I.jump = !blocked && jump && !this.gather?.fishing;
    I.roll = !blocked && roll && !this.decor?.placing;
    I.jumpHeld = k.has('Space') || this.pad.jumpHeld;
    I.armed = !blocked && this.peutCombattre();
    I.guard = I.armed && (k.has('KeyX') || !!this.pad.guard);
    this.verrou.dire(I);
    input.taps.clear();
    return I;
  }

  // Herbe en tapis : couchée sous le joueur, les animaux proches et le souffle de l'aigle qui vole
  // bas ; l'épée la fauche le long de son arc (gameplay/Combat.js, sans rien donner : la fibre reste aux touffes à récolter)
  updateGrass(dt) {
    const H = this.islands.herbe;
    const pool = (this._pushers ||= Array.from({ length: 8 }, () => ({ x: 0, z: 0, r: 0, s: 0 })));
    const list = (this._pushList ||= []);
    list.length = 0;
    const P = this.player.pos;
    const add = (x, z, r, s) => {
      const p = pool[list.length];
      p.x = x;
      p.z = z;
      p.r = r;
      p.s = s;
      list.push(p);
    };
    if (this.airRide.riding) {
      const alt = P.y - groundAt(P.x, P.z).y;
      if (alt < 10) add(P.x, P.z, 3.5, 1 - alt / 10);
    } else if (!this.sailing.aboard) add(P.x, P.z, 1.0, 1);
    // le buffle couche l'herbe sous lui, sous son fer, et tout autour quand il rugit
    this.effetsBuffle?.coucher(add);
    // écran-titre : le pré se couche aussi entre l'enfant assis et la caméra, qui le cachait
    this.titre?.coucher(add);
    const near = (this._nearAnimals ||= []);
    near.length = 0;
    for (const an of this.islands.fauna?.animals || []) {
      if (an.def.fly || an.def.insect || an.def.fish) continue;
      const d = Math.hypot(an.x - P.x, an.z - P.z);
      if (d < 25) near.push([d, an]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, an] of near) {
      if (list.length >= pool.length) break;
      add(an.x, an.z, 0.45 + (an.def.scale ?? 1) * 0.45, 1);
    }
    H.setPushers(list);
  }

  // Coup reçu : l'écran se borde de rouge et le personnage rougit un instant ; force de 0 à 1 (Vie.blesser)
  blessure(force) {
    const r = this.rouge;
    r.style.setProperty('--force', force.toFixed(2));
    r.classList.remove('on');
    void r.offsetWidth;
    r.classList.add('on');
    this.character.rougir(force);
  }

  // guerrier buffle : ses coups, ses bruits, et sa place parmi les cibles de l'épée
  pasCombat(dt) {
    this.pad.poll(0);
    this.player.update(dt, this.buildIntent());
    this.consumeLocoEvents();
    this.combat.update(dt);
    this.majBuffle(dt);
  }

  // (gameplay/duel.js, partagé avec l'arène d'essai)
  majBuffle(dt) {
    majDuel(this, dt);
  }

  // Le joueur peut-il recevoir un coup ? À pied, en aventure, aucun panneau ouvert, et pas déjà à terre
  touchable() {
    const P = this.player;
    if (!this.vie?.active || this.vie.ko || this.ui?.panelOpen || P.locked || P.swimming) return false;
    return (P.mode === 'free' || P.mode === 'goto' || P.mode === 'seated') && !A_TERRE.has(P.motor.state);
  }

  // Événements de locomotion de l'image (sons, poussière, vibrations, caméra)
  consumeLocoEvents() {
    const ev = this.player.events;
    if (!ev.length) return;
    for (const e of ev) {
      this.onLocoEvent?.(e);
      this.taverne?.evenement(e);
      this.vie?.evenement(e);
    }
    ev.length = 0;
  }

  handleClick(x, y) {
    if (this.carte3d?.actif) return this.carte3d.clic(x, y);
    if (this.ui.panelOpen || this.airRide?.riding || this.titre?.actif) return;
    this.audio?.resume();
    if (this.decor.placing) {
      this.decor.place();
      return;
    }
    if (this.creation?.actif) {
      this.creation.clic(x, y);
      return;
    }
    const it = this.interactions.pick(x, y, this.camera, window.innerWidth, window.innerHeight);
    if (it) {
      this.player.goTo(it.approach.x, it.approach.z, () => this.interact(it), it.stopDist ?? 0.35);
      this.showClickMarker(it.approach.x, it.approach.z);
      return;
    }
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, this.camera);
    const hit = pickGround(rc);
    if (hit && this.onGroundClick?.(hit)) return;
    if (hit && !this.player.locked) {
      this.player.goTo(hit.x, hit.z);
      this.showClickMarker(hit.x, hit.z);
    }
  }

  interact(item) {
    if (this.player.locked) return;
    this.audio?.resume();
    this.player.faceTowards(item.pos.x, item.pos.z);
    this.character.bounce(0.7);
    this.audio?.pop(1);
    item.action();
  }

  openInventory(tab = 'inventaire') {
    openInventoryScreen(this, tab);
  }

  stationsNear() {
    const p = this.player.pos;
    return nearbyStations(this.state.decor, p.x, p.z);
  }

  onCrafted(recipe) {
    this.markDirty();
    this.ui.toast(`${recipe.out ? 'Objet fabriqué' : 'Fabrication terminée'} !`, { icon: 'leaf' });
  }

  // ---------------------------------------------------------------------------
  // Petits retours visuels
  // ---------------------------------------------------------------------------
  buildClickMarker() {
    const g = new THREE.RingGeometry(0.22, 0.32, 24);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, depthWrite: false });
    this.marker = new THREE.Mesh(g, m);
    this.marker.visible = false;
    this.marker.renderOrder = 20;
    this.overlayScene = new THREE.Scene();
    this.overlayScene.add(this.marker);
    this.markerT = 0;
  }

  showClickMarker(x, z) {
    this.markerAbs = { x, z };
    this.marker.position.set(x - ORIGIN.x, groundAt(x, z).y + 0.04, z - ORIGIN.z);
    this.marker.visible = true;
    this.markerT = 0;
  }

  updateClickMarker(dt) {
    if (!this.marker.visible) return;
    this.markerT += dt;
    const k = this.markerT / 0.7;
    const s = 0.6 + Math.sin(Math.min(1, k) * Math.PI * 0.5) * 0.8;
    this.marker.scale.set(s, 1, s);
    this.marker.material.opacity = Math.max(0, 1 - k);
    // suit la courbure du monde
    const o = U.uCurveOrigin.value;
    const dir = U.uCurveDir.value;
    const a = this.markerAbs;
    this.marker.position.set(a.x - ORIGIN.x, 0, a.z - ORIGIN.z);
    const dx = this.marker.position.x - o.x;
    const dz = this.marker.position.z - o.z;
    const along = Math.max(dx * dir.x + dz * dir.y, 0);
    this.marker.position.y = groundAt(a.x, a.z).y + 0.04 - U.uCurvature.value * along * along;
    if (k >= 1) this.marker.visible = false;
  }

  // ---------------------------------------------------------------------------
  // Économie et ramassage
  // ---------------------------------------------------------------------------
  addShells(n, reason = '') {
    if (!n) return;
    this.state.shells = Math.max(0, this.state.shells + n);
    if (n > 0) this.state.shellsEarned = (this.state.shellsEarned || 0) + n;
    this.ui.setShells(this.state.shells, n);
    if (n > 0) this.audio?.coin();
    this.markDirty();
  }

  pickUp(item) {
    const k = KINDS[item.kind];
    this.player.playAction('pickup', 0.95, () => {});
    this.collectibles.remove(item);
    const c = this.state.collect;
    c.taken.push(item.id);
    c.totals[item.kind] = (c.totals[item.kind] || 0) + 1;
    if (item.kind === 'peche') {
      const left = this.inv.add('peche', 1);
      if (left) {
        this.addShells(k.value, 'tresor');
        this.ui.toast('Ton sac est plein : la pêche est échangée contre quelques coquillages.', { icon: 'sparkle' });
      } else {
        this.ui.pickup?.('peche', 1);
        this.ui.toast('Une pêche fraîche ajoutée à ton sac !', { icon: 'sparkle' });
      }
      this.audio?.pop(1.4);
    } else {
      setTimeout(() => {
        this.addShells(k.value, 'tresor');
        this.ui.toast(`Tu as trouvé ${item.kind === 'etoile' || item.kind === 'perle' ? 'une' : 'un'} ${k.name} !`, { icon: 'sparkle' });
        this.audio?.pop(1.4);
      }, 380);
    }
    this.markDirty();
  }

  refreshDay() {
    this.dayKey = todayKey();
    const c = this.state.collect;
    if (c.day !== this.dayKey) {
      c.day = this.dayKey;
      c.taken = [];
      this.markDirty();
    }
    this.collectibles.refresh(this.dayKey, c.taken);
    this.onNewDay?.();
  }

  // ---------------------------------------------------------------------------
  // Échoppe
  // ---------------------------------------------------------------------------
  openShop() {
    openShopPanel(this);
  }

  // Vignette d'une décoration (rendue une fois, mise en cache)
  decorThumb(type) {
    this.thumbs = this.thumbs || {};
    if (this.thumbs[type]) return this.thumbs[type];
    const def = CATALOG[type];
    const S = 160;
    const rt = new THREE.WebGLRenderTarget(S, S);
    const scene = new THREE.Scene();
    const obj = def.build();
    const o = U.uCurveOrigin.value.clone();
    obj.position.copy(o);
    obj.position.y = 0;
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const dist = Math.max(size.x, size.y, size.z) * 1.75 + 0.3;
    cam.position.set(center.x + dist * 0.55, center.y + dist * 0.45, center.z + dist * 0.75);
    cam.lookAt(center);
    const saved = { c: U.uCurvature.value, s: U.uShadowOn.value, f: U.uFogRange.value.clone() };
    U.uCurvature.value = 0;
    U.uShadowOn.value = 0;
    U.uFogRange.value.set(500, 600);
    const r = this.renderer;
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, cam);
    const px = new Uint8Array(S * S * 4);
    r.readRenderTargetPixels(rt, 0, 0, S, S, px);
    r.setRenderTarget(null);
    U.uCurvature.value = saved.c;
    U.uShadowOn.value = saved.s;
    U.uFogRange.value.copy(saved.f);
    rt.dispose();
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) img.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
    g.putImageData(img, 0, 0);
    this.thumbs[type] = c.toDataURL();
    return this.thumbs[type];
  }

  // ---------------------------------------------------------------------------
  // Exploration : journal de bord, carte, cartographe
  // ---------------------------------------------------------------------------
  openJournal() {
    openLogbookPanel(this);
  }

  // Nouvelle île en vue : notée dans le journal de bord (une section compte pour son île entière ;
  // les îlots sont notés sans annonce)
  discoverIsland(desc) {
    const ex = this.state.explorer;
    const ile = desc.parent ? ILE_BY_ID.get(desc.parent) : desc;
    if (!ile || ex.islands[ile.id]) return;
    ex.islands[ile.id] = { name: ile.name, biome: ile.biome, zone: ile.zone, x: Math.round(ile.x), z: Math.round(ile.z), r: Math.round(ile.r), t: Date.now(), pois: [], animals: [] };
    this.markDirty();
    if (ile.ilot) return;
    const n = Object.keys(ex.islands).filter((id) => !ILE_BY_ID.get(id)?.ilot).length;
    this.ui.toast(`Nouvelle île : ${ile.name} (${n} / ${ILES.filter((d) => !d.ilot).length})`, { icon: 'map', duration: 4200 });
    this.audio?.pop(1.3);
  }

  // Zone nommée sous le joueur : bandeau à l'entrée (après 2 s dans la zone, pour ne pas clignoter
  // sur une frontière) ; la minicarte affiche la zone courante
  updateZone(dt) {
    this.zoneT = (this.zoneT || 0) - dt;
    if (this.zoneT > 0) return;
    this.zoneT = 0.5;
    const P = this.player.pos;
    const zn = zoneAt(P.x, P.z);
    // lumière rebondie : couleur du sol du biome sous le joueur
    // en ville, celle des pavés (rebondSol)
    this.pipeline.rebondCible.setRGB(...rebondSol(zn ? zn.biome || 'prairie' : null, (x, z) => this.chemins.couvre(x, z), P.x, P.z));
    // sol sous l'herbe : le tapis du biome seul (ni pavés ni mer) ; au large, celui du dernier biome traversé
    if (zn) this.pipeline.solHerbeCible.setRGB(...paletteHerbe(zn.biome).sol);
    if (this.player.motor.grounded) this.pipeline.solCible = P.y;
    const id = zn?.id || null;
    if (id !== this.zoneCandidate) {
      this.zoneCandidate = id;
      this.zoneSince = performance.now();
      return;
    }
    if (id === this.zone?.id || performance.now() - this.zoneSince < 1500) return;
    this.zone = zn;
    this.ui.minimap.zone = zn;
    if (zn) this.ui.zoneBanner(zn.name, zn.sous);
  }

  // Ancienne génération : seules les îles notées qui existent encore gardent leur entrée
  relinkDiscoveries() {
    if (relinkDiscoveries(this.state)) this.markDirty();
  }

  // Un lieu découvert à pied : noté sur la carte et dans la fiche de l'île
  discoverPoi(e, p) {
    const ex = this.state.explorer;
    ex.pois ||= {};
    if (ex.pois[p.id]) return;
    const name = p.name || POI_LABELS[p.type] || p.label;
    ex.pois[p.id] = { name, type: p.type, x: Math.round(e.desc.x + p.x), z: Math.round(e.desc.z + p.z), island: e.desc.id };
    const isl = ex.islands[e.desc.id];
    if (isl) (isl.pois ||= []).push(p.id);
    this.markDirty();
    if (p.type !== 'cascade' || !Object.values(ex.pois).some((q) => q.type === 'cascade' && q.island === e.desc.id && q !== ex.pois[p.id])) {
      this.ui.toast(`Découverte : ${name}`, { icon: 'sparkle', duration: 3200 });
    }
  }

  petAnimal(an) {
    const f = this.islands.fauna;
    this.player.faceTowards(an.x, an.z);
    this.character.bounce(0.8);
    f.pet(an);
    this.audio?.pop(1.5);
    const ex = this.state.explorer;
    ex.animals ||= {};
    const first = !ex.animals[an.sp];
    ex.animals[an.sp] = (ex.animals[an.sp] || 0) + 1;
    // une section compte pour son île entière (discoverIsland)
    const isl = ex.islands[an.entry.desc.parent || an.entry.desc.id];
    if (isl && !(isl.animals ||= []).includes(an.sp)) isl.animals.push(an.sp);
    if (first) this.ui.toast(`Nouvelle rencontre : ${f.label(an).toLowerCase()} !`, { icon: 'sparkle', duration: 3000 });
    this.markDirty();
  }

  // Interactions des lieux d'une île au premier plan (coffres, tour de guet, barque à réparer…)
  onIslandNear(e, on) {
    const I = this.interactions;
    const ids = (e.interactionIds ||= []);
    for (const id of ids) I.remove(id);
    ids.length = 0;
    if (!on || !e.plan) return;
    const st = this.state;
    st.opened ||= {};
    const add = (item) => {
      I.add(item);
      ids.push(item.id);
    };
    const abs = (x, y, z) => new THREE.Vector3(e.desc.x + x, y, e.desc.z + z);
    for (const p of e.plan.pois) {
      const it = p.interact;
      if (!it) continue;
      const y = e.surf.height(it.x, it.z);
      if (it.kind === 'coffre') {
        add({ id: `poi:${p.id}`, pos: abs(it.x, y + 1, it.z), radius: 2.2, label: () => (st.opened[p.id] ? 'Coffre vide' : 'Ouvrir le coffre'), enabled: () => !st.opened[p.id], action: () => this.openChest(p.id, p.name || 'l\'épave') });
      } else if (it.kind === 'tour') {
        add({ id: `poi:${p.id}`, pos: abs(it.x, y + 1.5, it.z), radius: 3, label: 'Monter à la tour de guet', action: () => this.lookout(e.desc.x + it.x, e.desc.z + it.z) });
      } else if (it.kind === 'reparer') {
        add({ id: `poi:${p.id}`, pos: abs(it.x, y + 0.8, it.z), radius: 2.6, label: () => (st.opened[p.id] ? 'Barque réparée' : 'Réparer la barque (10 planches, 4 cordes)'), enabled: () => !st.opened[p.id], action: () => this.repairBoat(p.id) });
      } else if (it.kind === 'feu') {
        add({ id: `poi:${p.id}`, pos: abs(it.x, y + 0.8, it.z), radius: 2.4, label: 'S\'asseoir près du feu', action: () => this.player.sitAt({ x: e.desc.x + it.x + 1.5, z: e.desc.z + it.z, y: y + 0.3, facing: -Math.PI / 2, pose: 'sit', exit: { x: e.desc.x + it.x + 2.4, z: e.desc.z + it.z } }) });
      }
    }
    for (const m of e.plan.micro) {
      if (m.t === 'coffre_cache') {
        const y = e.surf.height(m.x, m.z);
        add({ id: `poi:${m.id}`, pos: abs(m.x, y + 0.8, m.z), radius: 1.8, label: () => (st.opened[m.id] ? 'Coffre vide' : 'Ouvrir le petit coffre'), enabled: () => !st.opened[m.id], action: () => this.openChest(m.id, 'un coffre caché') });
      } else if (m.t === 'banc_vue') {
        const y = e.surf.height(m.x, m.z);
        add({ id: `poi:${m.id}`, pos: abs(m.x, y + 0.9, m.z), radius: 1.8, label: 'S\'asseoir et contempler', action: () => this.player.sitAt({ x: e.desc.x + m.x, z: e.desc.z + m.z, y: y + 0.45, facing: Math.PI / 2 - m.rot, pose: 'sit', exit: { x: e.desc.x + m.x - Math.cos(m.rot), z: e.desc.z + m.z - Math.sin(m.rot) } }) });
      }
    }
    for (const q of e.plan.pathParts) {
      if (q.t !== 'panneau') continue;
      const names = e.plan.pois.filter((p) => p.r && p.type !== 'cascade').map((p) => p.name || POI_LABELS[p.type]).slice(0, 4);
      const y = e.surf.height(q.x, q.z);
      add({ id: `poi:${q.id}`, pos: abs(q.x, y + 1.6, q.z), radius: 2, label: 'Lire le panneau', action: () => this.ui.toast(`${e.desc.name} : ${names.join(' · ')}`, { icon: 'map', duration: 5200 }) });
    }
  }

  openChest(id, from) {
    const st = this.state;
    st.opened ||= {};
    if (st.opened[id]) return;
    st.opened[id] = Date.now();
    const rng = mulberry32(id ^ 0xc0ffee);
    const shells = 8 + Math.floor(rng() * 14);
    const loot = [['corde', 2], ['planche', 4], ['verre', 1], ['lingot_cuivre', 1], ['clous', 4], ['tissu', 1], ['appat', 2]];
    const got = [];
    for (let k = 0; k < 2; k++) {
      const [item, n] = loot[Math.floor(rng() * loot.length)];
      if (this.inv.add(item, n) < n) got.push(item);
    }
    this.addShells(shells, 'coffre');
    this.player.playAction('pickup', 0.95, () => {});
    this.ui.toast(`Tu ouvres ${from} : ${shells} coquillages${got.length ? ' et quelques trouvailles' : ''} !`, { icon: 'chest', duration: 3600 });
    this.markDirty();
  }

  // Tour de guet : la carte se dévoile tout autour (400 m)
  lookout(x, z) {
    const fog = this.state.explorer.fog;
    let n = 0;
    for (let r = 60; r <= 400; r += 60) for (let a = 0; a < Math.PI * 2; a += 60 / r) n += reveal(fog, x + Math.cos(a) * r, z + Math.sin(a) * r, 60);
    n += reveal(fog, x, z, 60);
    this.character.setPose('celebrate');
    setTimeout(() => this.character.pose === 'celebrate' && this.character.setPose('idle'), 1300);
    this.ui.toast(n ? 'Du haut de la tour, toute l\'île et ses environs apparaissent sur ta carte (M).' : 'Tu connais déjà tout ce que l\'on voit d\'ici.', { icon: 'map', duration: 4200 });
    this.markDirty();
  }

  // Barque abandonnée : quelques planches et elle reprend la mer
  repairBoat(id) {
    const st = this.state;
    if (!this.inv.has({ planche: 10, corde: 4 })) {
      this.ui.toast('Il faut 10 planches et 4 cordes pour la remettre à flot.', { icon: 'boat' });
      return;
    }
    this.inv.removeAll({ planche: 10, corde: 4 });
    st.opened ||= {};
    st.opened[id] = Date.now();
    this.player.playAction('build', 1.6, () => {});
    if (!st.boat.owned.includes('barque')) {
      st.boat.owned.push('barque');
      this.ui.toast('La barque est réparée : elle est à toi ! Choisis ton bateau au port.', { icon: 'boat', duration: 5200 });
    } else {
      this.addShells(25, 'barque');
      this.ui.toast('Barque réparée : un pêcheur du coin te remercie (+25 coquillages).', { icon: 'boat', duration: 4200 });
    }
    this.markDirty();
  }

  // Le bateau revient au ponton (petit fondu de papier)
  recallBoat(x, z, heading) {
    this.fade.classList.add('on');
    setTimeout(() => {
      this.sailing.recallTo(x, z, heading);
      this.fade.classList.remove('on');
      this.ui.toast('Ton bateau t\'attend au port.', { icon: 'boat' });
      this.markDirty();
    }, 450);
  }

  // À la nage, trop loin de toute terre : un courant doux ramène vers la côte la plus proche
  swimCurrent(dt) {
    const P = this.player.pos;
    const near = this.islands.nearest(P.x, P.z);
    if (near && near.d < 70) return;
    // aucune île chargée alentour : vers le port
    const { x: tx, z: tz } = near ? near.desc : PORT;
    const len = Math.hypot(tx - P.x, tz - P.z) || 1;
    P.x += ((tx - P.x) / len) * dt * 1.4;
    P.z += ((tz - P.z) / len) * dt * 1.4;
    if (!this.swimWarned) {
      this.swimWarned = true;
      this.ui.toast('Trop loin pour nager : le courant te ramène vers la côte. Prends ton bateau !', { icon: 'boat', duration: 4800 });
      setTimeout(() => (this.swimWarned = false), 20000);
    }
  }

  // Boussole, jauges du bateau, brouillard de la carte
  updateNavHud(dt) {
    const s = this.sailing;
    const P = this.player.pos;
    // le marqueur d'embarquement suit le bateau
    if (this.boatItem) {
      this.boatItem.pos.set(s.pos.x, 1.0, s.pos.z);
      this.boatItem.approach = { x: s.pos.x, z: s.pos.z };
    }
    this.navT = (this.navT || 0) - dt;
    if (this.navT > 0) return;
    this.navT = 0.1;
    const f = this.rig.forward;
    const bearing = (Math.atan2(f.x, -f.y) * 180) / Math.PI;
    const toBearing = (x, z) => (Math.atan2(x - P.x, -(z - P.z)) * 180) / Math.PI;
    const marks = [];
    if (Math.hypot(P.x - VILLE.x, P.z - VILLE.z) > 90) marks.push({ bearing: toBearing(VILLE.x, VILLE.z), icon: 'home', label: VILLE.nom });
    if (!s.aboard && s.distanceTo(P.x, P.z) > 12) marks.push({ bearing: toBearing(s.pos.x, s.pos.z), icon: 'boat', label: 'Ton bateau' });
    for (const p of this.state.explorer.pins.slice(0, 8)) marks.push({ bearing: toBearing(p.x, p.z), icon: 'pin', label: 'Épingle' });
    this.ui.setCompass(((bearing % 360) + 360) % 360, marks);
    if (s.aboard) {
      const info = s.hud();
      info.name = BOATS[s.type].name;
      // vent relatif à la vue ; l'icône pointe vers la droite au repos (d'où −90°)
      const wb = (Math.atan2(Math.cos(info.wind), -Math.sin(info.wind)) * 180) / Math.PI;
      info.windRel = ((wb - bearing - 90) * Math.PI) / 180;
      this.ui.setSailHud(info);
    } else this.ui.setSailHud(null);
    // brouillard levé autour de soi (60 m)
    this.fogT = (this.fogT || 0) - 0.1;
    if (this.fogT <= 0) {
      this.fogT = 0.5;
      if (reveal(this.state.explorer.fog, P.x, P.z, 60)) this.markDirty();
    }
    // brume du large : la vue se referme en approchant de la limite de l'archipel
    const mist = worldLimit(P.x, P.z).mist;
    this.mist = (this.mist || 0) + (mist - (this.mist || 0)) * Math.min(1, dt * 1.5);
    U.uFogRange.value.set(170 - this.mist * 120, VUE.brume - this.mist * (VUE.brume - 320));
    this.updateZone(0.1);
  }

  // Origine flottante : le monde est décalé pour garder des coordonnées locales petites
  recenter(x, z) {
    ORIGIN.set(Math.round(x / 512) * 512, 0, Math.round(z / 512) * 512);
    this.world.applyOrigin();
    this.islands?.applyOrigin();
    this.player?.sync();
  }

  // carte : la carte 3D si elle peut s'ouvrir (pas en qualité « Bas », ni par-dessus un panneau), sinon la carte 2D
  openMap() {
    if (this.carte3d?.disponible()) this.carte3d.ouvrir();
    else openMapPanel(this);
  }

  // carte 2D (onglet Carte du menu, secours)
  openMap2D() {
    openMapPanel(this);
  }

  openCartographer() {
    this.owl?.cheer();
    openCartographerPanel(this);
  }

  openSettings() {
    openSettingsPanel(this);
  }

  // ---------------------------------------------------------------------------
  // Miroir : cadrage portrait, le personnage à gauche, le panneau à droite
  // ---------------------------------------------------------------------------
  openMirror(opts = {}) {
    openMirrorPanel(this, opts);
  }

  enterMirror(onExit) {
    if (this.mirror) this.exitMirror();
    const P = this.player;
    if (P.mode === 'seated') P.stand();
    if (P.mode === 'goto') P.mode = 'free';
    const r = this.rig;
    this.mirror = { onExit, sheet: null, saved: { yaw: r.yaw, pitch: r.pitch, distance: r.distance }, camYaw: this.clearPortraitYaw(r.cur.yaw) };
    // le personnage se tourne vers la caméra (un peu de trois-quarts)
    P.facing = this.mirror.camYaw + 0.25;
    this.character.setPose('idle');
    r.mode = 'portrait';
    // le HUD s'efface devant le miroir
    this.uiRoot.dataset.mirror = '1';
  }

  // Angle de caméra dégagé : on suit la vraie ligne de visée (cible décalée comprise)
  // et on teste les obstacles de navigation (poteaux, arbres, lampadaires, décor).
  clearPortraitYaw(start) {
    const P = this.player.pos;
    const halfW = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 3.4 * this.camera.aspect;
    const shift = Math.min(1.4, 0.4 * halfW);
    for (const d of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI]) {
      const yaw = start + d;
      const tx = P.x + Math.cos(yaw) * shift;
      const tz = P.z - Math.sin(yaw) * shift;
      const cx = tx + Math.sin(yaw) * 3.4;
      const cz = tz + Math.cos(yaw) * 3.4;
      let clear = true;
      // marge large : une ligne qui traverse une clôture passe forcément près d'un poteau
      for (let k = 1; k <= 12 && clear; k++) {
        const t = k / 12;
        if (blockedByObstacle(P.x + (cx - P.x) * t, P.z + (cz - P.z) * t, 0.35)) clear = false;
      }
      if (clear) return yaw;
    }
    return start;
  }

  updatePortrait() {
    const r = this.rig;
    const P = this.player.pos;
    const yaw = this.mirror.camYaw;
    // décale la cible vers la droite de l'écran : le personnage reste visible à gauche du panneau
    const panel = this.ui.panel?.sheet?.getBoundingClientRect();
    const share = panel && panel.width ? (panel.width + 32) / innerWidth : 0.4;
    const halfW = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 3.4 * this.camera.aspect;
    const shift = Math.min(1.4, share * halfW);
    r.yaw = yaw;
    r.pitch = 0.1;
    r.distance = 3.4;
    r.target.set(P.x + Math.cos(yaw) * shift, P.y + 0.05, P.z - Math.sin(yaw) * shift);
  }

  exitMirror() {
    const m = this.mirror;
    if (!m) return;
    this.mirror = null;
    delete this.uiRoot.dataset.mirror;
    m.onExit?.();
    const r = this.rig;
    r.mode = 'follow';
    r.yaw = m.saved.yaw;
    r.pitch = m.saved.pitch;
    r.distance = m.saved.distance;
  }

  toggleMute() {
    this.audio.resume();
    this.audio.setMuted(!this.audio.muted);
    this.ui.setMuted(this.audio.muted);
    this.ui.toast(this.audio.muted ? 'Son coupé.' : 'Son activé.', { icon: this.audio.muted ? 'mute' : 'sound', duration: 1600 });
  }

  updateAudio(dt) {
    const p = this.player.pos;
    // vagues et mouettes : selon la distance à la mer, relevée deux fois par seconde
    this.merT = (this.merT || 0) - dt;
    if (this.merT <= 0) {
      this.merT = 0.5;
      this.cote = 1 - THREE.MathUtils.smoothstep(distanceMer(p.x, p.z), 6, 45);
    }
    // musique (audio/musique.js) : le golem ne compte qu'à pied
    const vol = this.airRide.riding;
    const mer = this.sailing.aboard;
    const g = this.golem?.charge && !vol && !mer && !this.creation?.actif ? this.golem.objet.position : null;
    this.faceGolem = affronte(this.faceGolem, {
      distance: g ? Math.hypot(p.x - g.x, p.z - g.z) : Infinity,
      arme: !!this.golemArme,
    });
    const arme = !!this.golemArme;
    this.golemArme = false;
    this.audio.update(dt, {
      golem: this.faceGolem || !!this.buffle?.enCombat, // la même musique de combat
      arme,
      heure: this.world.dayCycle.canon,
      chateau: Math.hypot(p.x - CITE.x, p.z - CITE.z),
      ville: Math.hypot(p.x - VILLE.x, p.z - VILLE.z),
      zone: this.zone?.id || null,
      vol,
      mer,
      coast: this.cote,
      night: U.uNight.value,
      rain: this.weather.rain,
      wind: p.y > 2.5 ? 1 : 0.45,
      bois: this.bois,
      cascade: chuteVue(p, this.camera),
    });
  }

  onPanelChange() {}

  // ---------------------------------------------------------------------------
  // Réglages
  // ---------------------------------------------------------------------------
  // Joueur à sa place sauvegardée, une fois le relief chargé (avant, le sol connu est le fond de la mer)
  poserJoueur() {
    const p = this.state.player;
    // sol encore absent (machine très lente) : frame le reposera dès qu'il arrive
    this.aPoser = !solCharge(p.x, p.z);
    if (this.aPoser) return;
    this.reposer(p.x, Number.isFinite(p.y) ? p.y : -1, p.z, DEPART.cap);
    // au point de départ exact (nouvelle partie, ancienne sauvegarde déplacée) : la ville dans le cadre
    if (p.x === DEPART.x && p.z === DEPART.z) Object.assign(this.rig, DEPART.vue);
  }

  // Repose le joueur à pied en (x, z), au sol le plus proche sous y (coordonnées absolues)
  reposer(x, y, z, facing) {
    setGroundRef(y + 1);
    this.player.place(x, z, facing);
    this.rig.target.copy(this.player.pos);
    this.rig.focus.copy(this.player.pos);
  }

  applySettings() {
    const s = APPAREIL.force ? { ...this.state.settings, quality: 'low' } : this.state.settings;
    this.ui?.setHud(s.hud, s.minicarte);
    // profil de locomotion : élan réaliste ou réactif
    this.player?.setProfile(s.motion?.profile === 'reactif' ? 'reactif' : 'realiste');
    // « Caméra stable » coupe aussi l'arrêt sur image des coups
    if (this.player) this.player.motor.gelActif = s.motion?.shake !== false;
    this.pipeline.setQuality(s.quality);
    // herbe : densité selon la qualité ; « touffes » garde l'ancienne herbe seule (comparaison)
    this.islands?.herbe.setPreset(s.quality);
    this.islands?.herbe.setEnabled(s.herbe !== 'touffes');
    // arbres proches (feuilles une à une, arbresProches.js) : rayon selon la qualité, aucun en « Bas »
    if (this.islands?.proches) this.islands.proches.rayon = s.quality === 'low' ? 0 : s.quality === 'medium' ? 24 : 30;
    this.pipeline.settings.paint = s.paint > 0;
    this.pipeline.settings.paintStrength = Math.max(0.4, s.paint || 1);
    this.pipeline.settings.outline = s.outline;
    this.pipeline.settings.paper = s.paper;
    this.pipeline.settings.style = s.style === 'realiste' ? 'realiste' : 'peint';
    U.uCurvature.value = 0.000002 * s.curvature;
    const season = seasonOf(new Date(), s.season);
    // feuillus des îles : familles chaudes à l'automne, quelques arbres dorés le reste de l'année
    U.uAutomne.value = season === 'automne' ? 1 : season === 'hiver' ? 0.4 : 0.2;
    if (season !== this.season) {
      this.season = season;
      if (this.weather) this.weather.baseSnow = seasonSnow(season);
    }
    this.world.dayCycle.override = s.timeMode === 'real' ? null : s.timeOverride;
    // foule des bourgs : densité réglable (Habitants.reglerDensite, au plus FOULE.affiches dessinés)
    this.habitants?.reglerDensite((s.pnj ?? 1) * APPAREIL.habitants);
    // habillage des bourgs : réglage « Décor des bourgs », rien en qualité basse
    if (this.habillage) this.habillage.actif = s.habillage !== false && s.quality !== 'low';
    const t = new URLSearchParams(location.search).get('t');
    if (t !== null) this.world.dayCycle.override = parseFloat(t);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.pipeline.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------------------------------------------------------------------------
  // Sauvegarde
  // ---------------------------------------------------------------------------
  markDirty() {
    if (!this.dirty) this.saveTimer = 2;
    this.dirty = true;
  }

  saveNow() {
    if (this.skipSave) return;
    this.dirty = false;
    this.saveTimer = 5;
    this.state.updatedAt = Date.now();
    writeSave(this.state);
  }

  onVisibility() {
    if (document.hidden) this.saveNow();
  }

  // ---------------------------------------------------------------------------
  devTools() {
    const game = this;
    // les outils qui déplacent le joueur ou la caméra passent l'écran-titre (la partie commence aussitôt)
    const passer = () => game.titre?.passer();
    // cadrages : le joueur et son île, chargée, avant la pose
    const aller = async (x, z) => {
      game.recenter(x, z);
      game.player.place(x, z);
      await game.islands.preload(x, z);
      game.placeDepart.update(x, z);
    };
    return {
      game,
      U,
      passerTitre: passer,
      // navigation du jeu (même instance que le joueur : relief des îles, obstacles)
      nav: { groundAt, obstacleAt, waterDepth },
      // cheval d'essai : __ile.cheval.allure('galop'), __ile.cheval.ici()
      cheval: game.cheval && {
        objet: game.cheval,
        allure(nom) {
          const c = game.cheval;
          if (nom === 'repos' || nom === 'broute') return c.decider(nom);
          c.decider('aller');
          c.allure = nom;
          c.cible = c.pointDuPre(nom === 'galop' ? c.pre.r * 0.8 : 5);
        },
        ici(d = 6) {
          const P = game.player.pos;
          const c = game.cheval;
          const f = game.player.facing ?? 0;
          c.placer(P.x + Math.sin(f) * d, P.z + Math.cos(f) * d, f + Math.PI);
        },
      },
      setHour(h) {
        game.world.dayCycle.override = h;
      },
      frame({ dist, pitch, yaw, tx, tz } = {}) {
        passer();
        const r = game.rig;
        r.limits.maxDist = 90;
        if (dist !== undefined) r.distance = r.cur.distance = dist;
        if (pitch !== undefined) r.pitch = r.cur.pitch = pitch;
        if (yaw !== undefined) r.yaw = r.cur.yaw = yaw;
        if (tx !== undefined) {
          r.target.x = r.focus.x = tx;
        }
        if (tz !== undefined) {
          r.target.z = r.focus.z = tz;
        }
        // la cible est posée sur le sol réel (comme en jeu, où elle suit le joueur)
        r.target.y = r.focus.y = groundAt(r.target.x, r.target.z).y + 0.3;
        r.update(0);
      },
      // regarde un point lointain (îles) depuis (fx, fz)
      look(tx, tz, { fx = game.player.pos.x, fz = game.player.pos.z, pitch = 0.14, dist = 18, h = null } = {}) {
        passer();
        const r = game.rig;
        r.mode = 'shot';
        r.limits.maxDist = 400;
        // pas d'évitement du relief pour les vues fixes
        if (r.groundFn) r.savedGroundFn = r.groundFn;
        r.groundFn = null;
        r.occPitch = 0;
        r.occDist = 1;
        r.yaw = r.cur.yaw = Math.atan2(-(tx - fx), -(tz - fz));
        r.pitch = r.cur.pitch = pitch;
        r.distance = r.cur.distance = dist;
        r.target.set(fx, h ?? groundAt(fx, fz).y + 1, fz);
        r.focus.copy(r.target);
        for (let i = 0; i < 5; i++) r.update(0.05);
        return { yaw: r.yaw };
      },
      // fait tourner la boucle à la main (onglet en arrière-plan : rAF ralenti)
      async settle(ms = 1500) {
        passer();
        const t0 = performance.now();
        while (performance.now() - t0 < ms) {
          game.frame();
          await new Promise((r) => setTimeout(r, 16));
        }
        return game.islands.info();
      },
      follow() {
        game.rig.mode = 'follow';
        if (game.rig.savedGroundFn) game.rig.groundFn = game.rig.savedGroundFn;
      },
      // téléporte le joueur (coordonnées absolues) ; y : hauteur d'où l'on arrive (par défaut d'en haut :
      // on se pose sur le dessus d'une île céleste)
      tp(x, z, y = 1e6) {
        passer();
        setGroundRef(y);
        game.player.place(x, z);
        game.rig.target.copy(game.player.pos);
        game.rig.focus.copy(game.player.pos);
      },
      perf() {
        const r = game.renderer;
        r.info.autoReset = false;
        r.info.reset();
        return new Promise((res) => requestAnimationFrame(() => {
          r.info.reset();
          requestAnimationFrame(() => {
            const out = { calls: r.info.render.calls, tris: r.info.render.triangles, geos: r.info.memory.geometries, tex: r.info.memory.textures, fps: Math.round(game.fps), islands: game.islands.info(), heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
            r.info.autoReset = true;
            res(out);
          });
        }));
      },
      async capture(name = 'capture') {
        passer();
        game.rig.update(0);
        game.world.update(0, game.camera);
        game.taverne?.update(0);
        game.pipeline.forceShadow = true;
        const vue = () => game.pipeline.capture(game.world.scene, game.camera, game.overlayScene);
        const url = game.taverne ? game.taverne.dessiner(vue) : vue();
        await fetch(`/__capture?name=${encodeURIComponent(name)}`, { method: 'POST', body: url });
        return 'ok';
      },
      // Cadrages fixes pour comparer avant / après
      cadrages: {
        arrivee: { h: 11, p: [DEPART.x, DEPART.z, DEPART.cap], cam: { dist: 16, pitch: 0.4, yaw: 0, tx: DEPART.x, tz: DEPART.z } },
        ensemble: { h: 11, p: [DEPART.x, DEPART.z, DEPART.cap], cam: { dist: 40, pitch: 0.62, yaw: 0, tx: DEPART.x, tz: DEPART.z - 10 } },
        echoppe: { h: 11, p: [16, -721, 1.5], cam: { dist: 9, pitch: 0.3, yaw: -0.6, tx: 18, tz: -721.5 } },
        hibou: { h: 11, p: [-1.4, -719.4, -2.4], cam: { dist: 9, pitch: 0.3, yaw: 0.4, tx: -2.5, tz: -720.5 } },
        port: { h: 11, p: [PORT.x, PORT.z - 12, 0], cam: { dist: 16, pitch: 0.35, yaw: 2.6, tx: PORT.x, tz: PORT.z - 6 } },
        plage: { h: 11, p: [PORT.x + 8, PORT.z - 24, 0.6], cam: { dist: 11, pitch: 0.38, yaw: -0.9, tx: PORT.x + 8, tz: PORT.z - 23 } },
        nuit: { h: 22, p: [DEPART.x, DEPART.z, DEPART.cap], cam: { dist: 22, pitch: 0.4, yaw: 0.1, tx: DEPART.x, tz: DEPART.z - 4 } },
        // personnage : yaw relatif à son orientation (0 = de face), sauf perso-jeu (cadrage de jeu, de dos)
        'perso-face': { h: 11, perso: { at: [DEPART.x, DEPART.z, 0.6], yaw: 0, dist: 2.9, pitch: 0.12, ty: 0.2 } },
        'perso-34': { h: 11, perso: { at: [DEPART.x, DEPART.z, 0.6], yaw: -0.7, dist: 2.9, pitch: 0.12, ty: 0.2 } },
        'perso-profil': { h: 11, perso: { at: [DEPART.x, DEPART.z, 0.6], yaw: Math.PI / 2, dist: 2.9, pitch: 0.12, ty: 0.2 } },
        'perso-dos': { h: 11, perso: { at: [DEPART.x, DEPART.z, 0.6], yaw: Math.PI - 0.4, dist: 2.9, pitch: 0.12, ty: 0.2 } },
        'perso-jeu': { h: 11, perso: { at: [DEPART.x, DEPART.z, Math.PI], absYaw: 0, dist: 'jeu', pitch: 'jeu', ty: 0.3 } },
        'perso-ponton': { h: 18, perso: { seat: 'ponton', yaw: 0.6, dist: 3.4, pitch: 0.22, ty: 0.1 } },
        'perso-nuit': { h: 22, perso: { at: [MOBILIER.lanternes[0][0] + 1.5, MOBILIER.lanternes[0][1] + 1, 0.2], yaw: 0.45, dist: 3.2, pitch: 0.16, ty: 0.2 } },
      },
      // Cadrage centré sur le personnage (pose, siège, heure)
      async shotPerso(c, file) {
        const P = game.player;
        const ch = game.character;
        const o = c.perso;
        if (P.mode === 'seated') P.stand();
        if (o.seat === 'ponton') {
          await aller(PORT.x, PORT.z);
          game.interactions.get('pier').action();
        } else {
          await aller(o.at[0], o.at[1]);
          P.place(o.at[0], o.at[1], o.at[2]);
          ch.setPose('idle');
        }
        if (P.seat) {
          P.pos.set(P.seat.x, P.seat.y, P.seat.z);
          P.facing = P.seat.facing;
        }
        P.vel.set(0, 0, 0);
        for (let i = 0; i < 90; i++) ch.update(1 / 60, 0);
        P.sync();
        const r = game.rig;
        r.mode = 'shot';
        const dist = o.dist === 'jeu' ? game.defaultCam.dist : o.dist;
        const pitch = o.pitch === 'jeu' ? game.defaultCam.pitch : o.pitch;
        const yaw = o.absYaw ?? P.facing + o.yaw;
        this.frame({ dist, pitch, yaw, tx: P.pos.x, tz: P.pos.z });
        r.target.y = r.focus.y = P.pos.y + o.ty;
        for (let i = 0; i < 40; i++) r.update(0.05);
        for (let i = 0; i < 4; i++) game.world.update(0.016, game.camera);
        await new Promise((res) => setTimeout(res, 120));
        await this.capture(file);
        r.mode = 'follow';
        return file;
      },
      async shot(name, file) {
        passer();
        const c = this.cadrages[name];
        game.ui.closePanel(true);
        game.world.dayCycle.override = c.h;
        if (c.perso) return this.shotPerso(c, file || name);
        await aller(c.p[0], c.p[1]);
        game.player.place(c.p[0], c.p[1], c.p[2]);
        // la caméra vise la cible du cadrage, pas le joueur
        game.rig.mode = 'shot';
        this.frame(c.cam);
        for (let i = 0; i < 40; i++) game.rig.update(0.05);
        for (let i = 0; i < 4; i++) game.world.update(0.016, game.camera);
        await new Promise((r) => setTimeout(r, 120));
        await this.capture(file || name);
        game.rig.mode = 'follow';
        return file || name;
      },
      async captureSet(prefix, filter = (n) => !n.startsWith('perso-')) {
        const out = [];
        for (const n of Object.keys(this.cadrages).filter(filter)) out.push(await this.shot(n, `${prefix}-${n}`));
        game.world.dayCycle.override = null;
        game.applySettings();
        return out;
      },
    };
  }
}
