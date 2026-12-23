"""Logo « Aurelia » en relief, à partir du dessin officiel (aurelia.webp, 2 000 px) → public/modeles/logo.glb.

    python3 scripts/ui/logo/sculpte.py [dossier de contrôle]

Pièces : « socle » (la silhouette, bronze sombre, épaisse), « or » et sa « tranche » (lettres et branches, taillées en
chanfrein au-dessus du socle, séparées par le trait brun du dessin), « etoile » (à facettes, refaite au trait net) et
« feuille_N » / « envers_N » : chaque feuille à part, avec son bord de bronze, posée sur son attache (elle peut s'envoler).
Le relief fin (chanfreins, épis gravés, nervures) est dans la carte de relief ; la matière (or ou émail des feuilles) dans la
carte couleur et la carte de matière (occlusion, rugosité, métal). Unités : largeur du dessin = 2, centre en 0, face vers +Z.
numpy, scipy et OpenCV seulement (déjà sur la machine).
"""
import io
import json
import os
import struct
import sys

import cv2
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import Delaunay

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, '..', '..', '..', 'public', 'modeles', 'logo.glb')
EPAISSEUR = 74.0  # du socle (px du dessin)
EPAISSEUR_FEUILLE = 11.0
ARETE = 4.0  # arrondi du bord du socle
MUR = 7.0  # l'or sort du socle d'autant avant son chanfrein
CHANFREIN = 10.0
ETOILE = (1534.0, 183.0)

im = cv2.imread(os.path.join(ICI, 'aurelia.webp'), cv2.IMREAD_UNCHANGED)
im = cv2.copyMakeBorder(im, 24, 24, 24, 24, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0))
B = 24
H, W = im.shape[:2]
cx, cy = ETOILE[0] + B, ETOILE[1] + B
bgr = im[..., :3].astype(np.float32)
alpha = im[..., 3].astype(np.float32) / 255
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)


def propre(m, trous=260, miettes=230):
    """sans miettes ni petits trous"""
    m = m.astype(bool)
    for inverse, taille in ((False, miettes), (True, trous)):
        q = ~m if inverse else m
        lab, n = nd.label(q)
        t = nd.sum_labels(q, lab, np.arange(n + 1))
        petit = (t < taille)[lab] & q
        m = m | petit if inverse else m & ~petit
    return m


def distance(m, lisse):
    """distance signée au bord (px, > 0 dedans), adoucie : le tracé perd les dents du dessin"""
    d = nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)
    return nd.gaussian_filter(d.astype(np.float32), lisse)


def polygone(pts):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.round((np.array(pts, np.float32) + (0 if pts is None else B)) * 16).astype(np.int32)], 1, shift=4)
    return m.astype(bool)


# --- étoile, anneau et haut du I, refaits au trait net -------------------------------------------------------------------
BRANCHES = [(0, -121), (114, 0), (0, 80), (-114, 0)]  # haut, droite, bas, gauche
CREUX = 17.0
star = []
for k in range(4):
    star.append((ETOILE[0] + BRANCHES[k][0], ETOILE[1] + BRANCHES[k][1]))
    s = [(1, -1), (1, 1), (-1, 1), (-1, -1)][k]
    star.append((ETOILE[0] + s[0] * CREUX, ETOILE[1] + s[1] * CREUX))
m_star = polygone(star)
r = np.hypot(X - cx, Y - cy)
m_ring = (r > 59) & (r < 67)
m_i = polygone([(1481, 207), (1592, 207), (1592, 213), (1571, 224), (1562, 246), (1561, 300), (1508, 300), (1508, 246), (1500, 224), (1481, 213)])
autour = (r < 76) & (Y < 262 + B) | m_star

