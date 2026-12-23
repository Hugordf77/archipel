"""Sous-bois, version jeu (2/2) : écrit modeles/sousbois.glb et textures/matieres/litiere-<couleur|relief>-<0|1>.jpg (Python du système : numpy et PIL).

Usage : python3 jeu_glb.py <dossier de jeu.py> <dossier public>
Un maillage par pièce (mesures.py), un par portrait de plante (loin_*, deux plans croisés). Une seule matière, deux images : couleur et
découpe ; relief (rouge, vert : pente ; bleu : ombre des creux). COLOR_0 : teinte (0,5 laisse la photo telle quelle) ; alpha : souplesse
(0 rigide, 1 plie au vent et sous les pas).
"""
import io, json, os, struct, sys
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__))]
import numpy as np
from PIL import Image
import formes as X
import cases as K
from mesures import *

src, public = sys.argv[1:3]
F = np.float32
uni, fond = X.uni, X.fond
Z = np.array([0, 0, 1.])
infos = json.load(open(f'{src}/infos.json'))
charge = lambda nom, q: np.load(f'{src}/{nom}_{q}.npy').astype(float)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, 1) ** (1 / 2.4) - .055)


# ---------------------------------------------------------------------------------------------------- images
def remplir(c, p):
    """Couleur prémultipliée c, part p : le vide est rempli de proche en proche, sans liseré."""
    pyr = [(c, p)]
    while min(pyr[-1][0].shape[:2]) > 2:
        c, p = pyr[-1]; n, m = c.shape[0] // 2, c.shape[1] // 2
        pyr.append(tuple(x[:n * 2, :m * 2].reshape(n, 2, m, 2, -1).sum((1, 3)) for x in (c, p)))
    c, p = pyr[-1]; b = np.where(p > 1e-6, c / np.maximum(p, 1e-6), pyr[0][0].sum((0, 1)) / max(pyr[0][1].sum(), 1e-6))
    for c, p in pyr[-2::-1]:
        iy = np.minimum(np.arange(c.shape[0]) // 2, b.shape[0] - 1); ix = np.minimum(np.arange(c.shape[1]) // 2, b.shape[1] - 1)
        b = np.where(p > .02, c / np.maximum(p, 1e-6), b[iy][:, ix])
    return b


def flou(a, r):
    x = np.arange(-int(3 * r), int(3 * r) + 1); k = np.exp(-(x / r) ** 2 / 2); k /= k.sum()
    for ax in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, len(x) // 2, 'edge'), k, 'valid'), ax, a)
    return a


atlas, relief = np.zeros((K.ATLAS, K.ATLAS, 4)), np.tile([.5, .5, 1.], (K.ATLAS, K.ATLAS, 1))
for nom, (x, y, w, h) in K.CASES.items():
    c, n, o = (charge(nom, q) for q in ('couleur', 'normale', 'creux'))
    al = c[..., 3:]
    if nom.startswith(('racine', 'cepe', 'girolle', 'amanite')):  # cuisson : un point que rien ne couvre reste noir
        al = (c[..., :3].sum(2, keepdims=True) > 1e-5).astype(float)
    c, n, o = remplir(c[..., :3], al), remplir(n[..., :3], al), remplir(o[..., :1], al)
    n = n * 2 - 1
    if nom.startswith('mousse'):  # le bombé du coussin est dans le maillage : la photo ne garde que les brins
        n = n - flou(n, 14) + Z
    n = uni(n * [1, 1, 1] + [0, 0, .15])
    atlas[y:y + h, x:x + w] = np.concatenate([srgb(c), al], 2)
    if nom.startswith(('racine', 'cepe', 'girolle', 'amanite')):
        atlas[y:y + h, x:x + w, 3] = 1
    relief[y:y + h, x:x + w] = np.concatenate([n[..., :1] * .5 + .5, -n[..., 1:2] * .5 + .5, np.clip(o, 0, 1)], 2)


def webp(a, **o):
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(b, 'WEBP', method=6, **o); return b.getvalue()


images = [webp(atlas, quality=86, exact=True, alpha_quality=95), webp(relief, quality=84)]
Image.fromarray((np.clip(atlas, 0, 1) * 255).astype(np.uint8)).save(f'{src}/atlas.png')


def raccord(a):
    """Le débord recopie le bord d'en face : fondu, pour un carreau sans raccord."""
    n = K.ATLAS; d = a.shape[0] - n; t = fond(0, 1, (np.arange(d) + .5) / d)
    for _ in range(2):
        a = np.concatenate([a[n:] * (1 - t)[:, None, None] + a[:d] * t[:, None, None], a[d:n]]).transpose(1, 0, 2)
    return a


if os.path.exists(f'{src}/claire_hauteur.npy'):
    col, rel = [], []
    for nom in ('epaisse', 'claire'):
        c, n, o, h = (raccord(charge(nom, q)[..., :3]) for q in ('couleur', 'normale', 'creux', 'hauteur'))
        n = uni(n * 2 - 1)
        col.append(srgb(c * (.30 + .70 * o[..., :1]))); rel.append(np.concatenate([n[..., :1] * .5 + .5, -n[..., 1:2] * .5 + .5, h[..., :1]], 2))
        print('LITIERE', nom, 'couleur moyenne', col[-1].mean((0, 1)).round(3), 'hauteur', rel[-1][..., 2].mean().round(3), np.percentile(rel[-1][..., 2], [2, 98]).round(2))
    for nom, l, px, q in (('couleur', col, 2048, 84), ('relief', rel, 1024, 82)):  # une image par couche : épaisse, claire
        for k, a in enumerate(l):
            Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).resize((px, px), Image.BOX).save(f'{public}/textures/matieres/litiere-{nom}-{k}.jpg', quality=q, subsampling=0 if nom == 'relief' else 2)


