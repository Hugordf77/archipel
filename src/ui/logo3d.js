// Nom du jeu en 3D sur l'écran-titre : le dessin officiel sculpté en or, émail et bronze (public/modeles/logo.glb, fait par
// scripts/ui/logo/sculpte.py). Petite scène à part, dans son propre canvas transparent, sur tout l'écran-titre : les
// feuilles s'envolent hors du nom (logoFeuilles.js). Elle vit le temps du menu, puis rend sa mémoire (detruire). La lumière reprend celle du décor (soleil et ciel du moment).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { U } from '../core/globals.js';
import { arriver, CHUTE, emporter, fremir, planer, rafale, RAFALE, repousser } from './logoFeuilles.js';

// cadre du nom dans la page, dans les unités du modèle (largeur du dessin : 2) : un peu d'air pour la bascule
export const CADRE = { largeur: 2.12, hauteur: 0.8 };
const CHAMP = 22; // degrés, à la verticale
const IMAGE = 1 / 40; // s, au plus vite
const NAISSANCE = 1.6; // s
const POUSSIERE = 1.3; // s, pour que les lettres se défassent au départ
const PIXELS = 2.6e6; // au plus : le canvas couvre l'écran
const ETOILE = new THREE.Vector3(0.534, 0.1615, 0.03);