lab = cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2LAB)[..., 0]
clair = (alpha > 0.5) & (lab > 105)
clair[nd.binary_dilation(m_star, iterations=9) & (Y < 300 + B)] = False
clair[autour] = False
# loin de l'étoile : le I du dessin ; près d'elle : les pièces refaites
clair |= m_ring | m_i
or_ = propre(clair)
silhouette = alpha > 0.5
silhouette[autour] = False
silhouette |= nd.binary_dilation(m_star | m_ring | m_i, iterations=6) & (r < 150)
silhouette = propre(silhouette | nd.binary_dilation(or_, iterations=2), 60)

d_or = distance(or_, 1.5)

# --- matière : émail des feuilles ou or -----------------------------------------------------------------------------------
poids = or_.astype(np.float32)


def moyenne(c, s):
    n = nd.gaussian_filter(poids, s) + 1e-4
    return np.dstack([nd.gaussian_filter(c[..., k] * poids, s) / n for k in range(c.shape[2])])


doux = moyenne(bgr, 7)
sat = 1 - doux.min(2) / np.maximum(doux.max(2), 1)
feuille = np.clip((sat - 0.74) / 0.1, 0, 1)
# seules les pièces de feuillage en portent (jamais une lettre) ; leurs parties larges sont des feuilles, même pâles
pieces_lab, nb = nd.label(or_)
FEUILLAGE = [(250, 220), (190, 325), (400, 250), (465, 315), (420, 340), (125, 265), (200, 415), (470, 435), (390, 475), (575, 480), (78, 505), (1920, 395), (1978, 395), (1935, 465), (1665, 515), (930, 525), (980, 510), (1345, 535), (1860, 550), (640, 160), (463, 240)]
vert = np.isin(pieces_lab, [q for q in {pieces_lab[y + B, x + B] for x, y in FEUILLAGE} if q])
vert |= or_ & (Y > 462 + B) & (X > 1290 + B) & (X < 1770 + B) & ~((X > 1715 + B) & (Y < 515 + B))
rond = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))
large = cv2.dilate(cv2.morphologyEx((or_ & vert).astype(np.uint8), cv2.MORPH_OPEN, rond), np.ones((5, 5), np.uint8))
feuille = np.maximum(feuille, large) * vert
feuille = nd.gaussian_filter(feuille * poids, 2.5) / (nd.gaussian_filter(poids, 2.5) + 1e-3)
feuille[(r < 95)] = 0

# chaque feuille à part ; le trait brun qui l'entoure va avec elle (chaque point du socle suit la pièce la plus proche)
f_lab, nf = nd.label(propre((feuille > 0.5) & or_, 60, 150))
# la longue feuille du bas prolonge la branche et le bout de la vrille est de l'or : ils ne s'envolent pas
for x, y in ((1386, 500), (130, 470)):
    if f_lab[y + B, x + B]:
        f_lab[f_lab == f_lab[y + B, x + B]] = 0
f_lab = nd.grey_dilation(f_lab, size=(3, 3)) * or_
proche = nd.distance_transform_edt(~or_, return_distances=False, return_indices=True)
zone = f_lab[tuple(proche)]
or_seul = propre(or_ & (f_lab == 0), 260, 60)
feuilles = []
for q in range(1, nf + 1):
    m = f_lab == q
    if not m.any():
        continue
    # attache : là où la feuille touche la branche ; seule en l'air, son milieu
    contact = m & nd.binary_dilation(or_seul, iterations=6)
    if contact.sum() <= 3:  # séparée de sa branche par le seul trait brun
        contact = m & nd.binary_dilation(or_seul, iterations=16)
    ys, xs = np.nonzero(contact if contact.sum() > 3 else m)
    feuilles.append((m, silhouette & (zone == q), np.array([xs.mean(), ys.mean()]), bool(contact.sum() > 3)))
socle = propre(silhouette & ((zone == 0) | nd.binary_dilation(or_seul, iterations=5)), 60, 200)
d_seul = distance(or_seul, 1.2)
d_so = distance(socle, 1.6)