# ---------------------------------------------------------------------------------------------------- pièces
def uv(nom, u, v):
    """u, v de 0 à 1, v vers le haut, dans la case ; un pixel de marge."""
    x, y, w, h = K.CASES[nom]
    return np.stack([(x + 1 + np.asarray(u) * (w - 2)) / K.ATLAS, (y + 1 + (1 - np.asarray(v)) * (h - 2)) / K.ATLAS], -1)


class Piece:
    def __init__(s):
        s.l = []

    def pose(s, S, N, UV, T, teinte=.5, souple=0.):
        n = len(S); t = np.asarray(teinte, float)
        s.l.append(dict(S=np.asarray(S, float), N=np.broadcast_to(N, (n, 3)), UV=np.asarray(UV), C=np.broadcast_to(t.reshape(-1, 1) if t.ndim == 1 and len(t) == n and n != 3 else t, (n, 3)), A=np.broadcast_to(souple, n), T=np.asarray(T).reshape(-1, 3)))

    def carte(s, nom, o, droite, haut, w, h, N=None, teinte=.5, souple=(0., 1.), rangs=1, pli=0., bombe=0.):
        """Carte dressée sur o (milieu du bas) : trois colonnes si pliée, `rangs` rangées, courbée de `bombe` le long de sa hauteur."""
        cols = np.array([-1, 0, 1.]) if pli else np.array([-1, 1.]); r = np.linspace(0, 1, rangs + 1)
        vers = uni(np.cross(droite, haut)); a, v = (q.ravel() for q in np.meshgrid(cols, r)); m = len(cols)
        S = o + np.outer(a * w / 2, droite) + np.outer(v * h, haut) + np.outer(-np.abs(a) * pli * w - bombe * v ** 2 * h, vers)
        k = np.arange(len(S)).reshape(rangs + 1, m)
        T = np.concatenate([np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:]], -1).reshape(-1, 3), np.stack([k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)])
        s.pose(S, vers if N is None else N, uv(nom, (a + 1) / 2, v), T, teinte, souple[0] + (souple[1] - souple[0]) * v)

    def tube(s, p, r, pans, v0, v1, nom='bois', teinte=.5, souple=0.):
        t = uni(np.gradient(p, axis=0)); u = np.cross(t[0], Z if abs(t[0][2]) < .9 else [1, 0, 0.]); S, N = [], []
        a = np.arange(pans + 1) / pans * 2 * np.pi
        for k in range(len(p)):
            u = uni(u - t[k] * (u @ t[k])); d = np.cos(a)[:, None] * u + np.sin(a)[:, None] * np.cross(t[k], u)
            S.append(p[k] + d * max(r[k], .0008)); N.append(d)
        k = np.arange(len(p) * (pans + 1)).reshape(len(p), -1)
        T = np.concatenate([np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:]], -1).reshape(-1, 3), np.stack([k[:-1, :-1], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 3)])
        uu, vv = np.meshgrid(np.arange(pans + 1) / pans, np.linspace(v0, v1, len(p)))
        s.pose(np.concatenate(S), np.concatenate(N), uv(nom, uu.ravel(), vv.ravel()), T, teinte, np.repeat(np.broadcast_to(souple, len(p)), pans + 1))

    def fini(s):
        b = np.cumsum([0] + [len(d['S']) for d in s.l])
        return {k: np.concatenate([d[k] + (b[i] if k == 'T' else 0) for i, d in enumerate(s.l)]) for k in 'S N UV C A T'.split()}


