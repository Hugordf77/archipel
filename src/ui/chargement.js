// Écran de chargement : l'emblème et son anneau sur fond noir (#loading, balisage et styles dans index.html, visibles avant
// le code du jeu). Montré à l'ouverture de la page, puis au lancement de la partie depuis l'écran-titre.
const FONDU = 500; // ms, transition de #loading

let minuterie = 0;
const ecran = () => document.getElementById('loading');

export function montrerChargement() {
  const el = ecran();
  if (!el) return;
  clearTimeout(minuterie);
  el.hidden = false;
  void el.offsetWidth; // la transition part de l'état effacé
  el.classList.remove('done');
}

export function cacherChargement() {
  const el = ecran();
  if (!el) return;
  el.classList.add('done');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => (el.hidden = true), FONDU + 100);
}

// Attend que le jeu tourne rond derrière l'écran : les premières images compilent les shaders et saccadent. Rendu dès que
// `suite` images de suite ont duré moins de `seuil` ms, au plus tard après `max` ms (machine lente, onglet caché)
export function imageFluide({ suite = 12, seuil = 70, max = 8000 } = {}) {
  return new Promise((fini) => {
    const fin = setTimeout(fini, max);
    let avant = null;
    let n = 0;
    const image = (t) => {
      n = avant !== null && t - avant < seuil ? n + 1 : 0;
      avant = t;
      if (n >= suite) {
        clearTimeout(fin);
        fini();
      } else requestAnimationFrame(image);
    };
    requestAnimationFrame(image);
  });
}
