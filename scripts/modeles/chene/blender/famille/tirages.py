"""Tire des arbres au sort et en dessine l'ombre (face et côté), sans Blender. Usage : python3 tirages.py <dossier> <première graine> <nombre>
Rejette d'office ce qui penche trop, sort des tailles voulues, ou fait une boule pleine. Une vignette par arbre gardé."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from port import Arbre, ECHELLE
from hasard import tire

dossier, debut, nb = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
os.makedirs(dossier, exist_ok=True)
PX, L, H = 24, 330, 262


def ombre(a, axe):
    k = 2
    im = Image.new('L', (L * k, H * k), 0); d = ImageDraw.Draw(im)
    P = lambda p: np.stack([L * k / 2 + p[:, axe] * ECHELLE * PX * k, (H - 8) * k - p[:, 2] * ECHELLE * PX * k], 1)
    for t in a.vif + a.mort:
        q, r = P(t.p), t.r * ECHELLE * PX * k
        for i in range(0, len(q) - 1, 2):
            j = min(i + 2, len(q) - 1)
            d.line((*q[i], *q[j]), fill=255, width=max(1, round(2 * r[i])))
            if r[i] > 2:
                d.ellipse((*(q[i] - r[i]), *(q[i] + r[i])), fill=255)
    f = a.feuilles
    for (x, y), v in zip(P(f['pos']), P(f['pos'] + f['axe'] * f['taille'][:, None])):
        d.line((x, y, *v), fill=255, width=4)
    return im.resize((L, H), Image.LANCZOS)


for s in range(debut, debut + nb):
    try:
        a = Arbre(tire(s))
    except Exception as e:
        print(s, 'échec', repr(e)[:80]); continue
    m = a.mesures()
    f = a.feuilles['pos'] * ECHELLE
    ecart = float(np.hypot(*f[:, :2].mean(0)))
    vues = [ombre(a, 0), ombre(a, 1)]
    plein = []
    for v in vues:
        b = np.asarray(v) > 100
        haut = b[:H - 8 - round(2.2 * PX)]
        ys, xs = np.where(haut)
        plein.append(haut.sum() / (np.ptp(ys) * np.ptp(xs)))
    ok = 6.9 <= m['hauteur_m'] <= 10.1 and m['largeur_m'] <= 12.5 and ecart < 2.4 and np.mean(plein) < .60
    json.dump({**m, 'ecart': ecart, 'plein': float(np.mean(plein)), 'ok': bool(ok)}, open(f'{dossier}/{s}.json', 'w'))
    if ok:
        page = Image.new('L', (2 * L, H), 255)
        for i, v in enumerate(vues):
            page.paste(20, (i * L, 0), v)
        d = ImageDraw.Draw(page); d.line((0, H - 8, 2 * L, H - 8), fill=170); d.text((6, 4), f"{s}   {m['hauteur_m']:.1f} x {m['largeur_m']:.1f} m", fill=0)
        page.save(f'{dossier}/{s}.png')
