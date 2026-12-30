"""Cuit des matières du catalogue (lancé par matieres.sh) : blender --background --python cuire.py -- <dossier> [noms…]"""
import importlib.util
import os
import sys
import time

import bpy

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import noeuds  # noqa: E402

dos, *noms = sys.argv[sys.argv.index("--") + 1:]
faits = []
for nom in noms:
    t = time.time()
    sp = importlib.util.spec_from_file_location(nom, f"{ICI}/catalogue/{nom}.py")
    mod = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(mod)
    noeuds.PX = getattr(mod, "PX", 1024)  # une matière peut demander une image plus fine (à cuire seule : l'aperçu suit la dernière)
    print("CUIT", nom, f"{time.time() - t:.1f}s", noeuds.cuit(dos, nom, mod), f"{time.time() - t:.1f}s", flush=True)
    faits.append((nom, mod.TUILE))
noeuds.apercu(dos, faits, f"{dos}/apercu-{'-'.join(noms)}.png")
