"""Grand sapin, version jeu (2/2) : écrit public/modeles/sapin.glb (Python du système : numpy et PIL).

Usage : python3 jeu_glb.py <dossier de jeu.py> <sortie.glb>
Objets : sapin_tronc et sapin_loin (écorce cuite), sapin_bois (branches, tubes), sapin_rameaux (un POINT par rameau, comme les feuilles du
chêne), sapin_palmes (une bande pliée par branche), sapin_horizon (trois photos croisées de l'arbre), sapin_ombre (bandes fines : la passe
d'ombre ignore la découpe). Teintes : 0,5 laisse la couleur de la photo telle quelle.
"""
import io, json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import ramure as R
import cartes as K

src, sortie = sys.argv[1:3]
F = np.float32
VERS = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # Blender (Z haut) vers glTF (Y haut)
TAILLE_MAX = 1.3
fond, uni = R.fond, R.uni
g = np.random.default_rng(23)


# ---------------------------------------------------------------------------------------------------- textures
def reduit(im, w, h):
    """Réduction à couleurs prémultipliées, puis le vide est rempli de proche en proche : ni liseré ni bord sombre."""
    a = np.asarray(im.convert('RGBA'), float) / 255
    a[..., :3] *= a[..., 3:]
    a = np.stack([np.asarray(Image.fromarray(a[..., k].astype(F)).resize((w, h), Image.BOX)) for k in range(4)], -1)
    c, p = a[..., :3], a[..., 3:]
    pyr = [(c, p)]
    while min(pyr[-1][0].shape[:2]) > 2:
        c, p = pyr[-1]; n, m = c.shape[0] // 2, c.shape[1] // 2
        pyr.append(tuple(x[:n * 2, :m * 2].reshape(n, 2, m, 2, -1).sum((1, 3)) for x in (c, p)))
    b = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, p in pyr[-2::-1]:
        iy = np.minimum(np.arange(c.shape[0]) // 2, b.shape[0] - 1); ix = np.minimum(np.arange(c.shape[1]) // 2, b.shape[1] - 1)
        b = np.where(p > .02, c / np.maximum(p, 1e-6), b[iy][:, ix])
    return np.concatenate([b, a[..., 3:]], -1)


LB = json.load(open(f'{src}/branches.json'))
atlas = np.zeros((K.ATLAS[1], K.ATLAS[0], 4))
for nom, (x, y, w, h) in K.CASES.items():
    im = Image.open(f'{src}/photo_{nom}.png')
    if nom.startswith('branche'):  # cadre resserré sur la branche
        L, demi = LB[int(nom[-1])]; k = K.demi_largeur(L) / demi; W = im.size[0]
        im = im.crop((round(W * (1 - k) / 2), 0, round(W * (1 + k) / 2), im.size[1]))
    atlas[y:y + h, x:x + w] = reduit(im, w, h)


def webp(a, **o):
    b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).save(b, 'WEBP', method=6, **o); return b.getvalue()


eco = {q: np.load(f'{src}/ecorce_{q}.npy') / 255 for q in ('couleur', 'creux', 'relief')}
rel = eco['relief'].copy(); rel[..., 1] = 1 - rel[..., 1]
mas = np.zeros_like(rel); mas[..., 2] = .42 + .58 * fond(.05, .6, eco['creux'][..., 0])
images = [webp(eco['couleur'], quality=84), webp(rel, quality=86), webp(mas, quality=78), webp(atlas, quality=92, exact=True, alpha_quality=100)]
Image.fromarray((atlas * 255).astype(np.uint8)).save(f'{src}/atlas.png')

# ---------------------------------------------------------------------------------------------------- glTF
bloc, vues, acc, meshes, noeuds = bytearray(), [], [], [], []
TYPES = {np.dtype('f4'): 5126, np.dtype('u4'): 5125, np.dtype('u2'): 5123, np.dtype('u1'): 5121, np.dtype('i1'): 5120, np.dtype('i2'): 5122}


def verse(a, cible=None):
    a = a.tobytes() if hasattr(a, 'tobytes') else a
    bloc.extend(b'\0' * (-len(bloc) % 4))
    vues.append({'buffer': 0, 'byteOffset': len(bloc), 'byteLength': len(a), **({'target': cible} if cible else {})})
    bloc.extend(a)
    return len(vues) - 1