# --- hauteur --------------------------------------------------------------------------------------------------------------
dd = np.maximum(d_or, 0)
taille = np.minimum(dd, CHANFREIN)
face = np.clip((dd - CHANFREIN) / 4, 0, 1)
# lettres : chanfrein franc, face à peine bombée ; feuilles : coussin
h_or = taille * 0.95 + face * np.minimum(dd - CHANFREIN, 16).clip(0) * 0.06
h_fe = 11 * np.sqrt(1 - (1 - np.clip(dd / 24, 0, 1)) ** 2 + 1e-6)
haut = h_or * (1 - feuille) + h_fe * feuille
haut = nd.gaussian_filter(haut, 1.1)
# gravure : les épis du dessin et les nervures des feuilles
lum = (bgr @ np.array([0.114, 0.587, 0.299], np.float32)) / 255
moy = moyenne(lum[..., None], 9)[..., 0]
grav = nd.gaussian_filter(np.where(or_, lum - moy, 0), 1.0) * np.clip((r - 82) / 8, 0, 1)
dedans = np.clip((dd - CHANFREIN - 1) / 4, 0, 1) * (1 - feuille) + np.clip((dd - 3) / 4, 0, 1) * feuille
relief = haut + grav * dedans * (5.5 * (1 - feuille) + 6.0 * feuille)
gx = cv2.Sobel(relief, cv2.CV_32F, 1, 0, scale=1 / 8)
gy = cv2.Sobel(relief, cv2.CV_32F, 0, 1, scale=1 / 8)
n = np.dstack([-gx, gy, np.ones_like(gx)])
n /= np.linalg.norm(n, axis=2, keepdims=True)

# --- cartes ---------------------------------------------------------------------------------------------------------------
v = np.clip((Y - B) / (H - 2 * B), 0, 1)[..., None]
or_haut, or_bas = np.array([255, 214, 132.0]), np.array([242, 158, 66.0])  # sRVB
c_or = or_haut * (1 - v) + or_bas * v
c_or = c_or * (1 + 0.35 * np.clip(grav, -0.35, 0.2) * dedans)[..., None]
c_fe = moyenne(bgr, 1.6)[..., ::-1]
gris = c_fe.mean(2, keepdims=True)
c_fe = np.clip(gris + (c_fe - gris) * 1.12, 0, 255)
couleur = np.clip(c_or * (1 - feuille[..., None]) + c_fe * feuille[..., None], 0, 255)
rug = 0.2 + 0.16 * dedans + 0.1 * np.clip(-grav * 4, 0, 1) * dedans
rug = rug * (1 - feuille) + 0.28 * feuille
metal = 1 - 0.75 * feuille
occ = 1 - 0.35 * np.clip(-grav * 3, 0, 1) * dedans
orm = np.dstack([occ, rug, metal]) * 255
# hors des pièces : la couleur du bord se prolonge (pas de liseré)
idx = nd.distance_transform_edt(~or_, return_distances=False, return_indices=True)
couleur, orm, n = couleur[tuple(idx)], orm[tuple(idx)], np.where((d_or > -2)[..., None], n, [0, 0, 1])


# --- maillages ------------------------------------------------------------------------------------------------------------
def pos(p, z):
    """px → repère du logo"""
    return np.column_stack([(p[:, 0] - W / 2), (H / 2 - p[:, 1]), np.broadcast_to(z, len(p))]) * (2 / (W - 2 * B))


def lit(c, p):
    return nd.map_coordinates(c, [p[:, 1], p[:, 0]], order=1, mode='nearest')


