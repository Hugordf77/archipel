"""Expressions gueule ouverte, sculptées à part : « cri » (tête rejetée en arrière) et « grogne » (dents serrées, rictus)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import *  # noqa: E402, F403
from champ import F  # noqa: E402
from cotes import *  # noqa: E402, F403
import tete as T  # noqa: E402
from tete import R, bouche, bouche_z, cornes, criniere, hausse, monde, oreilles, tete, tourne, yeux  # noqa: E402

MODE = "grogne" if sys.argv[-1] == "grogne" else "cri"
# ouverture (degrés), montée de la lèvre, rictus des coins ; bascule de la tête
EXPR, RECUL = ((40, .016, .0), -27) if MODE == "cri" else ((11, .015, 1.0), 4)

if MODE == "cri":
    T.OUVRE_OEIL, T.PAUPIERE, T.REGARD, T.OEIL_C, T.OEIL_R = .0, .007, 14, (.090, -.140, -.004), .0320


def dedans():
    """Dents et langue, déplacées avec leur mâchoire et découvertes par les lèvres."""
    r = []
    for p in bouche():
        v = (p["v"] - TETE_POS) @ R / TETE_ECH / TETE_FORME
        if p["nom"] == "langue":
            v = (v - [0, -.138, -.164]) * [1.30, 1.25, 1.2] + [0, -.128, -.160]
            v[:, 2] += (.010 + .014 * np.sin(np.clip((v[:, 1] + .20) / .14, 0, 1) * np.pi)) * (MODE == "cri")
        else:
            bas = p["nom"].endswith("bas")
            zb = bouche_z(v[:, 0], v[:, 1])
            v[:, 2] = zb + (v[:, 2] - zb + (.013 if bas else -.013)) * 1.45 + (-.013 if bas else .013)
            v[:, :2] = v[:, :2] * [1.18, 1] + [0, .002]
            if not bas:
                v[:, 2] += .6 * hausse(v, *EXPR[1:])
        if p["os"] == "machoire":
            v = tourne(v, EXPR[0])
        r.append({**p, "v": monde(v).astype(F)})
    return r


def tout():
    t = tete(EXPR)
    r = yeux() + cornes() + oreilles() + criniere(t, EXPR[0]) + dedans()
    t.pop("repos"), t.pop("dedans")
    r.append(t)
    piv = np.array([0, .05, 2.18])
    for q in r:
        q["v"] = ((q["v"] - piv) @ rot((1, 0, 0), RECUL).T + piv).astype(F)
    return r


if __name__ == "__main__":
    range_(MODE, tout())
