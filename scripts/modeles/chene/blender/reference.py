"""Chêne : lecture de l'image de référence (étiquettes fond / écorce / feuillage par vue, dans le cadre commun)."""
import numpy as np
from PIL import Image
import cotes as C

FOND, ECORCE, FEUILLE = 0, 1, 2


def etiquettes(rgb):
    a = rgb.astype(int)
    r, v, b = a[..., 0], a[..., 1], a[..., 2]
    sature = a.max(2) - a.min(2)
    plein = (sature > 28) | (a.sum(2) < 360)
    return np.where(plein, np.where(v >= r - 2, FEUILLE, ECORCE), FOND)


def vue(chemin, nom, ppm):
    """Vue de l'image recalée dans le cadre commun, à `ppm` pixels par mètre."""
    cx, a, b, _ = C.VUES[nom]
    im = Image.open(chemin).convert('RGB')
    page = Image.new('RGB', (round(C.CADRE_L * C.PX_M), round(C.CADRE_H * C.PX_M)), (222, 222, 221))
    haut = round(C.SOL_PX - (C.MI_HAUTEUR + C.CADRE_H / 2) * C.PX_M)
    page.paste(im.crop((a, max(haut, 0), b, 640)), (round(page.width / 2 + a - cx), max(0, -haut)))
    return page.resize((round(C.CADRE_L * ppm), round(C.CADRE_H * ppm)), Image.LANCZOS)
