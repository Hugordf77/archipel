# Planche des prises de vue du ciel (scripts/rendu/banc/ciel.js) : une colonne par série, une ligne par vue.
#   python3 scripts/rendu/banc/planche_ciel.py [--vues midi,vol] [--largeur 800] avant [apres]
# Sortie : captures/ciel-planche-<séries>.png
import sys
from PIL import Image, ImageDraw, ImageFont

VUES = ['midi', 'midi-soleil', 'coucher', 'coucher-dos', 'lever', 'nuit', 'zenith', 'vol', 'vol-haut', 'tempete']
args = sys.argv[1:]


def option(nom, defaut):
    if nom not in args:
        return defaut
    i = args.index(nom)
    v = args[i + 1]
    del args[i:i + 2]
    return v


vues = option('--vues', ','.join(VUES)).split(',')
larg = int(option('--largeur', '800'))
sortie = option('--sortie', None)
colonnes = int(option('--colonnes', '0'))
series = args or ['avant']
haut = larg * 9 // 16
try:
    police = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 22)
except OSError:
    police = ImageFont.load_default()
cases = [(s, v) for v in vues for s in series]
nc = colonnes or len(series)
nl = (len(cases) + nc - 1) // nc
p = Image.new('RGB', (nc * larg, nl * haut), (20, 20, 24))
d = ImageDraw.Draw(p)
for i, (s, v) in enumerate(cases):
    x, y = (i % nc) * larg, (i // nc) * haut
    try:
        im = Image.open(f'captures/ciel-{s}-{v}.png').convert('RGB')
    except FileNotFoundError:
        continue
    p.paste(im.resize((larg, haut), Image.LANCZOS), (x, y))
    t = f'{s} · {v}'
    d.rectangle([x, y, x + d.textlength(t, font=police) + 16, y + 32], fill=(0, 0, 0))
    d.text((x + 8, y + 4), t, fill=(255, 255, 255), font=police)
f = sortie or f"captures/ciel-planche-{'-'.join(series)}.png"
p.save(f)
print(f, p.size)