pieces = {}
for i, l in enumerate(MOUSSES):
    g, P = gr(f'jeu{i}'), Piece(); b = infos[f'mousse{i}']; gra = 3 * i + 1
    e_ = lambda x, y: X.mousse(x, y, l, gra)
    haut = lambda x, y: (lambda e, p: e + .013 * fond(.05, .7, p) - .016 * (1 - fond(0, .5, p)))(*e_(x, y))
    c = (.036, .055, .070, .078, .100)[i]; n = [int(np.ceil(2 * q / c)) for q in b]
    x, y = (q.ravel() for q in np.meshgrid(np.linspace(-b[0], b[0], n[0] + 1), np.linspace(-b[1], b[1], n[1] + 1)))
    k = np.arange(len(x)).reshape(n[1] + 1, n[0] + 1); q = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
    q = q[e_(x, y)[1][q].max(1) > .02]; garde, inv = np.unique(q, return_inverse=True); q = inv.reshape(-1, 4); x, y = x[garde], y[garde]
    P.pose(np.stack([x, y, haut(x, y)], 1), X.normales(x, y, haut, .02), uv(f'mousse{i}', x / b[0] / 2 + .5, y / b[1] / 2 + .5), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]))
    pts = []  # brins en silhouette : surtout au bord, là où le coussin se découpe
    for _ in range(9000):
        p = np.array([g.uniform(-b[0], b[0]), g.uniform(-b[1], b[1])]); e, pr = (float(v) for v in e_(*p))
        if pr > .55 and e < .034 and all(np.hypot(*(p - r)) > (.035, .045, .055, .062, .075)[i] for r in pts):
            pts.append(p)
        if len(pts) >= (34, 60, 80, 110, 130)[i]:
            break
    for p in pts:
        N = X.normales(*p, haut, .02); a = g.uniform(0, 6.283); d = uni(np.cross(N, [np.cos(a), np.sin(a), 0]))
        d = uni(np.cross(Z, N)); d = d if np.linalg.norm(np.cross(Z, N)) > .05 else np.array([1, 0, 0.]); dehors = uni(np.cross(d, Z)); dehors = dehors * (1 if dehors @ N > 0 else -1)
        P.carte('frange', np.array([*p, float(haut(*p)) - .006]), d, uni(dehors * g.uniform(.6, 1.3) + Z + g.normal(0, .12, 3)), g.uniform(.050, .072), g.uniform(.014, .020), uni(N + [0, 0, .5]), .5 * g.uniform(.9, 1.1), (0, .12))
    pieces[f'mousse{i}'] = P.fini()

