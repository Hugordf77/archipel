"""Construit tout le vieux villageois dans la scène Blender ouverte (par le MCP) :
    import sys; sys.path.insert(0, ".../scripts/modeles/pnj/vieux-villageois/blender"); import vv_tout; vv_tout.recharge(); vv_tout.construit()
"""
import importlib
import sys
import time

import vv_cotes

MODULES = ("atelier", "corps", "rendu", "tete", "exporte", "vv_cotes", "vv_poids", "vv_tete", "vv_corps", "vv_poils", "vv_habits", "vv_planche", "vv_exporte")


def recharge():
    for m in MODULES:
        if m in sys.modules:
            importlib.reload(sys.modules[m])


def construit(fin=1.0, quoi=("tete", "poils", "corps", "habits")):
    """fin : multiplie le pas des grilles (2 : ébauche)."""
    import vv_corps as V
    import vv_habits as H
    import vv_poils as P
    import vv_tete as T
    import corps as C
    import atelier as A
    t = {}

    def chrono(n, f):
        t0 = time.time()
        f()
        t[n] = round(time.time() - t0, 1)
    if "tete" in quoi:
        chrono("tete", lambda: T.construit(0.0014 * fin))
        def yeux():
            o = [T.globe(s) for s in (1, -1)]
            e = C.assemble("VYeux", [(p, f, "#ffffff") for p, f, _ in o], "#ffffff")
            import numpy as np
            A.peint(e, np.concatenate([c for _, _, c in o]))
            o = [T.paupiere(s) for s in (1, -1)]
            e = C.assemble("VPaupieres", [(p, f, "#ffffff") for p, f, _ in o], "#ffffff")
            A.peint(e, np.concatenate([c for _, _, c in o]))
        chrono("yeux", yeux)
    if "poils" in quoi:
        chrono("poils", P.construit)
    if "corps" in quoi:
        for n in ("tunique", "manches", "mains", "pantalon", "bandes", "bottines"):
            chrono(n, (lambda n=n: getattr(V, n)() if n == "bandes" else getattr(V, n)({"tunique": 0.003, "manches": 0.0026, "mains": 0.0014, "pantalon": 0.003, "bottines": 0.0018}[n] * fin)))
    if "habits" in quoi:
        chrono("habits", lambda: H.construit(0.0019 * fin))
    return t