def contours(d, niveau, pas):
    """tracés du niveau de d, au sous-pixel, repris au pas régulier (arêtes vives gardées)"""
    k = 3
    g = cv2.resize(d, None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR)
    cs, _ = cv2.findContours((g > niveau).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        p = (c[:, 0].astype(np.float64) + 0.5) / k - 0.5
        if len(p) < 40:
            continue
        p = nd.gaussian_filter1d(p, 2.0, axis=0, mode='wrap')
        for _ in range(2):  # ramené sur le niveau exact
            q = lit(d, p) - niveau
            e = 0.6
            g2 = np.column_stack([lit(d, p + [e, 0]) - lit(d, p - [e, 0]), lit(d, p + [0, e]) - lit(d, p - [0, e])]) / (2 * e)
            p = p - g2 * np.clip(q / np.maximum((g2 ** 2).sum(1), 0.2), -0.8, 0.8)[:, None]
        # moins de points où c'est droit
        a = cv2.approxPolyDP((p * 64).astype(np.int32)[:, None], 0.16 * 64, True)[:, 0] / 64.0
        s = []
        for i in range(len(a)):
            u, w = a[i], a[(i + 1) % len(a)]
            m = max(1, int(np.ceil(np.hypot(*(w - u)) / pas)))
            s += [u + (w - u) * j / m for j in range(m)]
        out.append(np.array(s))
    return out


def tranche(anneaux, d, dehors):
    """triangles entre des tracés : Delaunay, puis ce qui tombe hors de la forme est retiré"""
    p = np.unique(np.round(np.vstack(anneaux), 3), axis=0)
    t = Delaunay(p).simplices
    c = p[t].mean(1)
    m = p[t][:, [0, 1, 2]] * 0.5 + p[t][:, [1, 2, 0]] * 0.5
    ok = (lit(d, c) > dehors) & np.all([lit(d, m[:, k]) > dehors - 0.6 for k in range(3)], axis=0)
    t = t[ok]
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    s = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    t[s > 0] = t[s > 0][:, ::-1]  # face vers +Z (y de l'image vers le bas)
    return p, t[np.abs(s) > 1e-3]


def normale2(d, p):
    e = 1.0
    g = -np.column_stack([lit(d, p + [e, 0]) - lit(d, p - [e, 0]), -(lit(d, p + [0, e]) - lit(d, p - [0, e]))])
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)


def mur(cs, d, etages):
    """bandes le long des tracés ; etages : [(z, inclinaison de la normale vers +Z)], du haut vers le bas"""
    V, N, T = [], [], []
    base = 0
    for c in cs:
        m = len(c)
        n2 = normale2(d, c)
        for z, k in etages:
            V.append(pos(c, z))
            N.append(np.column_stack([n2 * np.sqrt(1 - k * k), np.full(m, k)]))
        i = np.arange(m)
        j = (i + 1) % m
        # sens du tracé : la face doit regarder comme sa normale (y du dessin vers le bas)
        tg = c[j] - c[i]
        sens = np.sum(tg[:, 1] * n2[:, 0] + tg[:, 0] * n2[:, 1]) < 0
        for e in range(len(etages) - 1):
            a, b = base + e * m, base + (e + 1) * m
            q = np.vstack([np.column_stack([a + i, b + i, a + j]), np.column_stack([a + j, b + i, b + j])])
            T.append(q if sens else q[:, ::-1])
        base += m * len(etages)
    return np.vstack(V), np.vstack(N), np.vstack(T)


def uv(p):
    return np.column_stack([(p[:, 0] + 0.5) / W, (p[:, 1] + 0.5) / H])


pieces = []


def face(d, pas=(7, 10, 12)):
    c0 = contours(d, 0.0, pas[0])
    p, t = tranche(c0 + contours(d, 4.0, pas[1]) + contours(d, CHANFREIN, pas[2]), d, 0.0)
    return c0, p, t, MUR + np.maximum(lit(haut, p), 0)


