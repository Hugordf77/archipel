// Place de la voix dans le décor (pur) : elle sort de la bouche, l'oreille est la caméra. De loin, l'air mange les aigus et
// le lieu répond plus que la voix ; de dos, la tête la voile ; dans une salle, les murs la renvoient.
export const VOIX_PLACE = {
  pres: 5, // m : en deçà, la voix est entière
  perte: 0.5, // perte avec la distance (PannerNode, modèle inverse) : il reste audible même loin
  dos: 0.72, // part de la voix qui passe quand il tourne le dos
  clair: 17000, // Hz gardés de près et de face
  echo: 0.13, // réponse du plein air, de près
  echoLoin: 0.3, // … et à 40 m
  salle: 0.5, // … et entre des murs
};
const borne = (x, a, b) => Math.min(b, Math.max(a, x));

// bouche : place { x, y, z } et sens { dx, dy, dz } dans le repère de la caméra (m ; −z devant elle) ; salle : en intérieur.
// Rend la distance, la part de face (1 : il parle vers l'oreille, 0 : de dos), la coupure (Hz) et le niveau de l'écho.
export function ecouteVoix({ x, y, z, dx = 0, dy = 0, dz = 1 }, salle = false, P = VOIX_PLACE) {
  const d = Math.hypot(x, y, z);
  const face = d > 0.01 ? 0.5 - (0.5 * (x * dx + y * dy + z * dz)) / (d * (Math.hypot(dx, dy, dz) || 1)) : 1;
  const loin = borne(d / 40, 0, 1);
  return { d, face, coupure: (P.clair * (0.5 + 0.5 * face)) / (1 + d / 45), echo: salle ? P.salle : P.echo + (P.echoLoin - P.echo) * loin };
}
