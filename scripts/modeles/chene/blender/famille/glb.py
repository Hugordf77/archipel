"""Sculpture, étape 3/3 : écrit un .glb par arbre, au format du chêne du jeu (Chenes.js) : chene_tronc, chene_loin, chene_rameaux, chene_feuilles.

Usage : python3 glb.py <dossier> <dossier des .glb> <h…>. L'atlas des feuilles n'est pas recopié : c'est celui de public/modeles/chene.glb.
Coordonnées de l'écorce sur 16 bits et normales sur 8 bits (KHR_mesh_quantization, lu par three.js) : un arbre pèse environ 1 Mo.
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy.spatial.transform import Rotation

F = np.float32
VERS = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)  # Blender (Z haut, face -Y) vers glTF (Y haut, face +Z)
TAILLE_MAX = .32
GENRES = {np.dtype('f4'): 5126, np.dtype('u4'): 5125, np.dtype('u2'): 5123, np.dtype('u1'): 5121, np.dtype('i1'): 5120, np.dtype('i2'): 5122}


def webp(a, q):
    b = io.BytesIO(); Image.fromarray(a).save(b, 'WEBP', quality=q, method=6); return b.getvalue()


def combles(a):
    """Remplit le vide entre les îlots de proche en proche : pas de liseré quand la texture rapetisse."""
    n0 = a.shape[0]; n1 = 1 << (n0 - 1).bit_length()
    A = np.zeros((n1, n1, 4)); A[:n0, :n0] = a
    w = (A[..., 3:] > 127).astype(float); c = A[..., :3] * w
    pyr = [(c, w)]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]; n = c.shape[0] // 2
        pyr.append((c.reshape(n, 2, n, 2, 3).sum((1, 3)), w.reshape(n, 2, n, 2, 1).sum((1, 3))))
    b = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        b = np.where(w > 0, c / np.maximum(w, 1e-6), b.repeat(2, 0).repeat(2, 1))
    return b[:n0, :n0].clip(0, 255).round().astype(np.uint8)


def ecrit(src, nom, sortie):
    B, H = np.load(f'{src}/{nom}_bois.npz'), np.load(f'{src}/{nom}_habit.npz')
    coul, rel, occ = (np.load(f'{src}/{nom}_{n}.npy') for n in ('couleur', 'relief', 'occlusion'))
    ilots = np.asarray(Image.fromarray(occ[..., 3]).resize(coul.shape[1::-1], Image.NEAREST)) > 127
    vide = float((ilots & (coul[..., 3] < 128)).sum() / ilots.sum())
    rel = combles(rel); rel[..., 1] = 255 - rel[..., 1]  # vert dans le sens de v, qui descend en glTF
    mas = np.zeros((*occ.shape[:2], 3), np.uint8); mas[..., 2] = combles(occ)[..., 0]
    images = [webp(combles(coul), 82), webp(rel, 80), webp(mas, 78)]
    bloc, vues, acc, meshes = bytearray(), [], [], []

    def verse(a, cible=None, pas=None):
        a = a.tobytes() if hasattr(a, 'tobytes') else a
        bloc.extend(b'\0' * (-len(bloc) % 4))
        vues.append({'buffer': 0, 'byteOffset': len(bloc), 'byteLength': len(a), **({'target': cible} if cible else {}), **({'byteStride': pas} if pas else {})})
        bloc.extend(a)
        return len(vues) - 1

    def acces(a, genre, norme=False, bornes=False):
        a = np.ascontiguousarray(a); large = a.shape[1] * a.itemsize
        k = a.shape[1]
        if large % 4:  # chaque sommet commence sur un multiple de quatre octets
            a = np.column_stack([a, np.zeros((len(a), (4 - large % 4) // a.itemsize), a.dtype)])
        d = {'bufferView': verse(a, 34962, a.shape[1] * a.itemsize), 'componentType': GENRES[a.dtype], 'count': len(a), 'type': genre, **({'normalized': True} if norme else {})}
        if bornes:
            d['min'], d['max'] = a[:, :k].min(0).tolist(), a[:, :k].max(0).tolist()
        acc.append(d)
        return len(acc) - 1

    def indices(i, n):
        i = i.astype(np.uint16 if n < 65536 else np.uint32)
        acc.append({'bufferView': verse(i, 34963), 'componentType': GENRES[i.dtype], 'count': len(i), 'type': 'SCALAR'})
        return len(acc) - 1
    n8 = lambda v: (v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-9) * 127).round().astype(np.int8)
    for n, k in (('chene_tronc', 'pres'), ('chene_loin', 'loin')):
        v, i = B[k], B[k + '_i']
        uv = np.column_stack([v[:, 6], 1 - v[:, 7]]).clip(0, 1)
        meshes.append({'name': n, 'primitives': [{'attributes': {'POSITION': acces((v[:, :3] @ VERS.T).astype(F), 'VEC3', bornes=True), 'NORMAL': acces(n8(v[:, 3:6] @ VERS.T), 'VEC3', True),
                                                                 'TEXCOORD_0': acces((uv * 65535).round().astype(np.uint16), 'VEC2', True)}, 'indices': indices(i, len(v)), 'material': 0}]})
    # rameaux : tubes à trois pans, deux anneaux (cinq pour les bouts de branche)
    PR, NO, IX, base = [], [], [], 0
    for t, (a, b) in enumerate(zip(H['debut'], H['debut'][1:])):
        p, r = H['pts'][a:b].astype(float), H['ray'][a:b]
        g = np.unique(np.linspace(0, len(p) - 1, 2 if t < H['rameaux'] else 5).round().astype(int)); p, r = p[g], np.maximum(r[g], .004)
        T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        u = np.cross(T[0], (0, 0, 1) if abs(T[0][2]) < .9 else (1, 0, 0))
        for k in range(len(p)):
            u = u - T[k] * (u @ T[k]); u /= np.linalg.norm(u); w = np.cross(T[k], u)
            d = np.array([np.cos(x) * u + np.sin(x) * w for x in (0, 2.0944, 4.18879)])
            PR.append(p[k] + d * r[k]); NO.append(d)
        for k in range(len(p) - 1):
            for c in range(3):
                q = [base + k * 3 + c, base + k * 3 + (c + 1) % 3, base + k * 3 + 3 + (c + 1) % 3, base + k * 3 + 3 + c]
                IX += [q[0], q[1], q[2], q[0], q[2], q[3]]
        base += len(p) * 3
    PR, NO = np.concatenate(PR) @ VERS.T, np.concatenate(NO) @ VERS.T
    meshes.append({'name': 'chene_rameaux', 'primitives': [{'attributes': {'POSITION': acces(PR.astype(F), 'VEC3', bornes=True), 'NORMAL': acces(n8(NO), 'VEC3', True)}, 'indices': indices(np.array(IX), len(PR)), 'material': 1}]})
    # feuilles, mélangées : les premières suffisent à un houppier allégé
    g = np.random.default_rng(int(nom[1:]) + 900); o = g.permutation(len(H['pos']))
    pos, te = H['pos'][o] @ VERS.T, H['teinte'][o]
    q = (Rotation.from_matrix(VERS) * Rotation.from_quat(H['quat'][o])).as_quat()
    rvb = lambda h: [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    rampe = np.array([rvb(h) for h in ('#2F4420', '#4E6B2F', '#7E9A52', '#AEB46C')])  # mêmes verts que chene.glb
    c = np.stack([np.interp(te, (0, .26, .66, 1), rampe[:, k]) for k in range(3)], 1) * g.uniform(.94, 1.08, (len(te), 1)) * (1 + g.uniform(-.05, .05, (len(te), 1)) * np.array([1, 0, -1]))
    meshes.append({'name': 'chene_feuilles', 'primitives': [{'mode': 0, 'attributes': {
        'POSITION': acces(pos.astype(F), 'VEC3', bornes=True), '_ORIENT': acces((q * 32767).round().astype(np.int16), 'VEC4', True),
        '_TEINTE': acces(np.column_stack([(c.clip(0, 1) * 255).round(), H['var'][o]]).astype(np.uint8), 'VEC4'),
        '_COURONNE': acces(np.column_stack([H['norm'][o] @ VERS.T * 127, H['taille'][o].clip(0, TAILLE_MAX) / TAILLE_MAX * 127]).round().astype(np.int8), 'VEC4', True)}, 'material': 2}]})
    tex = lambda i: {'index': i}
    j = {'asset': {'version': '2.0', 'generator': 'scripts/modeles/chene/blender/famille/glb.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(4))}], 'nodes': [{'name': m['name'], 'mesh': i} for i, m in enumerate(meshes)],
         'meshes': meshes, 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization'],
         'materials': [{'name': 'chene_ecorce', 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicFactor': 0}, 'normalTexture': tex(1), 'emissiveTexture': tex(2)},
                       {'name': 'chene_rameaux', 'pbrMetallicRoughness': {'baseColorFactor': [.1, .07, .045, 1], 'metallicFactor': 0}}, {'name': 'chene_feuille', 'doubleSided': True}],
         'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(3)],
         'images': [{'mimeType': 'image/webp', 'bufferView': verse(x)} for x in images], 'accessors': acc, 'bufferViews': vues}
    bloc.extend(b'\0' * (-len(bloc) % 4)); j['buffers'] = [{'byteLength': len(bloc)}]
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    with open(sortie, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bloc)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bloc), 0x004E4942) + bloc)
    print(nom, round(os.path.getsize(sortie) / 1e6, 2), 'Mo ; textures (Ko)', [len(x) // 1000 for x in images], '; triangles tronc', len(B['pres_i']) // 3, 'loin', len(B['loin_i']) // 3, 'rameaux', len(IX) // 3,
          'feuilles', len(pos), '; vide de cuisson', round(vide, 4), '; hauteur (m)', round(float(pos[:, 1].max()) * .78, 1), flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True)
    for n in sys.argv[3:]:
        ecrit(sys.argv[1], n, f'{sys.argv[2]}/{n}.glb')