def plaque(d, epais, pas=(9, 12)):
    """bronze : face plate, bord arrondi, flancs, dos"""
    s0 = contours(d, 0.0, pas[0])
    p, t = tranche(s0 + contours(d, ARETE, pas[1]), d, 0.0)
    bord = np.clip(1 - lit(d, p) / ARETE, 0, 1)
    g = normale2(d, p) * (bord * 0.7)[:, None]
    dessus = np.column_stack([g, np.sqrt(1 - (g ** 2).sum(1))])
    V2, N2, T2 = mur(s0, d, [(-ARETE * 0.6, 0.6), (-ARETE * 1.6, 0.0), (-epais + ARETE, 0.0), (-epais, -0.6)])
    dos = pos(p, -epais)
    n1, n2 = len(p), len(p) + len(V2)
    return np.vstack([pos(p, -bord * ARETE * 0.6), V2, dos]), np.vstack([dessus, N2, np.tile([0, 0, -1.0], (n1, 1))]), np.vstack([t, T2 + n1, t[:, ::-1] + n2])


# or : la face (relief dans la carte), puis ses murs
c0, p, t, z = face(d_seul)
pieces.append(('or', pos(p, z), np.tile([0, 0, 1.0], (len(p), 1)), uv(p), t, None))
V, N, T = mur(c0, d_seul, [(MUR + 0.2, 0.0), (-2, 0.0)])
pieces.append(('tranche', V, N, None, T, None))
V, N, T = plaque(d_so, EPAISSEUR)
pieces.append(('socle', V, N, None, T, None))
for q, (m, zq, ancre, tenue) in enumerate(feuilles):
    d = distance(m, 1.0)
    c0, p, t, z = face(d, (6, 9, 10))
    if not c0 or not len(t):
        continue
    o = pos(ancre[None], 0.0)[0]
    milieu = pos(p, 0).mean(0) - o
    infos = {'attachee': tenue, 'axe': [round(float(v), 4) for v in milieu[:2]]}
    # les deux faces sont en émail : en vol, elle tourne sur elle-même
    dos = np.vstack([np.tile([0, 0, 1.0], (len(p), 1)), np.tile([0, 0, -1.0], (len(p), 1))])
    pieces.append((f'feuille_{q}', np.vstack([pos(p, z), pos(p, -EPAISSEUR_FEUILLE - 0.5 - 0.5 * (z - MUR))]) - o, dos, np.vstack([uv(p), uv(p)]), np.vstack([t, t[:, ::-1] + len(p)]), (o, infos)))
    V, N, T = mur(c0, d, [(MUR + 0.2, 0.0), (-2, 0.0)])
    V2, N2, T2 = plaque(distance(zq, 1.2), EPAISSEUR_FEUILLE, (8, 10))
    pieces.append((f'envers_{q}', np.vstack([V, V2]) - o, np.vstack([N, N2]), None, np.vstack([T, T2 + len(V)]), (o, infos)))
print(f'{len(feuilles)} feuilles, {sum(f[3] for f in feuilles)} sur les branches')
# étoile : huit facettes, et leur tranche
E = pos(np.array(star) + B, 5.0)
centre = pos(np.array([[cx, cy]]), 27.0)[0]
bas = pos(np.array(star) + B, -4.0)
V, T = [], []
for i in range(8):
    j = (i + 1) % 8
    for tri in ((centre, E[j], E[i]), (E[i], E[j], bas[i]), (E[j], bas[j], bas[i])):
        T.append([len(V), len(V) + 1, len(V) + 2])
        V += tri
V = np.array(V)
T = np.array(T)
f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
if f[0, 2] < 0:
    T = T[:, ::-1]
    f = -f
f /= np.linalg.norm(f, axis=1, keepdims=True)
pieces.append(('etoile', V, np.repeat(f, 3, axis=0), None, T, None))


# --- fichier --------------------------------------------------------------------------------------------------------------
def webp(rgb, q):
    im8 = np.clip(np.round(rgb), 0, 255).astype(np.uint8)
    ok, b = cv2.imencode('.webp', im8[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, q])
    return b.tobytes()


images = [webp(couleur, 90), webp((n * 0.5 + 0.5) * 255, 94), webp(orm, 88)]
tampon = io.BytesIO()
vues, acces, mailles, noeuds = [], [], [], []


