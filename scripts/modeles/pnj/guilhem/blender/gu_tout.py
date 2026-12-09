"""Construit Guilhem dans la scène Blender ouverte (par le MCP) :
    import sys; sys.path.insert(0, ".../scripts/modeles/pnj/guilhem/blender"); import gu_tout; gu_tout.recharge(); gu_tout.construit()
puis gu_planche.pose() et gu_planche.vues(dossier) pour le contrôle, gu_exporte.exporte() pour le jeu.
"""
import importlib
import sys
import time

import gu_cotes

MODULES = ("atelier", "corps", "rendu", "exporte", "gu_cotes", "gu_outils", "gu_poids", "gu_tete", "gu_poils", "gu_corps", "gu_habits", "gu_decor", "gu_planche", "gu_exporte")


def recharge():
    for m in MODULES:
        if m in sys.modules:
            importlib.reload(sys.modules[m])


def construit(fin=1.0, quoi=("tete", "poils", "decor", "corps", "habits")):
    """fin : multiplie le pas des grilles (2 : ébauche)."""
    import gu_corps as V
    import gu_habits as H
    import gu_tete as T
    t = {}

    def chrono(n, f):
        t0 = time.time()
        f()
        t[n] = round(time.time() - t0, 1)
    if "tete" in quoi:
        chrono("tete", lambda: T.construit(0.0013 * fin))
        chrono("yeux", T.yeux_objets)
    if "poils" in quoi:
        import gu_poils as P
        chrono("poils", P.construit)
    if "decor" in quoi:
        import gu_decor as D
        chrono("decor", D.peint)
    if "corps" in quoi:
        chrono("corps", lambda: V.construit(fin))
    if "habits" in quoi:
        chrono("habits", lambda: H.construit(fin))
    return t
