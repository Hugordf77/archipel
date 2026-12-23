# Planche des captures du banc des navires : python3 scripts/rendu/planche_navires.py navires-e0 "titre"
import sys
from PIL import Image, ImageDraw, ImageFont
pre, titre = sys.argv[1], sys.argv[2]
V = [('profil-midi', 'De côté'), ('troisquarts-midi', 'Trois quarts avant'), ('pont-midi', 'Le pont'), ('face-midi', 'De face'), ('dos-midi', 'De dos'), ('port-midi', 'Depuis le port'),
     ('rive-midi', 'Depuis la rive, midi'), ('rive-soir', 'Depuis la rive, soir'), ('rive-nuit', 'Depuis la rive, nuit')]
W, H, T = 800, 600, 70
o = Image.new('RGB', (W * 3, H * 3 + T), (14, 14, 14))
d = ImageDraw.Draw(o)
F = lambda t: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', t)
d.text((20, T // 2), titre, font=F(34), fill='white', anchor='lm')
for i, (n, t) in enumerate(V):
    x, y = i % 3 * W, i // 3 * H + T
    o.paste(Image.open(f'captures/{pre}-{n}.png').convert('RGB').resize((W, H), Image.LANCZOS), (x, y))
    d.rectangle((x, y, x + 16 + d.textlength(t + ' (jeu)', font=F(24)), y + 36), fill=(14, 14, 14))
    d.text((x + 8, y + 18), t + ' (jeu)', font=F(24), fill='white', anchor='lm')
o.save(f'captures/{pre}-planche.jpg', quality=88)