def vue(b, cible=None):
    while tampon.tell() % 4:
        tampon.write(b'\0')
    vues.append({'buffer': 0, 'byteOffset': tampon.tell(), 'byteLength': len(b), **({'target': cible} if cible else {})})
    tampon.write(b)
    return len(vues) - 1


def acc(a, genre, cible):
    a = np.ascontiguousarray(a)
    comp = 5126 if a.dtype == np.float32 else 5125
    d = {'bufferView': vue(a.tobytes(), cible), 'componentType': comp, 'count': a.size if genre == 'SCALAR' else len(a), 'type': genre}
    if genre == 'VEC3':
        d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    acces.append(d)
    return len(acces) - 1


total = 0
for nom, V, N, U, T, place in pieces:
    at = {'POSITION': acc(V.astype(np.float32), 'VEC3', 34962), 'NORMAL': acc(N.astype(np.float32), 'VEC3', 34962)}
    if U is not None:
        at['TEXCOORD_0'] = acc(U.astype(np.float32), 'VEC2', 34962)
    mailles.append({'name': nom, 'primitives': [{'attributes': at, 'indices': acc(T.astype(np.uint32).ravel(), 'SCALAR', 34963), 'material': 0 if U is not None else 1}]})
    noeuds.append({'name': nom, 'mesh': len(mailles) - 1, **({'translation': [float(v) for v in place[0]], 'extras': place[1]} if place else {})})
    total += len(T)
    print(f'{nom:12s} {len(T):6d} triangles, {len(V):6d} sommets')
im_vues = [vue(b) for b in images]
tex = lambda k: {'index': k}
gltf = {
    'asset': {'version': '2.0', 'generator': 'scripts/ui/logo/sculpte.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(noeuds)))}],
    'nodes': noeuds, 'meshes': mailles, 'accessors': acces, 'bufferViews': vues,
    'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
    'images': [{'bufferView': v, 'mimeType': 'image/webp'} for v in im_vues],
    'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
    'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': k}}} for k in range(3)],
    'materials': [
        {'name': 'or', 'normalTexture': tex(1), 'occlusionTexture': tex(2), 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicRoughnessTexture': tex(2)}},
        {'name': 'uni', 'pbrMetallicRoughness': {'baseColorFactor': [0.3, 0.12, 0.04, 1], 'metallicFactor': 1, 'roughnessFactor': 0.35}},
    ],
}
while tampon.tell() % 4:
    tampon.write(b'\0')
gltf['buffers'] = [{'byteLength': tampon.tell()}]
j = json.dumps(gltf, separators=(',', ':')).encode()
j += b' ' * (-len(j) % 4)
b = tampon.getvalue()
with open(SORTIE, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)
print(f'{total} triangles, {os.path.getsize(SORTIE) / 1024:.0f} Ko (images {[len(i) // 1024 for i in images]} Ko)')

if len(sys.argv) > 1:
    o = sys.argv[1]
    lum = np.clip(n @ (np.array([-0.45, 0.6, 0.66])), 0, 1)
    cv2.imwrite(os.path.join(o, 'c_relief.png'), np.where(or_ , lum * 255, silhouette * 40).astype(np.uint8))
    cv2.imwrite(os.path.join(o, 'c_couleur.png'), couleur[..., ::-1])
    coul = np.random.default_rng(4).integers(70, 255, (nf + 1, 3))
    coul[0] = 0
    v = coul[zone] * silhouette[..., None] // 2 + coul[f_lab] // 2 + (or_seul * 90 + socle * 40)[..., None]
    for q, (_, _, a, tenue) in enumerate(feuilles):
        cv2.circle(v := np.ascontiguousarray(v.astype(np.uint8)), (int(a[0]), int(a[1])), 5, (255, 255, 255) if tenue else (0, 0, 255), -1)
    cv2.imwrite(os.path.join(o, 'c_feuille.png'), v)