def accesseur(a, norme=False, bornes=False, cible=34962):
    a = np.ascontiguousarray(a)
    d = {'bufferView': verse(a, cible), 'componentType': TYPES[a.dtype], 'count': len(a), 'type': 'SCALAR' if a.ndim == 1 else f'VEC{a.shape[1]}'}
    if norme:
        d['normalized'] = True
    if bornes:
        d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    acc.append(d)
    return len(acc) - 1


pt = lambda v: (np.asarray(v, float) @ VERS.T).astype(F)
i8 = lambda v, w=0.: np.column_stack([np.asarray(v, float) @ VERS.T * 127, np.full(len(v), 127.) * w]).round().astype(np.int8)
u8 = lambda c: np.column_stack([np.clip(c, 0, 1) * 255, np.full(len(c), 255)]).round().astype(np.uint8)


def objet(nom, S, I, mat, **at):
    A = {'POSITION': accesseur(pt(S), bornes=True), **at}
    p = {'attributes': A, 'material': mat, **({'mode': 0} if I is None else {'indices': accesseur(np.asarray(I).ravel().astype(np.uint16 if len(S) < 65536 else np.uint32), cible=34963)})}
    meshes.append({'name': nom, 'primitives': [p]}); noeuds.append({'name': nom, 'mesh': len(meshes) - 1})
    tri[nom] = 0 if I is None else len(I)


tri = {}
for nom, t in (('sapin_tronc', K.TRONC), ('sapin_loin', K.TRONC_LOIN)):
    S, N, UV, I = K.tronc_jeu(*t)
    objet(nom, S, I, 0, NORMAL=accesseur(pt(N)), TEXCOORD_0=accesseur(np.column_stack([UV[:, 0], 1 - UV[:, 1]]).astype(F)))

liens = []
branches, poses, _ = R.charpente(liens=liens)
S, N, I, n = [], [], [], 0
for p, r, _m in branches:
    k = np.unique(np.linspace(0, len(p) - 1, 5 if len(p) > 8 else 3).round().astype(int))
    s, q = R.tube(p[k], np.maximum(r[k], .004), 3)
    S.append(s); N.append(uni(s - np.repeat(p[k], 3, 0))); I += [t for a, b, c, d in q + n for t in ((a, b, c), (a, c, d))]; n += len(s)
objet('sapin_bois', np.concatenate(S), np.array(I), 1, NORMAL=accesseur(pt(np.concatenate(N))))


def quaternion(B):
    """Quaternions (x, y, z, w) d'une pile de rotations, par la plus grande composante."""
    m = lambda i, j: B[:, i, j]
    q2 = np.stack([1 + m(0, 0) - m(1, 1) - m(2, 2), 1 - m(0, 0) + m(1, 1) - m(2, 2), 1 - m(0, 0) - m(1, 1) + m(2, 2), 1 + m(0, 0) + m(1, 1) + m(2, 2)], 1)
    a, b, c, d, e, f = m(0, 1) + m(1, 0), m(0, 2) + m(2, 0), m(1, 2) + m(2, 1), m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1)
    x = np.stack([np.stack(l, 1) for l in ((q2[:, 0], a, b, d), (a, q2[:, 1], c, e), (b, c, q2[:, 2], f), (d, e, f, q2[:, 3]))], 1)
    return uni(x[np.arange(len(B)), q2.argmax(1)])


def houppe(p):
    """Au point p : normale du houppier, et enfoncement (0 contre le tronc, 1 au bord)."""
    h = np.clip((p[:, 2] - R.BAS) / (R.H - R.BAS), 0, 1)
    d = p[:, :2] - R.axe(p[:, 2])[:, :2]
    rho = np.linalg.norm(d, axis=1) / (R.LMAX * (1 - h) ** .86 * .85 + .2)
    return uni(np.column_stack([uni(d) * np.clip(rho * 2, 0, 1)[:, None], np.full(len(p), .42)])), np.clip(rho, 0, 1)


# ---- rameaux : un point chacun ; les plus grands en double, tournés sur leur axe : vus par la tranche, ils gardent du corps
Po, Bo, Lo, Te, Fo = [], [], [], [], []
for c, o, B, e, te in poses:
    f = g.integers(2) if c == 0 else c + 1
    L = e * R.TAILLES[c][0]
    Po.append(o); Bo.append(B); Lo.append(L); Te.append(te); Fo.append(f)
    if c < 2 and g.random() < .55:
        a = np.radians(g.uniform(55, 100)) * g.choice([-1, 1]); ca, sa = np.cos(a), np.sin(a)
        Po.append(o); Bo.append(B @ np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])); Lo.append(L * .72); Te.append(te - .3); Fo.append(f)