M = np.load(f'{src}/mailles.npz')
noms = sorted({k.split('|')[0] for k in M.files})
for nom in [f'racine{i}' for i in range(4)] + ['cepe', 'girolle', 'amanite']:
    P = Piece()
    for m in noms:
        if m == nom or m.startswith(nom + '_'):
            S, N, U, T = (M[f'{m}|{c}'] for c in 'SNUT')
            P.pose(S, N, uv(m.replace('_anneau', '_pied'), U[:, 0], U[:, 1]), T, (.95, .92, .84) if m.endswith('_anneau') else (.53, .47, .45) if m.startswith('racine') else .5)
    pieces[nom] = P.fini()

for i, (L, n, fanee) in enumerate(FOUGERES):
    g, P = gr(f'fougere{i}'), Piece()
    for k in range(n):
        az, jeune = 6.283 * k / n + g.normal(0, .16), k % 3 == 0; sec = fanee and k % 4
        l = L * g.uniform(.76, 1.06) * (.82 if jeune else 1); dr = g.uniform(72, 83) if jeune else g.uniform(58, 72); to = (g.uniform(58, 74) if jeune else g.uniform(74, 98)) + (35 if sec else 0)
        s = np.linspace(0, 1, 60); el = np.radians(dr - to * s ** 1.35); a = az + g.normal(0, .10) * s
        d = np.stack([np.cos(el) * np.cos(a), np.cos(el) * np.sin(a), np.sin(el)], 1); p = np.r_[np.zeros((1, 3)), np.cumsum(d, 0)[:-1]] * l / 59 + np.array([np.cos(az), np.sin(az), 0]) * .018
        nom = 'fronde2' if sec or k == 4 else f'fronde{g.integers(2)}'; j = np.linspace(0, 59, 9).round().astype(int); w = .21 / .8 * l * g.uniform(.92, 1.05); te = .5 * g.uniform(.88, 1.12)
        c = uni(np.cross(d[j], Z)); h = np.cross(c, d[j]); pl = g.uniform(.10, .26)
        S = np.stack([p[j] - c * w * np.cos(pl) - h * w * np.sin(pl), p[j], p[j] + c * w * np.cos(pl) - h * w * np.sin(pl)], 1).reshape(-1, 3)
        N = uni(np.stack([h - c * .5, h, h + c * .5], 1).reshape(-1, 3) + Z * .35); v = np.repeat((j / 59 * .8 + .01) / .84, 3)
        q = np.arange(27).reshape(9, 3); T = np.concatenate([np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 3)])
        P.pose(S, N, uv(nom, np.tile([0, .5, 1], 9), v), T, te * (.62 + .38 * fond(0, .35, np.repeat(j / 59, 3))), np.repeat((j / 59) ** 1.4, 3))
    if not fanee:
        x0, x1, h = infos['crosse']
        for a, e in ((.4, 1.), (2.6, .75), (4.4, .6)):
            for t in (0, 1.57):
                d = np.array([np.cos(a + t), np.sin(a + t), 0]); P.carte('crosse', d * (x0 + x1) / 2 * e * L / .8, d, Z, (x1 - x0) * e * L / .8, h * e * L / .8, uni(d * .3 + Z), .5, (0, .3))
    pieces[f'fougere{i}'] = P.fini()

