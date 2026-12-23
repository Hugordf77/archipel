"""Fichiers du jeu. blender --python jeu.py -- <travaux> <public/modeles/navire>
navire.glb : coque_0..2 (communes), mature_<port>_0..2, flammes_0..2. Repère du jeu : proue vers +Z, y = 0 à la flottaison.
Écrit à la main pour rester léger : positions sur 16 bits (échelle du nœud), normales et teintes sur 8 (KHR_mesh_quantization)."""
import json
import os
import struct
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import navire as N  # noqa: E402
import pieces as P  # noqa: E402

FLOTTAISON = 2.0


def lire(obs, noms):
    """coins de tous les triangles : position, normale, uv, teinte, matière"""
    out = []
    for o in obs:
        me = o.data
        me.calc_loop_triangles()
        nl, nt = len(me.loops), len(me.loop_triangles)
        lo = np.empty(nt * 3, np.int32)
        me.loop_triangles.foreach_get('loops', lo)
        ma = np.empty(nt, np.int32)
        me.loop_triangles.foreach_get('material_index', ma)
        ma = np.array([noms.index(m.name) for m in me.materials], np.int32)[ma]  # chaque pièce a sa propre liste de matières
        vi = np.empty(nl, np.int32)
        me.loops.foreach_get('vertex_index', vi)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        no = np.empty(nl * 3, np.float32)
        me.corner_normals.foreach_get('vector', no)
        uv = np.empty(nl * 2, np.float32)
        me.uv_layers[0].data.foreach_get('uv', uv)
        te = np.ones((nl, 4), np.float32)
        a = me.color_attributes.get('teinte')
        if a:
            q = np.empty(nl * 4, np.float32)
            a.data.foreach_get('color', q)
            te = q.reshape(-1, 4)
        tour = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], -1)
        p = tour(co.reshape(-1, 3)[vi])
        p[:, 1] -= FLOTTAISON
        uv = uv.reshape(-1, 2).copy()
        uv[:, 1] = 1 - uv[:, 1]
        out.append((p[lo], tour(no.reshape(-1, 3))[lo], uv[lo], te[lo, :3], np.repeat(ma, 3)))
    return [np.concatenate(k) for k in zip(*out)]


