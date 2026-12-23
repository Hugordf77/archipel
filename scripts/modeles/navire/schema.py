# Schéma coté du navire médiéval : mesures prises sur docs/navires-medievaux/reference.webp, reportées en mètres.
#   python3 scripts/modeles/navire/schema.py   →  docs/navires-medievaux/schema-cote.png
# Échelle : de la pointe de l'avant (x 100) à la galerie arrière (x 802), vue de côté du bas = 32 m.
from PIL import Image, ImageDraw, ImageFont

REF = 'docs/navires-medievaux/reference.webp'
PM = 702 / 32.0  # pixels par mètre, vue de côté
QUILLE = 979
K = 2.6  # agrandissement de la vue de côté
JAUNE, BLEU, VERT, ROUGE, BLANC = (255, 214, 90), (110, 205, 255), (150, 235, 150), (255, 130, 110), (240, 240, 240)
F = lambda t: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', t)
P = lambda v, c=',': f'{v:.1f}'.replace('.', c) + ' m'

im = Image.open(REF).convert('RGB').point(lambda v: min(255, int(v * 1.25 + 14)))
L, H = 3000, 2420
o = Image.new('RGB', (L, H), (14, 14, 14))
d = ImageDraw.Draw(o)


def texte(x, y, t, c=BLANC, s=26, a='lm'):
    if not t:
        return
    b = d.textbbox((x, y), t, font=F(s), anchor=a)
    d.rectangle((b[0] - 5, b[1] - 3, b[2] + 5, b[3] + 3), fill=(14, 14, 14))
    d.text((x, y), t, font=F(s), fill=c, anchor=a)


def cote(p, q, t, c, s=26, dt=(0, 0)):
    d.line([p, q], fill=c, width=3)
    h = abs(p[1] - q[1]) < abs(p[0] - q[0])
    for x, y in (p, q):
        d.line([(x, y - 11), (x, y + 11)] if h else [(x - 11, y), (x + 11, y)], fill=c, width=3)
    texte((p[0] + q[0]) / 2 + dt[0], (p[1] + q[1]) / 2 + dt[1], t, c, s, 'mm')


# --- vue de côté -------------------------------------------------------------------------------------------------
X0, Y0, OX, OY = 15, 505, 330, 120
v = im.crop((X0, Y0, 820, 985))
o.paste(v.resize((int(v.width * K), int(v.height * K)), Image.LANCZOS), (OX, OY))
S = lambda x, y: (OX + (x - X0) * K, OY + (y - Y0) * K)
m = lambda y: (QUILLE - y) / PM
texte(40, 50, 'Navire médiéval : schéma coté d’après la référence (1 m = 21,9 pixels ; hauteurs depuis le dessous de la quille)', BLANC, 38)

# hauteurs, à droite
for y, x, t in [(512, 420, 'pointe du grand mât'), (573, 435, 'hune haute'), (592, 662, 'pointe de l’artimon'), (643, 708, 'vergue d’artimon'), (672, 766, 'lanterne du milieu'), (690, 452, 'hune basse'),
                (717, 796, 'lanternes de côté'), (787, 802, 'haut de la galerie'), (853, 800, 'bas de la galerie')]:
    a, b = S(x + 6, y), S(826, y)
    for q in range(int(a[0]), int(b[0]), 16):
        d.line([(q, a[1]), (q + 7, a[1])], fill=BLEU, width=2)
    texte(b[0] + 14, b[1], f'{P(m(y))}  {t}', BLEU)
# hauteurs, à gauche
for y, x, t in [(592, 352, 'grande vergue'), (664, 200, 'vergue de misaine'), (758, 24, 'bout du beaupré'), (800, 100, 'pointe de l’avant'), (880, 380, 'creux du pont'), (907, 380, 'sabords')]:
    a, b = S(4, y), S(x, y)
    for q in range(int(a[0]), int(b[0]), 16):
        d.line([(q, a[1]), (q + 7, a[1])], fill=BLEU, width=2)
    texte(OX - 34, a[1], f'{t}  {P(m(y))}', BLEU, 24, 'rm')
# ligne d'eau
y = QUILLE - 2 * PM
d.line([S(0, y), S(830, y)], fill=VERT, width=4)
texte(S(836, y)[0], S(836, y)[1], 'eau : 2,0 m sous l’eau', VERT)
texte(OX - 34, S(0, y)[1], 'ligne d’eau', VERT, 24, 'rm')
# longueurs, dessous
for i, (a, b, t) in enumerate([(100, 802, 'coque : 32,0 m'), (24, 806, 'hors tout : 35,6 m')]):
    yy = S(0, 985)[1] + 34 + 48 * i
    cote((S(a, 0)[0], yy), (S(b, 0)[0], yy), t, JAUNE)
yy = S(0, 985)[1] + 130
for a, b in [(100, 237), (237, 422), (422, 653), (653, 802)]:
    cote((S(a, 0)[0], yy), (S(b, 0)[0], yy), P((b - a) / PM), JAUNE)