for i, (H, n, large) in enumerate(MYRTILLES):
    g, P = gr(f'myrtille{i}'), Piece()
    for k in range(n):
        a = 6.283 * k / n + g.normal(0, .3); o = np.array([np.cos(a), np.sin(a), 0]) * large * g.uniform(.2, 1)
        p = np.stack([o - [0, 0, .01], o * 1.25 + [0, 0, H * .28], o * 1.7 + [0, 0, H * .6]]); P.tube(p, np.array([.0022, .0018, .0010]), 3, .1, .4, teinte=(.42, .50, .26), souple=np.array([0, .2, .5]))
    m = (20, 32, 46)[i]
    for k in range(m):
        t = (k + .5) / m; a = k * 2.39996 + g.normal(0, .3); ray = large * 1.55 * np.sqrt(t); z = H * .52 * (1 - t ** 1.6) * g.uniform(.55, 1.05)
        rad = np.array([np.cos(a), np.sin(a), 0]); f = g.integers(2); d = infos[f'rameau{f}'] * g.uniform(.85, 1.12) * (H / .40) ** .5
        haut = uni(rad * (.15 + .75 * t) + Z + g.normal(0, .12, 3)); dr = uni(np.cross(haut, rad + g.normal(0, .5, 3)))
        P.carte(f'rameau{f}', rad * ray + Z * z, dr, haut, 2 * d, 2 * d, uni(rad * (.3 + t) + Z * .8), .5 * (.74 + .32 * min(z / H + .45, 1)) * g.uniform(.93, 1.07), (.35 * z / H, .35 + .6 * z / H), 2, .10, .08)
    pieces[f'myrtille{i}'] = P.fini()

CARRE = dict(S=np.array([[-.00825, -.01125, 0], [.00825, -.01125, 0], [.00825, .01125, .0034], [-.00825, .01125, .0034]]), T=np.array([[0, 1, 2], [0, 2, 3]]), U=np.array([[0, 0], [1, 0], [1, 1], [0, 1.]]))
for nom, d in CONES.items():
    P = Piece(); d = dict(d, n=dict(ferme=130, ouvert=105, ronge=120)[nom]); c = X.cone(gr('cone_' + nom), gabarit=CARRE, **d)
    S = c['S'] + [0, 0, d['R'] * (.95 if nom != 'ronge' else .55)]; T = c['T']; n = uni(np.cross(S[T[:, 1]] - S[T[:, 0]], S[T[:, 2]] - S[T[:, 0]]))[::2].repeat(4, 0)
    ax = S * [0, 1, 1] - [0, 0, d['R'] * .95]; P.pose(S, uni(n * .7 + uni(ax) * .6), uv('ecaille', c['U'][:, 0], c['U'][:, 1]), T, np.array([.30, .30, .46, .46])[np.arange(len(S)) % 4][:, None] * [.80, .86, .98])
    x = np.linspace(-.5, .5, 7) * d['L'] * .96; r = d['R'] * np.sin(np.pi * np.clip(.08 + .86 * np.linspace(0, 1, 7), 0, 1)) ** .6 * (.62 if nom == 'ferme' else .42)
    P.tube(np.stack([x, 0 * x, .12 * x * x / d['L'] + d['R'] * (.95 if nom != 'ronge' else .55)], 1), r, 6, .1, .25, teinte=(.24, .17, .12))
    pieces['cone_' + nom] = P.fini()

for i, d in enumerate(BRANCHES):
    g = gr(f'branche{i}'); _, lignes, _a = X.branche(g, **d); P = Piece(); v = .02
    for p, r, rang in lignes:
        L = np.linalg.norm(np.diff(p, axis=0), axis=1).sum(); m = (9 if d['L'] > .5 else 6, 4, 3)[rang]; k = np.linspace(0, len(p) - 1, m).round().astype(int)
        dv = min(L / .95, .96); v0 = g.uniform(.01, max(.99 - dv, .011)); P.tube(p[k], r[k] * (1.06 if rang else 1), (6 if d['r'] > .009 else 5, 3, 3)[rang], v0, v0 + dv)
        if d.get('aiguilles') and rang == 1 and L > .08:
            x = uni(p[-1] - p[0]); y = uni(np.cross(Z, x))
            for t in (y, uni(y + Z)):
                P.carte('sec', p[0] - t * L * .16, x, t, L * 1.06, L * .32, uni(Z + t * .2), .5, (0, 0)); P.l[-1]['S'] += x * L * .5
    pieces[f'branche{i}'] = P.fini()

