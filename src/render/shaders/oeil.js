// Yeux en volume du joueur (géométrie et gestes : entities/character/yeuxVolume.js).
//   bordsOeil   bords de la fente des paupières (même formule que yeuxVolume.js ; tests/yeux.test.js les compare)
//   peindreOeil couleur du globe : blanc nacré, iris creusé sous la cornée (il glisse quand on tourne autour),
//               pupille plus profonde encore, ombre des paupières ; tourne aussi la normale sur le bombé de la cornée
export const OEIL_GLSL = /* glsl */ `
uniform vec4 uOeil;      // centre (x, y) et demi-axes de la fente, en mètres affichés
uniform vec4 uPaupiere;  // fermeture, ligne des paupières closes (y0, k), froncement
uniform vec4 uPaupiere2; // paupière du bas remontée, fermeture en plus à gauche, à droite
uniform vec4 uRegard;    // regard (x, y), taille de l'iris, hauteur relative
uniform vec3 uCadreVisage;
varying vec3 vDroite;
varying vec3 vHautV;
varying vec3 vVueL;
vec2 bordsOeil(float u, float cote) {
  float c = max(uPaupiere.x, cote > 0.0 ? uPaupiere2.z : uPaupiere2.y);
  float s = sqrt(max(0.0, 1.0 - u * u));
  float clos = uPaupiere.y + uPaupiere.z * (1.0 - u * u);
  float c3 = c * c * c;
  return vec2(
    uOeil.w * s * (1.0 - c) + clos * c - uPaupiere.w * s * (0.5 - 0.5 * u) * (1.0 - c),
    -uOeil.w * s * (1.0 - c3) * (1.0 - uPaupiere2.x) + clos * c3
  );
}
#ifdef OEIL
// couleurs en lumière linéaire, reprises du dessin validé dans Blender (scripts/modeles/personnage/blender/visage.py,
// peint_oeil) d'après la planche ; le regard, la cornée et l'astre les animent
vec3 affOeil(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
// pour oeilFin (shaders/peau.js) : place sur la cornée, paupière au-dessus (1 : dégagé), bord humide du bas
// flamme au fond de l'iris (combat, yeuxVolume.js flamber) : force (0 à 1), temps ; sa lueur s'ajoute à l'image (materials.js)
uniform vec2 uFlamme;
vec3 gFlamme = vec3(0.0);
vec2 gCornee = vec2(0.0);
float gPaupiere = 1.0;
float gLarme = 0.0;
vec3 peindreOeil(inout vec3 N) {
  float finO = uStyle > 0.5 ? uVisageFin : 0.0;
  float cote = vUv.x > 0.0 ? 1.0 : -1.0;
  vec2 q = vec2(vUv.x - cote, vUv.y);
  vec3 vue = normalize(vVueL);
  vec2 glisse = vue.xy / max(vue.z, 0.4);
  vec2 centre = vec2(-cote * 0.0031, 0.0006) + uRegard.xy;
  vec2 rayon = vec2(0.0256, 0.0328 * uRegard.w) * uRegard.z;
  vec2 s = (q - centre) / rayon;                      // à la surface : contour de l'iris
  vec2 p = (q - glisse * 0.0030 - centre) / rayon;    // au fond de la chambre, sous la cornée
  vec2 f = (q - glisse * 0.0040 - centre) / rayon;    // la pupille, plus loin
  float r = length(s);
  float aa = max(fwidth(r), 0.015);
  float iris = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  // blanc : nacre, rosé vers les coins ; l'iris ombre le blanc autour de lui
  float u = cote * q.x / uOeil.z;
  vec3 blanc = mix(vec3(0.90, 0.86, 0.85), versLin(vec3(0.878, 0.702, 0.651)), smoothstep(0.70, 1.02, abs(u)) * 0.55);
  blanc *= 1.0 - 0.2 * (1.0 - smoothstep(1.0, 1.3, r));
  // le globe tourne : son blanc s'éteint vers les coins, rosé au coin du nez, à peine veiné de près
  if (finO > 0.0) {
    float rond = clamp(length(q / vec2(uOeil.z, max(uOeil.w, 0.02))), 0.0, 1.0);
    blanc *= mix(vec3(1.0), mix(vec3(1.04, 1.03, 1.03), vec3(0.76, 0.66, 0.64), rond * rond * rond), finO);
    float veine = abs(vnoise(vec2(q.x * 210.0 + 3.0 * vnoise(q * 260.0), q.y * 620.0)) * 2.0 - 1.0);
    veine = (1.0 - smoothstep(0.0, 0.14, veine)) * smoothstep(0.45, 0.95, abs(u)) * (1.0 - smoothstep(0.0004, 0.0012, fwidth(q.x)));
    blanc = mix(blanc, blanc * vec3(0.95, 0.62, 0.58), veine * 0.35 * finO);
    blanc = mix(blanc, vec3(0.62, 0.27, 0.23), smoothstep(-0.84, -0.99, u) * 0.6 * finO);
  }
  // iris : brun en haut, ambre doré en bas, fibres rayonnantes, collerette claire autour de la pupille, bord sombre épais
  float rp = length(p);
  float ang = atan(p.y, p.x);
  float net = 1.0 - smoothstep(0.02, 0.12, aa);       // de loin, les fibres s'effacent au lieu de scintiller
  float fibre = 0.5 + net * (0.28 * sin(ang * 38.0 + 3.0 * sin(ang * 7.0)) + 0.22 * sin(ang * 71.0 + 5.0 * rp));
  float h = clamp(0.5 - 0.5 * p.y, 0.0, 1.0);
  vec3 ambre = mix(vec3(0.0437, 0.0103, 0.0060), vec3(0.3231, 0.0685, 0.0103), smoothstep(0.22, 0.74, h));
  ambre = mix(ambre, vec3(0.8550, 0.3231, 0.0331), smoothstep(0.66, 0.97, h));
  ambre *= 0.88 + 0.22 * fibre * smoothstep(0.98, 0.7, rp);
  ambre = mix(ambre, vec3(0.5776, 0.1529, 0.0160), 0.30 * exp(-pow((rp - 0.66) / 0.07, 2.0)) * smoothstep(0.25, 0.7, h));
  // la cornée concentre la lumière : croissant clair du côté opposé à l'astre
  vec2 astre = vec2(dot(uSunDir, vDroite), dot(uSunDir, vHautV));
  float foyer = smoothstep(0.15, 0.95, dot(p, -astre)) * smoothstep(1.0, 0.75, rp);
  ambre += vec3(0.16, 0.06, 0.006) * foyer * (1.0 - 0.7 * uNight);
  // iris en creux : l'astre éclaire le fond opposé, le bord côté lumière reste à l'ombre de la cornée ; fibres plus franches
  if (finO > 0.0) {
    float cote2 = dot(p, -astre / max(length(astre), 0.2));
    ambre *= mix(1.0, (0.74 + 0.5 * smoothstep(-0.7, 0.8, cote2)) * (0.86 + 0.28 * fibre), finO * smoothstep(1.0, 0.85, rp));
  }
  ambre = mix(ambre, vec3(0.0137, 0.0048, 0.0037), smoothstep(0.84, 0.965, max(r, rp * 0.97)));
  float rf = length((f + vec2(0.0, 0.0305)) / vec2(0.492, 0.518));
  ambre = mix(vec3(0.0040, 0.0027, 0.0037), ambre, smoothstep(0.97 - aa, 1.03 + aa, rf));
  vec3 c = mix(blanc, ambre, iris);
  // reflet large et diffus du ciel en haut de l'iris
  vec2 g = q - centre + glisse * 0.0022;
  c = mix(c, vec3(0.198, 0.102, 0.107), 0.20 * exp(-pow(length(vec2(g.x / 1.5, g.y - 0.0205)) / 0.0062, 2.0)) * iris);
  // ombre des paupières et des cils sur le globe, franche en haut, légère en bas et dans les coins
  vec2 bord = bordsOeil(clamp(u, -1.0, 1.0), cote);
  c *= mix(vec3(0.42, 0.40, 0.40), vec3(1.0), smoothstep(-0.001, 0.0115, bord.x - q.y));
  c *= mix(vec3(0.74, 0.70, 0.69), vec3(1.0), smoothstep(0.0, 0.0055, q.y - bord.y));
  gCornee = s;
  gPaupiere = smoothstep(-0.001, 0.0115, bord.x - q.y);
  // filet de larmes : une ligne claire posée au ras de la paupière du bas, plus fine vers les coins
  float hL = (q.y - bord.y - 0.0011) / 0.0007;
  gLarme = exp(-hL * hL) * smoothstep(1.0, 0.6, abs(u)) * smoothstep(0.004, 0.012, bord.x - bord.y) * (1.0 - smoothstep(0.0009, 0.0022, fwidth(q.y)));
  if (uFlamme.x > 0.002) {
    // des langues montent du bas de l'iris et lèchent la pupille, qui reste noire
    float tF = uFlamme.y;
    float lF = vnoise(vec2(p.x * 2.6 + cote * 7.0, p.y * 1.5 - tF * 1.9)) * 0.62 + vnoise(vec2(p.x * 5.6 - 3.0, p.y * 3.1 - tF * 3.3)) * 0.38;
    float langue = smoothstep(0.42, 0.86, lF + 0.30 * h);
    float dansIris = iris * smoothstep(1.0, 0.72, max(r, rp)) * smoothstep(1.0 - aa, 1.12 + aa, rf);
    vec3 teinteF = mix(vec3(0.95, 0.26, 0.03), vec3(1.0, 0.74, 0.28), langue * langue);
    gFlamme = teinteF * (0.16 + 0.84 * langue) * dansIris * gPaupiere * uFlamme.x * 0.85;
  }
  c = affOeil(c);
  // éclats : posés sur la cornée, du même côté aux deux yeux, ils glissent un peu avec le point de vue et descendent
  // avec la paupière : un grand rond blanc, un voile rosé de l'autre côté, deux étincelles en bas
  float bas = min(0.0, bord.x - 0.0285);
  float peints = 1.0 - finO; // près et en réaliste, les éclats viennent de l'astre et du ciel (oeilFin)
  float e1 = length((g - vec2(0.0092, 0.0142 + bas)) / vec2(0.0055, 0.0059));
  float ae = max(fwidth(e1), 0.06);
  float e2 = length((g - vec2(-0.0150, 0.0085 + bas)) / vec2(0.0034, 0.0036));
  vec2 d3 = g + vec2(0.0150, 0.0165);
  float e3 = length(vec2(dot(d3, vec2(0.80, 0.60)) / 0.0024, dot(d3, vec2(-0.60, 0.80)) / 0.0013));
  vec2 d4 = g + vec2(-0.0140, 0.0170);
  float e4 = length(vec2(dot(d4, vec2(0.75, -0.66)) / 0.0022, dot(d4, vec2(0.66, 0.75)) / 0.0011));
  c = mix(c, vec3(0.906, 0.718, 0.651), 0.62 * peints * (1.0 - smoothstep(0.72, 1.28, e2)));
  c = mix(c, vec3(1.0, 0.941, 0.847), peints * (1.0 - smoothstep(0.75, 1.25, e3)));
  c = mix(c, vec3(1.0, 0.761, 0.478), 0.6 * peints * (1.0 - smoothstep(0.65, 1.35, e4)));
  c = mix(c, vec3(1.3), peints * (1.0 - smoothstep(1.0 - ae, 1.0 + ae, e1)));
  // bombé de la cornée
  float bombe = 1.0 - smoothstep(0.85, 1.2, r);
  N = normalize(N + (vDroite * s.x + vHautV * s.y) * 0.42 * bombe);
  return c;
}
#endif
`;