const fondu = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// studio de reflets : le ciel du décor en dégradé, un sol sombre et des panneaux clairs, que l'or fait glisser sur ses arêtes
function studio() {
  const s = new THREE.Scene();
  const ciel = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { haut: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 haut; uniform vec3 horizon;
        void main() {
          vec3 n = normalize(d);
          vec3 c = mix(horizon, haut, smoothstep(0.0, 0.8, n.y));
          c = mix(vec3(0.09, 0.05, 0.03), c, smoothstep(-0.35, 0.12, n.y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  s.add(ciel);
  const panneau = (x, y, z, l, h, force, teinte) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(teinte).multiplyScalar(force), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panneau(-4, 5, 5, 7, 3, 9, '#fff1d8');
  panneau(5.5, 3, 4, 1.6, 6, 8, '#ffe2b8');
  panneau(0, 1.6, 8, 8, 0.8, 2.6, '#fff6ea');
  panneau(-6, -2.5, 2, 1.4, 4, 2.2, '#ff9a4a');
  s.userData.ciel = ciel.material.uniforms;
  return s;
}

export class Logo3d {
  // canvas : sur tout l'écran-titre ; cadre : l'élément de la page où le nom prend place ; prete : promesse, refusée si la 3D manque
  constructor(canvas, cadre) {
    this.canvas = canvas;
    this.cadre = cadre;
    this.depart = -1;
    this.feuilles = [];
    this.o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, e: 1 };
    this.fini = false;
    this.t = 0;
    this.naissance = -1;
    this.vise = { x: 0, y: 0 };
    this.angle = { x: 0, y: 0 };
    this.calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.image = this.image.bind(this);
    this.souris = (e) => {
      this.vise.x = (e.clientX / innerWidth) * 2 - 1;
      this.vise.y = (e.clientY / innerHeight) * 2 - 1;
      // la souris passe sur les feuilles : elles s'agitent
      if (!this.boite) return;
      const x = ((e.clientX - this.boite.left) / this.boite.width - 0.5) * CADRE.largeur;
      const y = (0.5 - (e.clientY - this.boite.top) / this.boite.height) * CADRE.hauteur;
      const v = Math.min(1, Math.hypot(e.movementX || 0, e.movementY || 0) / 25);
      for (const f of this.feuilles) {
        const d = Math.hypot(f.milieu.x - x, f.milieu.y - y);
        if (d < 0.22) f.souris = Math.max(f.souris, v * (1 - d / 0.22) * 1.6);
      }
    };
    this.prete = this.charger();
  }

  async charger() {
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}modeles/logo.glb`);
    if (this.fini) return;
    const r = (this.rendu = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'low-power' }));
    r.setClearColor(0, 0);
    r.toneMapping = THREE.NeutralToneMapping;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CHAMP, CADRE.largeur / CADRE.hauteur, 0.5, 6);
    this.camera.position.z = CADRE.hauteur / 2 / Math.tan((CHAMP * Math.PI) / 360);
    this.studio = studio();
    this.pmrem = new THREE.PMREMGenerator(r);

    const piece = Object.fromEntries(gltf.scene.children.map((m) => [m.name, m]));
    const or = piece.or.material;
    for (const c of [or.map, or.normalMap, or.roughnessMap]) c.anisotropy = 8;
    piece.or.material = new THREE.MeshPhysicalMaterial({
      map: or.map, normalMap: or.normalMap, roughnessMap: or.roughnessMap, metalnessMap: or.metalnessMap, aoMap: or.aoMap,
      roughness: 1, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.12,
      // les feuilles, à peine éclairées du dedans, comme au soleil
      emissiveMap: or.map, emissive: new THREE.Color(0.1, 0.075, 0.05),
    });
    piece.tranche.material = new THREE.MeshStandardMaterial({ color: '#f0a640', metalness: 1, roughness: 0.24 });
    piece.socle.material = new THREE.MeshPhysicalMaterial({ color: '#2c0f06', metalness: 0.6, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    // lettres et étoile se défont en grains d'or au départ
    this.solides = [piece.or, piece.tranche, piece.socle, piece.etoile];
    piece.etoile.material = new THREE.MeshStandardMaterial({ color: '#ffd36a', metalness: 0.7, roughness: 0.16, emissive: '#ffb02e', emissiveIntensity: 0.6, flatShading: true });
    this.etoile = piece.etoile;
    this.groupe = new THREE.Group();
    this.groupe.add(...this.solides);
    const orFeuille = piece.or.material.clone();
    const bord = piece.socle.material.clone();
    bord.color.set('#8a3c12');
    for (const m of this.solides) m.material.alphaHash = true;
    for (const [nom, m] of Object.entries(piece)) {
      const q = /^feuille_(\d+)$/.exec(nom)?.[1];
      if (q === undefined) continue;
      const corps = new THREE.Group();
      const envers = piece[`envers_${q}`];
      m.material = orFeuille;
      envers.material = bord;
      const base = m.position.clone();
      corps.add(m, envers);
      m.position.set(0, 0, 0);
      envers.position.set(0, 0, 0);
      const [ax, ay] = m.userData.axe;
      this.groupe.add(corps);
      this.feuilles.push({ i: this.feuilles.length, corps, base, milieu: { x: base.x + ax, y: base.y + ay }, souris: 0, partie: -1 });
    }
    // feuilles détachées, en vol
    this.envols = [0, 1].map(() => ({ corps: null, f: null, t: 0 }));

    // lueur de l'étoile
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,236,180,1)');
    g.addColorStop(0.2, 'rgba(255,200,96,.42)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    this.lueur = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false,
      // lumière ajoutée au décor sans opacité : ni disque, ni ombre portée
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      transparent: true, toneMapped: false }));
    this.lueur.material.map.colorSpace = THREE.SRGBColorSpace;
    this.lueur.position.copy(ETOILE).setZ(0.06);
    this.groupe.add(this.lueur);
    // rayons du scintillement : quatre traits fins
    const cr = c.cloneNode();
    cr.width = cr.height = 256;
    const y = cr.getContext('2d');
    y.translate(128, 128);
    for (const [a, l, e] of [[0, 126, 2.6], [Math.PI / 2, 126, 2.6], [Math.PI / 4, 66, 1.8], [-Math.PI / 4, 66, 1.8]]) {
      y.save();
      y.rotate(a);
      const d = y.createLinearGradient(-l, 0, l, 0);
      d.addColorStop(0, 'rgba(255,214,130,0)');
      d.addColorStop(0.5, 'rgba(255,248,224,1)');
      d.addColorStop(1, 'rgba(255,214,130,0)');
      y.fillStyle = d;
      y.beginPath();
      y.moveTo(-l, 0);
      y.quadraticCurveTo(0, -e, l, 0);
      y.quadraticCurveTo(0, e, -l, 0);
      y.fill();
      y.restore();
    }
    this.rayons = new THREE.Sprite(this.lueur.material.clone());
    this.rayons.material.map = new THREE.CanvasTexture(cr);
    this.rayons.material.map.colorSpace = THREE.SRGBColorSpace;
    this.rayons.position.copy(ETOILE).setZ(0.07);
    this.groupe.add(this.rayons);
    this.scene.add(this.groupe);

    this.soleil = new THREE.DirectionalLight('#fff', 2.4);
    this.soleil.position.set(-1.2, 1.6, 2);
    // éclat qui traverse le nom de temps en temps
    this.eclat = new THREE.PointLight('#fff2d0', 0, 1.1, 1.4);
    this.scene.add(this.soleil, this.eclat);
    this.eclairer();
    addEventListener('pointermove', this.souris, { passive: true });
    this.avancer(0);
    // les matières se préparent maintenant : rien ne saute quand le nom apparaît
    this.dessiner();
    this.raf = requestAnimationFrame(this.image);
  }

  // lumière du décor à cet instant (heure du jour), à l'ouverture et quand le monde apparaît
  eclairer() {
    if (!this.rendu || this.fini) return;
    const c = this.studio.userData.ciel;
    // de nuit, le ciel du décor est presque noir : l'or garde de quoi briller
    const clair = (de, vers, mini) => {
      vers.copy(de);
      const l = Math.max(vers.r, vers.g, vers.b, 1e-3);
      return vers.multiplyScalar(Math.max(l, mini) / l);
    };
    clair(U.uSkyTop.value, c.haut.value, 0.5);
    clair(U.uSkyHorizon.value, c.horizon.value, 0.8);
    clair(U.uSunColor.value, this.soleil.color, 0.85);
    this.reflets?.dispose();
    this.reflets = this.pmrem.fromScene(this.studio, 0.02);
    this.scene.environment = this.reflets.texture;
    this.scene.environmentIntensity = 1.3;
  }

  montrer() {
    if (this.naissance < 0) this.naissance = this.t;
  }

  // la partie commence : la bourrasque emporte les feuilles, les lettres se défont
  partir() {
    if (this.depart < 0) this.depart = this.t;
  }

  image(ms) {
    if (this.fini) return;
    this.raf = requestAnimationFrame(this.image);
    const dt = this.avant === undefined ? 0 : (ms - this.avant) / 1000;
    if (this.avant !== undefined && dt < IMAGE - 0.004) return;
    this.avant = ms;
    this.avancer(Math.min(dt, 0.1));
    if (this.naissance >= 0) this.dessiner();
  }

  avancer(dt) {
    this.t += dt;
    const t = this.naissance < 0 ? 0 : this.t - this.naissance;
    const k = this.calme ? 1 : fondu(t / NAISSANCE);
    const vie = this.calme ? 0 : 1;
    const f = 1 - Math.exp(-dt * 3.5);
    this.angle.x += (this.vise.x * vie - this.angle.x) * f;
    this.angle.y += (this.vise.y * vie - this.angle.y) * f;
    const G = this.groupe;
    if (!G) return;
    G.rotation.y = 0.2 + 0.2 * this.angle.x + vie * 0.035 * Math.sin(t * 0.55) - (1 - k) * 0.9;
    G.rotation.x = 0.07 + 0.09 * this.angle.y + vie * 0.012 * Math.sin(t * 0.8 + 1);
    G.position.z = -(1 - k) * 0.5;
    G.scale.setScalar(0.95);
    // les reflets glissent lentement
    this.scene.environmentRotation.y = vie * 0.3 * Math.sin(t * 0.32) - 0.25 * this.angle.x + (1 - k) * 2.2;
    const passe = (t % 7) / 1.7;
    this.eclat.intensity = vie && passe < 1 ? 1.5 * Math.sin(passe * Math.PI) : 0;
    this.eclat.position.set(-1.2 + 2.4 * passe, 0.25, 0.32);
    const p = 0.5 + 0.5 * Math.sin(t * 1.6);
    // scintillement : un éclair bref aux 3,5 s, de fins rayons qui tournent à peine
    const eclair = vie * Math.exp(-(((t % 3.5) - 1.8) ** 2) * 14);
    this.rayons.material.rotation = 0.16 * Math.sin(t * 0.9);
    this.rayons.scale.setScalar((0.5 + 0.5 * eclair) * k);
    this.etoile.material.emissiveIntensity = 0.32 + vie * (0.18 * p + 0.35 * eclair);
    this.lueur.scale.setScalar((0.4 + 0.07 * p) * k);
    const d = this.depart < 0 ? 0 : this.t - this.depart;
    const reste = this.depart < 0 ? 1 : 1 - Math.min(1, d / POUSSIERE);
    this.lueur.material.opacity = 0.55 * k * reste;
    this.rayons.material.opacity = (0.25 + 0.75 * eclair) * k * reste;
    for (const m of this.solides) {
      m.material.opacity = reste;
      m.visible = reste > 0.01;
    }
    if (reste < 1) G.position.z += 0.12 * (1 - reste);
    this.effeuiller(t, dt, d, vie);
  }

  placer(corps, base, o, taille = 1) {
    corps.position.set(base.x + o.x, base.y + o.y, base.z + o.z);
    corps.rotation.set(o.rx, o.ry, o.rz);
    corps.scale.setScalar(Math.max(1e-3, o.e * taille));
    corps.visible = o.e * taille > 0.005;
  }

  effeuiller(t, dt, d, vie) {
    const { o } = this;
    const part = this.depart >= 0;
    for (const f of this.feuilles) {
      f.souris *= Math.exp(-dt * 1.8);
      arriver(f.i, f.base.x, vie ? t : 99, o);
      if (vie) fremir(f.i, t, rafale(t, f.base.x) + f.souris + (part ? Math.min(1, d * 4) : 0), o);
      const taille = f.partie < 0 ? 1 : repousser(t - f.partie);
      if (part) emporter(f.i, f.base.x, d, o);
      this.placer(f.corps, f.base, o, taille);
    }
    if (!vie || !this.envols) return;
    // à chaque rafale, une feuille lâche prise
    const n = Math.floor((t - 1.6) / RAFALE);
    if (!part && n >= 1 && n !== this.rafale) {
      this.rafale = n;
      const libre = this.envols.find((e) => !e.f);
      const f = this.feuilles[Math.floor(Math.random() * this.feuilles.length)];
      if (libre && f) {
        libre.corps?.removeFromParent();
        libre.corps = f.corps.clone();
        libre.f = f;
        libre.t = 0;
        // le geste du vol part de l'orientation du moment
        libre.r = f.corps.rotation.clone();
        this.groupe.add(libre.corps);
        f.partie = t;
      }
    }
    for (const e of this.envols) {
      if (!e.f) continue;
      e.t += dt * (part ? 3 : 1);
      planer(e.f.i, e.t / CHUTE, o);
      const g = Math.max(0, 1 - e.t * 2);
      o.rx += e.r.x * g;
      o.ry += e.r.y * g;
      o.rz += e.r.z * g;
      this.placer(e.corps, e.f.base, o);
      if (e.t >= CHUTE) {
        e.f = null;
        e.corps.visible = false;
      }
    }
  }

  dessiner() {
    const { clientWidth: l, clientHeight: h } = this.canvas;
    if (!l || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(PIXELS / (l * h)));
    const b = this.cadre.getBoundingClientRect();
    const e = this.canvas.getBoundingClientRect();
    const cle = [l, h, d, b.left, b.top, b.width].join();
    if (this.cle !== cle && b.width) {
      this.cle = cle;
      this.boite = b;
      this.rendu.setPixelRatio(d);
      this.rendu.setSize(l, h, false);
      // le nom garde sa perspective dans son cadre ; la vue s'étend au reste de l'écran
      this.camera.setViewOffset(b.width, b.height, e.left - b.left, e.top - b.top, l, h);
    }
    this.rendu.render(this.scene, this.camera);
  }

  detruire() {
    if (this.fini) return;
    this.fini = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('pointermove', this.souris);
    if (!this.rendu) return;
    for (const s of [this.scene, this.studio]) {
      s.traverse((o) => {
        o.geometry?.dispose();
        if (!o.material) return;
        for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose();
        o.material.dispose();
      });
    }
    this.reflets?.dispose();
    this.pmrem.dispose();
    this.rendu.dispose();
    this.rendu.forceContextLoss();
  }
}
