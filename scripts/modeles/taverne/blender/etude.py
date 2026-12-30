"""Agrandissements de docs/taverne/reference.webp et planches de comparaison (sans Blender, Pillow seulement).
python3 etude.py : captures/blender/taverne/etude/<zone>.jpg ; python3 etude.py planche [suffixe] : etude, rendu et silhouette côte à côte."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../..")
DOS = os.path.join(RACINE, "captures/blender/taverne")
ZONES = dict(
    cheminee=(60, 190, 480, 650), lustre=(580, 0, 1030, 340), comptoir=(910, 320, 1440, 760), escalier=(440, 300, 950, 720), table=(0, 560, 830, 941), galerie=(960, 80, 1672, 480),
    fenetres=(440, 50, 830, 520), charpente=(330, 0, 1320, 260), gauche=(0, 0, 160, 720), droite=(1420, 440, 1672, 720), tapis=(800, 720, 1440, 830), reserve=(440, 480, 620, 650),
    caisses=(1580, 790, 1672, 941), embleme=(455, 820, 550, 935), ecu=(265, 280, 375, 415),
    lanterne=(1220, 425, 1282, 520), bougie=(183, 695, 290, 818), tonneau=(1405, 665, 1665, 925), tabouret_rouge=(1215, 655, 1307, 757), banniere_rouge=(1280, 0, 1430, 195))


def police(t):
    try:
        return ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", t)
    except OSError:
        return ImageFont.load_default()


def etude():
    im = Image.open(os.path.join(RACINE, "docs/taverne/reference.webp")).convert("RGB")
    os.makedirs(f"{DOS}/etude", exist_ok=True)
    for n, b in ZONES.items():
        c = im.crop(b)
        f = min(1400 / c.width, 1000 / c.height)
        c.resize((round(c.width * f), round(c.height * f)), Image.LANCZOS).save(f"{DOS}/etude/{n}.jpg", quality=88)


def planche(suffixe="", noms=("lanterne", "bougie", "tonneau", "tabouret_rouge", "banniere_rouge"), h=430):
    """Une rangée par pièce : image de référence, rendu Blender, forme noire."""
    R = []
    for n in noms:
        L = [Image.open(p).convert("RGB") for p in (f"{DOS}/etude/{n}.jpg", f"{DOS}/{n}{suffixe}.png", f"{DOS}/{n}-ombre.png") if os.path.exists(p)]
        L = [i.resize((round(i.width * h / i.height), h), Image.LANCZOS) for i in L]
        r = Image.new("RGB", (sum(i.width + 6 for i in L), h), "white")
        x = 0
        for i, t in zip(L, ("image", "Blender", "forme")):
            r.paste(i, (x, 0))
            d = ImageDraw.Draw(r)
            d.rectangle((x, 0, x + 12 + 9 * len(t), 22), fill="white")
            d.text((x + 6, 4), t, fill="black", font=police(15))
            x += i.width + 6
        R.append(r)
    lignes = [R[:2], R[2:4], R[4:]]
    W = max(sum(r.width + 14 for r in l) for l in lignes)
    p = Image.new("RGB", (W, (h + 10) * len(lignes)), "white")
    for j, l in enumerate(lignes):
        x = 0
        for r in l:
            p.paste(r, (x, j * (h + 10)))
            x += r.width + 14
    p.save(f"{DOS}/planche{suffixe}.jpg", quality=88)
    print(p.size)


if __name__ == "__main__":
    if sys.argv[1:2] == ["planche"]:
        planche(*sys.argv[2:3])
    else:
        etude()
