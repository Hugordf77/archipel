"""Compare les couleurs moyennes de la pierre entre l'image et un rendu de face. Usage : python3 couleurs.py <ref> <rendu>"""
import sys

import numpy as np
from PIL import Image

r = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(float)
m = np.asarray(Image.open(sys.argv[2]).convert("RGB").resize((768, 512), 3)).astype(float)
for n, (a, b, c, d) in dict(pec=(455, 140, 495, 170), abdo=(400, 180, 475, 215), epaule=(290, 120, 330, 160), genou=(335, 300, 375, 340), pied=(320, 450, 370, 480),
                            rune=(425, 105, 450, 135), tibia_G=(440, 360, 460, 390), main_D=(180, 320, 225, 350)).items():
    x, y = r[b:d, a:c].reshape(-1, 3), m[b:d, a:c].reshape(-1, 3)
    print(f"{n:8s} image {x.mean(0).round()}  rendu {y.mean(0).round()}")
