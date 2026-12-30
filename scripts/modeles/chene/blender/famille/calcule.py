"""Calcule les arbres demandés et les range dans <dossier>/<nom>.npz. Usage : python3 calcule.py <dossier> [nom…]
Un nom de ports.py, ou h<graine> pour une sculpture tirée au sort (hasard.py)."""
import json, os, struct, sys, time
import numpy as np
from port import Arbre
from ports import PORTS
from hasard import tire

dossier = sys.argv[1]
os.makedirs(dossier, exist_ok=True)
RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), *['..'] * 5))


def reference():
    """Feuilles du chêne du jeu : place, orientation et taille lues dans public/modeles/chene.glb (Y vers le haut)."""
    b = open(f'{RACINE}/public/modeles/chene.glb', 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, bloc = json.loads(b[20:20 + n]), b[28 + n:]
    at = next(m for m in j['meshes'] if m['name'] == 'chene_feuilles')['primitives'][0]['attributes']

    def lit(nom, genre, k):
        a = j['accessors'][at[nom]]; v = j['bufferViews'][a['bufferView']]
        return np.frombuffer(bloc, genre, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k).astype(float)
    V = np.array([(1, 0, 0), (0, 0, -1), (0, 1, 0)], float)
    x, y, z, w = (lit('_ORIENT', '<i2', 4) / 32767).T
    R = np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], 1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], 1),
                  np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], 1)], 1)
    np.savez_compressed(f'{dossier}/reference.npz', pos=lit('POSITION', '<f4', 3) @ V.T, Q=V @ R, taille=lit('_COURONNE', 'i1', 4)[:, 3] / 127 * .32)


demandes = sys.argv[2:] or list(PORTS)
PORTS = {n: tire(int(n[1:])) if n[0] == 'h' and n[1:].isdigit() else PORTS[n] for n in demandes}
reference()
json.dump({n: {**p.get('cotes', {}), 'loupes': p.get('loupes', []), 'creux': p.get('creux', [])} for n, p in PORTS.items()}, open(f'{dossier}/formes.json', 'w'))
for nom in demandes:
    t0 = time.time()
    a = Arbre(PORTS[nom])
    T = a.vif + a.mort
    np.savez_compressed(f'{dossier}/{nom}.npz', p=np.concatenate([t.p for t in T]).astype('f'), r=np.concatenate([t.r for t in T]).astype('f'), n=np.array([len(t.p) for t in T]),
                        genre=np.array([{'tronc': 0, 'racine': 1}.get(t.famille, 2) for t in a.vif] + [3] * len(a.mort)), lobes=np.array([l[1:] for l in a.lobes], 'f'),
                        **{'f_' + k: v.astype('f') for k, v in a.feuilles.items()})
    m = a.mesures()
    json.dump(m, open(f'{dossier}/{nom}.json', 'w'), indent=1, ensure_ascii=False)
    print(nom, round(time.time() - t0), 's', m, flush=True)
