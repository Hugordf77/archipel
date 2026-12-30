"""Met les arbres finis dans le jeu : python3 alleger.py <dossier des .glb> <dossier du jeu> <h…=nom>…

Mêmes maillages, mêmes feuilles. Les places passent sur 16 bits (0,2 mm près ; l'échelle est sur le nœud, Chenes.js la défait),
et le relief de l'écorce de 1536 à 1024 pixels : un cinquième du poids en moins, moitié moins de mémoire pour le relief.
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image

RELIEF = 1024


def allege(src, sortie):
    b = open(src, 'rb').read(); k = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + k]); bl = b[28 + k:]
    vues = [bl[v.get('byteOffset', 0):][:v['byteLength']] for v in j['bufferViews']]
    for n in j['nodes']:
        a = j['accessors'][j['meshes'][n['mesh']]['primitives'][0]['attributes']['POSITION']]
        p = np.frombuffer(vues[a['bufferView']], 'f4').reshape(-1, 3)
        s = float(np.abs(p).max()) / 32767
        q = np.column_stack([(p / s).round(), np.zeros(len(p))]).astype(np.int16)
        vues[a['bufferView']] = q.tobytes(); j['bufferViews'][a['bufferView']]['byteStride'] = 8
        a.update(componentType=5122, min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist())
        n['scale'] = [s] * 3
    v = j['images'][1]['bufferView']; o = io.BytesIO()
    Image.open(io.BytesIO(vues[v])).resize((RELIEF, RELIEF), Image.LANCZOS).save(o, 'WEBP', quality=84, method=6); vues[v] = o.getvalue()
    bloc = bytearray()
    for v, d in zip(j['bufferViews'], vues):
        bloc.extend(b'\0' * (-len(bloc) % 4)); v.update(byteOffset=len(bloc), byteLength=len(d)); bloc.extend(d)
    bloc.extend(b'\0' * (-len(bloc) % 4)); j['buffers'] = [{'byteLength': len(bloc)}]
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    with open(sortie, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bloc)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bloc), 0x004E4942) + bloc)
    print(os.path.basename(sortie), round(len(b) / 1e6, 2), '->', round(os.path.getsize(sortie) / 1e6, 2), 'Mo')


if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True)
    for a in sys.argv[3:]:
        h, nom = a.split('=')
        allege(f'{sys.argv[1]}/{h}.glb', f'{sys.argv[2]}/{nom}.glb')