Po, Bo, Lo, Te, Fo = map(np.array, (Po, Bo, Lo, Te, Fo))
m = g.permutation(len(Po)); Po, Bo, Lo, Te, Fo = Po[m], Bo[m], Lo[m], Te[m], Fo[m]
nc, creux = houppe(Po + Bo[:, :, 1] * Lo[:, None] * .5)
nuance = lambda te, om: .5 * om[:, None] * (1 + .15 * te[:, None]) * (1 + te[:, None] * np.array([.07, .03, -.05]))
C = u8(nuance(Te, .46 + .54 * fond(.15, .95, creux))); C[:, 3] = Fo
objet('sapin_rameaux', Po, None, 2, _ORIENT=accesseur((quaternion(VERS @ Bo) * 32767).round().astype(np.int16), norme=True), _TEINTE=accesseur(C),
      _COURONNE=accesseur(np.column_stack([nc @ VERS.T * 127, Lo / TAILLE_MAX * 127]).round().astype(np.int8), norme=True))


# ---- bandes : une par branche vivante, le long de sa courbe, ses côtés tombants
def case(nom, u, v):
    x, y, w, h = K.CASES[nom]
    return (x + 1 + u * (w - 2)) / K.ATLAS[0], (y + 1 + (1 - v) * (h - 2)) / K.ATLAS[1]


bande = {k: [] for k in ('S', 'N', 'UV', 'C', 'A', 'NC', 'I')}
ombre = {k: [] for k in ('S', 'N', 'I')}
Z = np.array([0, 0, 1.])


def tisse(sac, lignes):
    """Grille lignes × 3 colonnes ajoutée aux triangles du sac."""
    b = sum(map(len, sac['S']))
    for i in range(lignes - 1):
        for c in range(2):
            a = b + i * 3 + c
            sac['I'] += [(a, a + 1, a + 4), (a, a + 4, a + 3)]


for rang, _a, _z, t in liens:
    p, r, _m = branches[rang]
    x = np.linspace(0, 1, len(p))
    L = float(np.linalg.norm((p[-1] - p[0])[:2])); Lr = float(np.linalg.norm(p[-1] - p[0]))
    s = np.array([0, .28, .52, .76, 1.])
    q = np.stack([np.interp(s, x, p[:, k]) for k in range(3)], 1)
    q = np.concatenate([q, q[-1:] + uni(q[-1] - q[-2]) * Lr * (K.BRANCHE - 1.02)]); s = np.r_[s, K.BRANCHE - .02]
    cote = uni(np.cross(uni((p[-1] - p[0]) * [1, 1, 0]), Z))
    chute = np.radians((14 + 30 * (1 - t)) * .85)
    W = K.demi_largeur(Lr) * g.uniform(.95, 1.12)
    nom, miroir = 'branche0' if t < .32 else 'branche1', g.choice([-1, 1])
    te = np.full(18, g.normal(0, .6))
    bas = np.repeat(s, 3)
    tisse(bande, 6)
    P = np.stack([q + e * cote * W * np.cos(chute) - Z * abs(e) * W * np.sin(chute) for e in (-1, 0, 1)], 1).reshape(-1, 3)
    haut = uni(np.cross(cote, uni(np.gradient(q, axis=0))))
    bande['N'].append(np.stack([uni(haut + e * cote * np.sin(chute) * 1.2) for e in (-1, 0, 1)], 1).reshape(-1, 3))
    u, v = np.tile([(1 - miroir) / 2, .5, (1 + miroir) / 2], 6), np.clip((bas + .02) / K.BRANCHE, 0, 1)
    c, d = houppe(P)
    bande['S'].append(P); bande['UV'].append(np.stack(case(nom, u, v), 1)); bande['C'].append(nuance(te, .52 + .48 * fond(.1, .9, bas)))
    bande['A'].append(np.repeat(p[:1], 18, 0)); bande['NC'].append(c)
    k = [0, 2, 3, 4]; W2 = W * np.array([.10, .38, .34, .03])
    tisse(ombre, 4)
    # sous la branche : dans son plan, l'ombre la noircirait elle-même
    ombre['S'].append(np.stack([q[k] - Z * .38 + e * cote * W2[:, None] * np.cos(chute) - Z * abs(e) * W2[:, None] * np.sin(chute) for e in (-1, 0, 1)], 1).reshape(-1, 3))
    ombre['N'].append(np.repeat(haut[k], 3, 0))
