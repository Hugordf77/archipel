"""Chêne, version jeu (2/2) : écrit public/modeles/chene.glb (Python du système : numpy et PIL).

Usage : python3 jeu_glb.py <dossier de jeu.py> <rameaux.npz> <lobes.json> <squelette.json> <sortie.glb>
Quatre objets : chene_tronc et chene_loin (bois, textures cuites), chene_rameaux (tubes), chene_feuilles (un POINT par feuille :
_ORIENT quaternion, _TEINTE couleur sRVB + variante, _COURONNE normale du houppier + taille ; Chenes.js en fait des cartes pliées).
Les feuilles sont mélangées : les n premières forment un houppier allégé. Face à +Z, pied à y = 0.
"""
import io, json, os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from feuille import feuille, VARIANTES, RANGS, DEMI
from cotes import GRAINE
from etoffe import Etoffe

src, npz, lobes, squelette, sortie = sys.argv[1:6]
F = np.float32
VERS = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # Blender (Z haut, face -Y) vers glTF (Y haut, face +Z)
TAILLE_MAX = .32


# ---- textures
def webp(a, q):
    b = io.BytesIO(); Image.fromarray(a).save(b, 'WEBP', quality=q, method=6); return b.getvalue()


def combles(a):
    """Remplit le vide entre les îlots de proche en proche : mip-maps sans liseré."""
    c, w = a[..., :3].astype(float) * (a[..., 3:] > 127), (a[..., 3:] > 127).astype(float)
    pyr = [(c, w)]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]; n = c.shape[0] // 2
        pyr.append((c.reshape(n, 2, n, 2, 3).sum((1, 3)), w.reshape(n, 2, n, 2, 1).sum((1, 3))))
    b = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        b = np.where(w > 0, c / np.maximum(w, 1e-6), b.repeat(2, 0).repeat(2, 1))
    return b.clip(0, 255).round().astype(np.uint8)


coul, rel, occ = (np.load(f'{src}/{n}.npy') for n in ('couleur', 'relief', 'occlusion'))
print('vide de cuisson sur les îlots', round(float(((occ[..., 3] > 127) & (coul[..., 3] < 128)).sum() / (occ[..., 3] > 127).sum()), 4))
rel = combles(rel); rel[..., 1] = 255 - rel[..., 1]  # le shader CARTES lit le vert dans le sens de v, qui descend en glTF
mas = np.zeros_like(rel); mas[..., 2] = combles(occ)[..., 0]