class Glb:
    def __init__(self, noms):
        self.noms = noms
        self.b, self.vues, self.acc, self.mailles, self.noeuds = bytearray(), [], [], [], []

    def pose(self, a, genre, type_, cible, norm=False, bornes=False, pas=None):
        self.b += b'\0' * (-len(self.b) % 4)
        v = {'buffer': 0, 'byteOffset': len(self.b), 'byteLength': a.nbytes, 'target': cible}
        if pas:
            v['byteStride'] = pas
        self.vues.append(v)
        self.b += a.tobytes()
        k = {'bufferView': len(self.vues) - 1, 'componentType': genre, 'count': len(a), 'type': type_}
        if norm:
            k['normalized'] = True
        if bornes:
            k['min'], k['max'] = a[:, :3].min(0).tolist(), a[:, :3].max(0).tolist()
        self.acc.append(k)
        return len(self.acc) - 1

    def objet(self, nom, obs):
        p, n, uv, te, ma = lire(obs, self.noms)
        assert np.isfinite(p).all() and np.isfinite(uv).all(), nom
        bas, haut = p.min(0), p.max(0)
        c, e = (bas + haut) / 2, float((haut - bas).max() / 2)
        q = np.zeros((len(p), 4), np.int16)
        q[:, :3] = np.round((p - c) / e * 32767)
        # triangles aplatis par l'arrondi : retirés
        t = q[:, :3].astype(np.int64).reshape(-1, 3, 3)
        bon = np.repeat(np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])).sum(1) > 0, 3)
        nn = np.zeros((len(p), 4), np.int8)
        nn[:, :3] = np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6) * 127)
        cc = np.full((len(p), 4), 255, np.uint8)
        cc[:, :3] = np.round(np.clip(te, 0, 1) * 255)
        prim = []
        for m in np.unique(ma):
            s = (ma == m) & bon
            brut = np.concatenate([q[s].view(np.uint8), nn[s].view(np.uint8), np.ascontiguousarray(uv[s].astype(np.float32)).view(np.uint8), cc[s]], 1)
            u, inv = np.unique(brut, axis=0, return_inverse=True)
            inv = inv.ravel().astype(np.uint32 if len(u) > 65535 else np.uint16)
            col = lambda a, b, d: np.ascontiguousarray(u[:, a:b]).view(d)
            prim.append({'attributes': {
                'POSITION': self.pose(col(0, 8, np.int16), 5122, 'VEC3', 34962, True, True, 8),
                'NORMAL': self.pose(col(8, 12, np.int8), 5120, 'VEC3', 34962, True, pas=4),
                'TEXCOORD_0': self.pose(col(12, 20, np.float32), 5126, 'VEC2', 34962),
                'COLOR_0': self.pose(col(20, 24, np.uint8), 5121, 'VEC4', 34962, True, pas=4)},
                'indices': self.pose(inv, 5125 if inv.dtype == np.uint32 else 5123, 'SCALAR', 34963), 'material': int(m)})
        self.mailles.append({'name': nom, 'primitives': prim})
        self.noeuds.append({'name': nom, 'mesh': len(self.mailles) - 1, 'translation': c.tolist(), 'scale': [e] * 3})
        return int(bon.sum() // 3)

    def ecrire(self, f, mats):
        self.b += b'\0' * (-len(self.b) % 4)
        j = json.dumps({'asset': {'version': '2.0', 'generator': 'navire/jeu.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(self.noeuds)))}],
                        'nodes': self.noeuds, 'meshes': self.mailles, 'materials': [{'name': m, 'doubleSided': m == 'navire_toile'} for m in mats],
                        'accessors': self.acc, 'bufferViews': self.vues, 'buffers': [{'byteLength': len(self.b)}],
                        'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}, separators=(',', ':')).encode()
        j += b' ' * (-len(j) % 4)
        with open(f, 'wb') as s:
            s.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(self.b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(self.b), b'BIN\0') + self.b)


def main():
    trav, but = sys.argv[sys.argv.index('--') + 1:][:2]
    os.makedirs(but, exist_ok=True)
    N.P_TRAV[0] = trav
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    mats = P.matieres(trav) + P.matieres_decor(trav)
    g, tri = Glb([m.name for m in mats]), {}

    def scene(nom):
        c = bpy.data.collections.new(nom)
        bpy.context.scene.collection.children.link(c)
        return c
    for niv in range(3):
        c = scene(f'c{niv}')
        N.coque(mats, c, niv)
        bpy.context.view_layer.update()
        tri[f'coque_{niv}'] = g.objet(f'coque_{niv}', c.objects)
        for port, (b, em) in N.PORTS.items():
            c = scene(f'm{niv}{port}')
            N.mature(mats, c, b, em, port, niv)
            fl = [o for o in c.objects if o.name.startswith('flammes')]
            tri[f'mature_{port}_{niv}'] = g.objet(f'mature_{port}_{niv}', [o for o in c.objects if o not in fl])
            if port == 'gonflee':
                tri[f'flammes_{niv}'] = g.objet(f'flammes_{niv}', fl)
    f = os.path.join(but, 'navire.glb')
    g.ecrire(f, [m.name for m in mats])
    for niv, plafond in enumerate((60000, 15000, 2000)):
        for port in N.PORTS:
            t = tri[f'coque_{niv}'] + tri[f'mature_{port}_{niv}'] + tri[f'flammes_{niv}']
            print('JEU niveau', niv, port, t, 'triangles sur', plafond, '' if t <= plafond else 'TROP')
    # relecture : le fichier s'ouvre, au bon endroit et avec le même compte
    avant = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    for o in sorted(set(bpy.data.objects) - avant, key=lambda o: o.name):
        if o.type == 'MESH':
            p = np.array([o.matrix_world @ v.co for v in o.data.vertices])
            print('JEU relu', o.name, len(o.data.polygons), 'ok' if len(o.data.polygons) == tri[o.name] else f'ATTENDU {tri[o.name]}', p.min(0).round(2).tolist(), p.max(0).round(2).tolist())


if __name__ == '__main__':
    main()
