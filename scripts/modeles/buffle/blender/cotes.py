"""Guerrier buffle : cotes relevées sur l'image (captures/blender/buffle/ref) et couleurs."""
from champ import V, hexa

# tête : repère local (yeux à z = 0, face vers -Y), posée ici dans le corps
TETE_POS = V(0, -.13, 2.345)
TETE_ECH = 1.14
TETE_PENCHE = 12  # degrés, front en avant

EPAULE, COUDE, POIGNET, POING = V(.395, .03, 1.925), V(.565, .07, 1.60), V(.655, -.03, 1.35), V(.675, -.07, 1.205)
HANCHE, GENOU, CHEVILLE, PIED = V(.17, .02, 1.12), V(.30, -.02, .66), V(.375, .03, .30), V(.40, -.05, 0)

POIL = hexa("#2d2426")
POIL_SOMBRE = hexa("#1d1719")
POIL_CLAIR = hexa("#523a35")
MUFLE = hexa("#62534e")
NEZ = hexa("#171316")
CORNE = hexa("#7c634f")
CORNE_BOUT = hexa("#53443d")
OEIL = hexa("#f0b32c")
ROUGE = hexa("#5a1c28")
ROUGE_SOMBRE = hexa("#36121f")
CUIR = hexa("#352a28")
CUIR_NOIR = hexa("#2f2729")
TOILE = hexa("#2e2627")
CREME = hexa("#8c745d")
SANGLE = hexa("#7e6040")
OR = hexa("#7d6240")
PERLE = hexa("#5f4635")
BRONZE = hexa("#7d5628")
CORDE = hexa("#836649")
BOIS = hexa("#4b2f2b")
FER = hexa("#453a39")
ACIER = hexa("#9c887a")
ECART = .13  # écartement des jambes sous le bassin
TETE_FORME = V(.89, .96, .93)  # crâne resserré : largeurs rapportées à l'envergure des cornes
CORNE_FORME = V(1.0, .96, .93)