texte(OX - 34, yy, 'écarts des mâts', JAUNE, 24, 'rm')
for x in (237, 422, 653):
    d.line([S(x, 800 if x == 237 else 985), (S(x, 0)[0], yy)], fill=(150, 126, 60), width=1)
yy += 48
cote((S(245, 0)[0], yy), (S(725, 0)[0], yy), 'quille : ' + P(480 / PM), JAUNE)
# détails
cote(S(391, 925), S(457, 925), P(66 / PM), ROUGE, 24, (0, 24))
cote(S(478, 593), S(478, 768), P(175 / PM), ROUGE, 24, (56, 0))
cote(S(150, 672), S(150, 795), P(123 / PM), ROUGE, 24, (-52, 0))
cote(S(580, 645), S(580, 772), P(127 / PM), ROUGE, 24, (-52, 0))
cote(S(424, 516), S(594, 516), 'flamme ' + P(170 / PM), ROUGE, 24, (0, -20))
# enfant de 1,3 m sur le pont du milieu
a, b = S(545, 880), S(545, 880 - 1.3 * PM)
d.rounded_rectangle((a[0] - 9, b[1], a[0] + 9, a[1]), 9, fill=(255, 90, 200))
texte(a[0] + 18, b[1] - 16, 'enfant 1,3 m', (255, 150, 220), 24)


# --- vues de face et de dos : largeurs ---------------------------------------------------------------------------
def bout(x0, y0, x1, y1, ox, titre, pm, l, bas):
    k, oy = 1.8, 1690
    c = im.crop((x0, y0, x1, y1))
    k = 690 / c.height
    o.paste(c.resize((int(c.width * k), int(c.height * k)), Image.LANCZOS), (ox, oy))
    texte(ox, oy - 26, titre, BLANC, 30)
    q = lambda x, y: (ox + (x - x0) * k, oy + (y - y0) * k)
    for a, b, y, t in l:
        cote(q(a, y), q(b, y), '', JAUNE)
        d.line([q(b, y), (ox + c.width * k + 20, q(b, y)[1])], fill=(150, 126, 60), width=1)
        texte(ox + c.width * k + 26, q(b, y)[1], f'{P((b - a) / pm)}  {t}', JAUNE, 25)


bout(1005, 0, 1310, 508, 60, 'De face', 497 / 21.3, [
    (1049, 1263, 128, 'vergue'), (1023, 1291, 322, 'rambarde, au plus large'), (1038, 1279, 392, 'coque, au plus large'), (1064, 1250, 455, 'coque à la ligne d’eau')], 0)
bout(1015, 515, 1295, 1012, 860, 'De dos', 486 / 21.3, [
    (1062, 1240, 604, 'vergue haute'), (1034, 1281, 684, 'vergue basse'), (1097, 1224, 805, 'galerie'), (1047, 1267, 897, 'coque, au plus large')], 0)

# --- lecture -----------------------------------------------------------------------------------------------------
x, y = 1660, 1664
texte(x, y, 'Ce que l’image dit, et ce que le texte demandait', BLANC, 32)
for i, (a, b, c) in enumerate([('', 'image', 'texte'), ('longueur de coque', '32 m', '32 m'), ('largeur de coque', '10 m', '8 à 9 m'), ('pointe du grand mât', '21 m', '30 m'),
                               ('sabords par côté', '4 + 2 superposés', '5 + 2 superposés'), ('étages de la galerie', '1,4 et 1,6 m', 'taille d’adulte')]):
    yy = y + 60 + i * 52
    diff = i > 1
    d.text((x, yy), a, font=F(28), fill=BLANC, anchor='lm')
    d.text((x + 420, yy), b, font=F(28), fill=JAUNE if i else BLANC, anchor='lm')
    d.text((x + 760, yy), c, font=F(28), fill=ROUGE if diff else BLANC, anchor='lm')
for i, t in enumerate(['Jaune : longueurs et largeurs. Bleu : hauteurs. Rouge : détails.',
                       'Largeurs à 5 % près : les vues de face et de dos ont une perspective.',
                       'Pointe de misaine : 18,5 m, prise sur la vue du haut (absente de celle-ci).',
                       'Vergues : environ 9 m, tournées d’à peu près 33° sur les vues de côté,',
                       'droites sur les vues de face et de dos.']):
    d.text((x, y + 410 + i * 40), t, font=F(25), fill=(200, 200, 200), anchor='lm')
o.save('docs/navires-medievaux/schema-cote.png', optimize=True)
print({n: round(m(y), 1) for n, y in dict(grand=512, hune_h=573, vergue=592, artimon=592, v_art=643, hune_b=690, v_mis=664, beaupre=758, avant=800, lanterne=672, lat=717, gal_h=787, gal_m=820, gal_b=853, dunette=808, pont=880, sabord=907).items()})