# atlas des feuilles, 3 × 2 cases : rouge = valeur (nervures claires, creux sombres), alpha = découpe
CW, CH, SUR = 340, 512, 3
atlas = Image.new('RGBA', (1024, 1024), (128, 128, 128, 0))
LARG, HAUT = .80, 1.14  # étendue d'une case, en longueurs de feuille
for i in range(6):
    P, Fa, UV, NER = feuille(i)
    t = np.linspace(0, 1, RANGS)
    x = (UV[:, 0] - .5) * VARIANTES[i][1]
    y = UV[:, 1] + .20 * abs(x) * np.clip((UV[:, 1] - .07) / .12, 0, 1)
    px = np.column_stack([(x / LARG + .5) * CW * SUR, (1 - y / HAUT) * CH * SUR])
    val, alp = Image.new('L', (CW * SUR, CH * SUR), 128), Image.new('L', (CW * SUR, CH * SUR), 0)
    dv, da = ImageDraw.Draw(val), ImageDraw.Draw(alp)
    n = 2 * DEMI + 1
    G = px.reshape(RANGS, n, 2); NR = NER.reshape(RANGS, n)
    for r in range(RANGS - 1):
        for c in range(n - 1):
            q = [tuple(G[r, c]), tuple(G[r, c + 1]), tuple(G[r + 1, c + 1]), tuple(G[r + 1, c])]
            da.polygon(q, fill=255)
            # creux entre deux nervures un peu plus sombre, bord un peu plus clair
            f = abs(((NR[r, c] + NR[r + 1, c + 1]) / 2) % 1 - .5) * 2
            dv.polygon(q, fill=int(134 - 26 * f ** 2 + 10 * abs((c + .5) / DEMI - 1)))
    # nervures : lignes de phase demi-entière, interpolées sur chaque demi-limbe
    for cote in (-1, 1):
        for k in np.arange(.5, NR.max(), 1.):
            L = []
            for c in range(DEMI + 1):
                col = DEMI + cote * c
                v = NR[:, col]
                j = np.flatnonzero((v[:-1] < k) & (v[1:] >= k))
                if len(j):
                    j = j[0]; a = (k - v[j]) / (v[j + 1] - v[j] + 1e-9)
                    L.append(tuple(G[j, col] * (1 - a) + G[j + 1, col] * a))
            if len(L) > 1:
                dv.line(L, fill=178, width=5)
    dv.line([tuple(p) for p in G[:, DEMI]], fill=196, width=9)
    e = G[-3, -1, 0] - G[-3, 0, 0]; cx, cy = G[-1, DEMI]  # bout arrondi
    da.ellipse([cx - .42 * e, cy - .045 * CH * SUR, cx + .42 * e, cy + .06 * CH * SUR], fill=255)
    val = val.filter(ImageFilter.GaussianBlur(1.6)).resize((CW, CH), Image.LANCZOS)
    alp = alp.resize((CW, CH), Image.LANCZOS)
    atlas.paste(Image.merge('RGBA', (val, val, val, alp)), ((i % 3) * 341, (i // 3) * 512))
b = io.BytesIO(); atlas.save(b, 'WEBP', lossless=True, exact=True, method=6)
images = [webp(combles(coul), 84), webp(rel, 86), webp(mas, 80), b.getvalue()]
atlas.save(f'{src}/atlas_feuilles.png')

# ---- écriture du glTF
bloc, vues, acc = bytearray(), [], []


def verse(a, cible=None):
    a = a.tobytes() if hasattr(a, 'tobytes') else a
    while len(bloc) % 4:
        bloc.append(0)
    vues.append({'buffer': 0, 'byteOffset': len(bloc), 'byteLength': len(a), **({'target': cible} if cible else {})})
    bloc.extend(a)
    return len(vues) - 1


def accesseur(a, genre, norme=False, bornes=False, cible=34962):
    types = {np.dtype('f4'): 5126, np.dtype('u4'): 5125, np.dtype('u2'): 5123, np.dtype('u1'): 5121, np.dtype('i1'): 5120, np.dtype('i2'): 5122}
    d = {'bufferView': verse(a, cible), 'componentType': types[a.dtype], 'count': len(a), 'type': genre}
    if norme:
        d['normalized'] = True
    if bornes:
        d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    acc.append(d)
    return len(acc) - 1


def indices(i, n):
    return accesseur(i.astype(np.uint16 if n < 65536 else np.uint32), 'SCALAR', cible=34963)


meshes, noeuds = [], []


def objet(nom, prim):
    meshes.append({'name': nom, 'primitives': [prim]}); noeuds.append({'name': nom, 'mesh': len(meshes) - 1})


ET = Etoffe(json.load(open(squelette)))
B = dict(np.load(f'{src}/bois.npz'))
for n in ('pres', 'loin'):
    B[n], B[n + '_i'] = ET.bois(B[n], B[n + '_i'])
for nom, v, i in (('chene_tronc', B['pres'], B['pres_i']), ('chene_loin', B['loin'], B['loin_i'])):
    uv = v[:, 6:8].copy(); uv[:, 1] = 1 - uv[:, 1]
    objet(nom, {'attributes': {'POSITION': accesseur((v[:, :3] @ VERS.T).astype(F), 'VEC3', bornes=True), 'NORMAL': accesseur((v[:, 3:6] @ VERS.T).astype(F), 'VEC3'),
                               'TEXCOORD_0': accesseur(uv.astype(F), 'VEC2')}, 'indices': indices(i, len(v)), 'material': 0})

# rameaux : tubes à trois pans, trois anneaux
D = np.load(npz)
PR, NO, IX = [], [], []
tubes = [(D['pts'][a:b].astype(float), D['ray'][a:b], 3) for a, b in zip(D['debut'], D['debut'][1:])]
for t in json.load(open(squelette)):  # bouts fins des branches, retirés du maillage par jeu.py
    p, r = np.array(t['p'], float), np.array(t['r'], float)
    f = np.flatnonzero(r < .052)
    if len(f) and t['famille'] != 'racine':
        a = max(f[0] - 1, 0)
        if len(p) - a > 1:
            tubes.append((p[a:], np.minimum(r[a:], .055), 6))
for p, r, pas in ET.tubes(tubes):
    g = np.unique(np.linspace(0, len(p) - 1, pas).round().astype(int)); p, r = p[g], np.maximum(r[g], .004)
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    u = np.cross(t[0], (0, 0, 1) if abs(t[0][2]) < .9 else (1, 0, 0))
    base = sum(map(len, PR))
    for k in range(len(p)):
        u = u - t[k] * (u @ t[k]); u /= np.linalg.norm(u); w = np.cross(t[k], u)
        d = np.array([np.cos(x) * u + np.sin(x) * w for x in (0, 2.0944, 4.18879)])
        PR.append(p[k] + d * r[k]); NO.append(d)
    for k in range(len(p) - 1):
        for c in range(3):
            q = [base + k * 3 + c, base + k * 3 + (c + 1) % 3, base + k * 3 + 3 + (c + 1) % 3, base + k * 3 + 3 + c]
            IX += [q[0], q[1], q[2], q[0], q[2], q[3]]
PR, NO = np.concatenate(PR) @ VERS.T, np.concatenate(NO) @ VERS.T
objet('chene_rameaux', {'attributes': {'POSITION': accesseur(PR.astype(F), 'VEC3', bornes=True), 'NORMAL': accesseur(NO.astype(F), 'VEC3')}, 'indices': indices(np.array(IX), len(PR)), 'material': 1})

# feuilles
E = np.load(f'{src}/feuilles.npz')
M, te, va = E['M'].astype(float), E['teinte'], E['var']
M, orig, rot = ET.feuilles(M); te, va = te[orig], va[orig]
g = np.random.default_rng(GRAINE); o = g.permutation(len(M)); M, te, va, orig, rot = M[o], te[o], va[o], orig[o], rot[o]
pos = M[:, :3, 3]; ech = np.linalg.norm(M[:, :3, 0], axis=1); R = VERS @ (M[:, :3, :3] / ech[:, None, None])
assert np.allclose(np.linalg.det(R), 1, atol=1e-3)


def quaternion(R):
    """Quaternions (x, y, z, w) d'une pile de rotations, par la plus grande composante."""
    m = lambda i, j: R[:, i, j]
    q2 = np.stack([1 + m(0, 0) - m(1, 1) - m(2, 2), 1 - m(0, 0) + m(1, 1) - m(2, 2), 1 - m(0, 0) - m(1, 1) + m(2, 2), 1 + m(0, 0) + m(1, 1) + m(2, 2)], 1)
    x = np.stack([np.stack([q2[:, 0], m(0, 1) + m(1, 0), m(0, 2) + m(2, 0), m(2, 1) - m(1, 2)], 1), np.stack([m(0, 1) + m(1, 0), q2[:, 1], m(1, 2) + m(2, 1), m(0, 2) - m(2, 0)], 1),
                  np.stack([m(0, 2) + m(2, 0), m(1, 2) + m(2, 1), q2[:, 2], m(1, 0) - m(0, 1)], 1), np.stack([m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1), q2[:, 3]], 1)], 1)
    q = x[np.arange(len(R)), q2.argmax(1)]
    return q / np.linalg.norm(q, axis=1, keepdims=True)


rvb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
rampe = np.array([rvb(h) for h in ('#2F4420', '#4E6B2F', '#7E9A52', '#AEB46C')])
c = np.stack([np.interp(te, (0, .26, .66, 1), rampe[:, k]) for k in range(3)], 1) * g.uniform(.94, 1.08, (len(te), 1)) * (1 + g.uniform(-.05, .05, (len(te), 1)) * np.array([1, 0, -1]))
# normale du houppier : sortie du lobe le plus proche, mêlée à celle de l'arbre entier
L = json.load(open(lobes))
CE = np.array([l[1:4] for l in L], float)
p0 = E['M'][orig, :3, 3].astype(float)  # place d'origine : les feuilles reprises gardent leur lobe, tourné avec elles
d = p0[:, None] - CE[None]; k = np.linalg.norm(d, axis=2).argmin(1); d = np.einsum('nij,nj->ni', rot, d[np.arange(len(pos)), k])
uni = lambda v: v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-6)
nc = uni(uni(d) + .8 * uni((pos - [0, 0, 7.2]) / [4.9, 4.6, 4.6]) + [0, 0, .25]) @ VERS.T
u8 = lambda a: (np.clip(a, 0, 1) * 255).round().astype(np.uint8)
objet('chene_feuilles', {'mode': 0, 'attributes': {
    'POSITION': accesseur((pos @ VERS.T).astype(F), 'VEC3', bornes=True),
    '_ORIENT': accesseur((quaternion(R) * 32767).round().astype(np.int16), 'VEC4', norme=True),
    '_TEINTE': accesseur(np.column_stack([u8(c), va.astype(np.uint8)]), 'VEC4'),
    '_COURONNE': accesseur(np.column_stack([nc * 127, ech / TAILLE_MAX * 127]).round().astype(np.int8), 'VEC4', norme=True)}, 'material': 2})
tex = lambda i: {'index': i}
j = {'asset': {'version': '2.0', 'generator': 'scripts/modeles/chene/blender/jeu_glb.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(noeuds)))}], 'nodes': noeuds, 'meshes': meshes,
     'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp'],
     'materials': [{'name': 'chene_ecorce', 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicFactor': 0}, 'normalTexture': tex(1), 'emissiveTexture': tex(2)},
                   {'name': 'chene_rameaux', 'pbrMetallicRoughness': {'baseColorFactor': [.1, .07, .045, 1], 'metallicFactor': 0}},
                   {'name': 'chene_feuille', 'pbrMetallicRoughness': {'baseColorTexture': tex(3), 'metallicFactor': 0}, 'alphaMode': 'MASK', 'doubleSided': True}],
     'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
     'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(4)],
     'images': [{'mimeType': 'image/webp', 'bufferView': verse(x)} for x in images], 'accessors': acc, 'bufferViews': vues}
while len(bloc) % 4:
    bloc.append(0)
j['buffers'] = [{'byteLength': len(bloc)}]
t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
with open(sortie, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bloc)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bloc), 0x004E4942) + bloc)
print('GLB', round(os.path.getsize(sortie) / 1e6, 2), 'Mo ; textures (Ko)', [len(x) // 1000 for x in images], '; triangles bois', len(B['pres_i']) // 3, 'loin', len(B['loin_i']) // 3, 'rameaux', len(IX) // 3, 'feuilles', len(M))
print('étendue du feuillage (largeur, profondeur, hauteur)', np.ptp(pos, axis=0).round(2), 'bas', pos[:, 2].min().round(2))