for c, o, B, e, te in poses[liens[-1][2]:]:  # flèche et verticilles du sommet
    L = e * R.TAILLES[c][0]; b = sum(map(len, bande['S']))
    e3 = np.repeat([-1, 0, 1], 2); v = np.tile([0, 1.], 3)
    P = o + B[:, 0] * (e3 * L * K.CARTE[0] / 2)[:, None] + B[:, 1] * ((v * K.CARTE[1] - K.TALON) * L)[:, None] - B[:, 2] * (abs(e3) * .10 * L)[:, None]
    bande['I'] += [(b, b + 2, b + 3), (b, b + 3, b + 1), (b + 2, b + 4, b + 5), (b + 2, b + 5, b + 3)]
    bande['S'].append(P); bande['N'].append(np.repeat(B[:, 2][None], 6, 0)); bande['UV'].append(np.stack(case(f'rameau{min(c + 1, 3)}', (e3 + 1) / 2, v), 1))
    bande['C'].append(nuance(np.full(6, te), np.full(6, .9))); bande['A'].append(np.repeat(o[None], 6, 0)); bande['NC'].append(houppe(P)[0])

# ---- horizon : trois photos croisées de l'arbre entier ; normales d'un demi-cylindre, retournées au dos par le shader
loin = {k: [] for k in bande}
for i, az in enumerate(K.VUES_ARBRE):
    d = np.array([np.cos(az), np.sin(az), 0])
    tisse(loin, 3)
    e, v = np.tile([-1, 0, 1], 3), np.repeat([0, .5, 1], 3)
    P = d * (e * K.ARBRE[0] / 2)[:, None] + Z * (K.ARBRE[2] + v * K.ARBRE[1])[:, None]
    loin['S'].append(P); loin['N'].append(np.repeat(np.cross(d, Z)[None], 9, 0)); loin['UV'].append(np.stack(case(f'arbre{i}', (e + 1) / 2, v), 1))
    loin['C'].append(np.tile([.66, .67, .60], (9, 1))); loin['A'].append(P); loin['NC'].append(uni(d * e[:, None] + np.cross(d, Z) * (.35 + .65 * (e == 0))[:, None] + Z * .3))
for nom, s in (('sapin_palmes', bande), ('sapin_horizon', loin)):
    a = {k: np.concatenate(v) for k, v in s.items() if k != 'I'}
    objet(nom, a['S'], np.array(s['I']), 2, NORMAL=accesseur(pt(a['N'])), TEXCOORD_0=accesseur(a['UV'].astype(F)), COLOR_0=accesseur(u8(a['C']), norme=True),
          _ANCRE=accesseur(pt(a['A'])), _COURONNE=accesseur(i8(a['NC']), norme=True))
S = np.concatenate(ombre['S'])
objet('sapin_ombre', S, np.array(ombre['I']), 0, NORMAL=accesseur(pt(np.concatenate(ombre['N']))), TEXCOORD_0=accesseur(np.zeros((len(S), 2), F)))

tex = lambda i: {'index': i}
j = {'asset': {'version': '2.0', 'generator': 'scripts/modeles/sapin/blender/jeu_glb.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(noeuds)))}], 'nodes': noeuds, 'meshes': meshes,
     'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
     'materials': [{'name': 'sapin_ecorce', 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicFactor': 0}, 'normalTexture': tex(1), 'emissiveTexture': tex(2)},
                   {'name': 'sapin_bois', 'pbrMetallicRoughness': {'baseColorFactor': [.1, .07, .05, 1], 'metallicFactor': 0}},
                   {'name': 'sapin_aiguilles', 'pbrMetallicRoughness': {'baseColorTexture': tex(3), 'metallicFactor': 0}, 'alphaMode': 'MASK', 'doubleSided': True}],
     'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 33071}, {'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
     'textures': [{'sampler': int(i == 3), 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(4)],
     'images': [{'mimeType': 'image/webp', 'bufferView': verse(x)} for x in images], 'accessors': acc, 'bufferViews': vues}
bloc.extend(b'\0' * (-len(bloc) % 4))
j['buffers'] = [{'byteLength': len(bloc)}]
t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
with open(sortie, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bloc)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bloc), 0x004E4942) + bloc)
print('GLB', round(os.path.getsize(sortie) / 1e6, 2), 'Mo ; textures (Ko)', [len(x) // 1000 for x in images], '; triangles', tri, 'rameaux', len(Po))