for n in ['fougere0', 'fougere1', 'fougere2', 'fougere3', 'myrtille0', 'myrtille1', 'myrtille2']:
    P = Piece(); w, h = infos['loin_' + n]
    for a in (.4, 1.97):
        d = np.array([np.cos(a), np.sin(a), 0]); P.carte('loin_' + n, np.zeros(3), d, Z, 2 * w, h, uni(Z + uni(np.cross(d, Z)) * .3), .5, (0, .8))
    pieces['loin_' + n] = P.fini()

# ---------------------------------------------------------------------------------------------------- glTF
VERS = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # Blender (Z haut) vers glTF (Y haut)
bloc, vues, acc, meshes, noeuds = bytearray(), [], [], [], []
TYPES = {np.dtype('f4'): 5126, np.dtype('u2'): 5123, np.dtype('u1'): 5121, np.dtype('i1'): 5120}


def verse(a, cible=None):
    a = a.tobytes() if hasattr(a, 'tobytes') else a
    bloc.extend(b'\0' * (-len(bloc) % 4)); vues.append({'buffer': 0, 'byteOffset': len(bloc), 'byteLength': len(a), **({'target': cible} if cible else {})}); bloc.extend(a)
    return len(vues) - 1


def accesseur(a, norme=False, bornes=False, cible=34962):
    a = np.ascontiguousarray(a)
    d = {'bufferView': verse(a, cible), 'componentType': TYPES[a.dtype], 'count': len(a), 'type': 'SCALAR' if a.ndim == 1 else f'VEC{a.shape[1]}', **({'normalized': True} if norme else {})}
    if bornes:
        d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    acc.append(d); return len(acc) - 1


tri = {}
for nom, d in pieces.items():
    n = np.column_stack([uni(d['N']) @ VERS.T * 127, np.zeros(len(d['N']))]).round().astype(np.int8)
    A = {'POSITION': accesseur((d['S'] @ VERS.T).astype(F), bornes=True), 'NORMAL': accesseur(n, True), 'TEXCOORD_0': accesseur((np.clip(d['UV'], 0, 1) * 65535).round().astype(np.uint16), True),
         'COLOR_0': accesseur((np.clip(np.column_stack([d['C'], d['A']]), 0, 1) * 255).round().astype(np.uint8), True)}
    meshes.append({'name': nom, 'primitives': [{'attributes': A, 'material': 0, 'indices': accesseur(d['T'].ravel().astype(np.uint16), cible=34963)}]}); noeuds.append({'name': nom, 'mesh': len(meshes) - 1}); tri[nom] = len(d['T'])
tex = lambda i: {'index': i}
j = {'asset': {'version': '2.0', 'generator': 'scripts/modeles/sousbois/blender/jeu_glb.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(noeuds)))}], 'nodes': noeuds, 'meshes': meshes,
     'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
     'materials': [{'name': 'sousbois', 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicFactor': 0}, 'normalTexture': tex(1), 'alphaMode': 'MASK', 'doubleSided': True}],
     'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(2)],
     'images': [{'mimeType': 'image/webp', 'bufferView': verse(x)} for x in images], 'accessors': acc, 'bufferViews': vues}
bloc.extend(b'\0' * (-len(bloc) % 4)); j['buffers'] = [{'byteLength': len(bloc)}]
t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
sortie = f'{public}/modeles/sousbois.glb'
with open(sortie, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bloc)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bloc), 0x004E4942) + bloc)
print('GLB', round(os.path.getsize(sortie) / 1e6, 2), 'Mo ; images (Ko)', [len(x) // 1000 for x in images], '; triangles', tri)
