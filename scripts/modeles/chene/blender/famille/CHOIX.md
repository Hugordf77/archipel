# Sculptures tirées au sort montrées à Hugo le 23/12/2026

Sa demande : « je veux vraiment des sculptures au hasard mais extrêmement esthétiques ». 180 tirages, 99 gardés par les mesures, neuf choisis à l'œil.

| Lettre | A | B | C | D | E | F | G | H | I |
|---|---|---|---|---|---|---|---|---|---|
| Graine (`hasard.py`) | 32 | 68 | 119 | 83 | 84 | 130 | 37 | 164 | 80 |

Refaire la planche (moins de deux minutes) : `sculptures.sh 24 32 68 119 83 84 130 37 164 80`. Voir d'autres tirages : `python3 tirages.py <dossier> <première graine> <nombre>`.

## Les cinq retenues (23/12/2026)

Hugo : « je suis d'accord avec tes sélections, fais-les ». D (h83), B (h68), C (h119), F (h130) et G (h37) sont finies : écorce, mousse,
feuillage, version jeu. Refaire : `finir.sh 24 h83 h68 h119 h130 h37`, puis `finies.py` (planche) et `sh planter.sh` (mise en jeu).

| Lettre | D | B | C | F | G |
|---|---|---|---|---|---|
| Nom en jeu (`src/world/chenes/formes.js`) | tors | fourche | penché | coudé | étagé |

Plantées le 23/12/2026 (« Oui, plante-les ») : `public/modeles/chenes/`, 7,6 Mo pour les cinq (relief de l'écorce en 1024, places sur 16 bits).
