"""Cale une caméra par vue de la référence sur les repères de forme.py. python3 calage.py -> <travaux>/calage.json
Caméra : azimut (0 = devant la proue, 90 = bâbord), hauteur d'angle, distance (m), focale (pixels), centre de l'image (pixels), roulis (degrés ; vue du haut seule, dessinée penchée)."""
import json
import sys

import numpy as np

import forme as F

CENTRE = np.array([0, 0, 8.0])


def base(az, el, ro=0):
    a, e = np.radians(az), np.radians(el)
    vers = np.array([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)])  # du navire vers la caméra
    f = -vers
    d = np.cross(f, [0, 0, 1])
    d /= np.linalg.norm(d)
    h, r = np.cross(d, f), np.radians(ro)
    return f, np.cos(r) * d + np.sin(r) * h, np.cos(r) * h - np.sin(r) * d


def projette(c, p):
    az, el, D, foc, u0, v0, ro = c
    f, d, h = base(az, el, ro)
    q = np.asarray(p, float) - (CENTRE - D * f)
    w = q @ f
    return np.stack([u0 + foc * (q @ d) / w, v0 - foc * (q @ h) / w], -1)


def main(sortie):
    from scipy.optimize import least_squares  # absent de Blender
    P, V = F.reperes()
    PT = {k: np.array([x, s - F.MILIEU, z]) for k, (x, s, z) in P.items()}
    dep = {'bas': [90, 2], 'haut': [-55, 10], 'face': [0, 0], 'dos': [180, 0]}
    res = {}
    for v, l in V.items():
        n = list(l)
        A = np.array([PT[k] for k in n])
        B = np.array([l[k] for k in n], float)
        m = B.mean(0)
        best = None
        for D0, a0 in [(D, a) for D in (50, 90, 200) for a in ((-50, -70, -100, -125) if v == 'haut' else (dep[v][0],))]:
            def f(q):
                c = [q[0], q[1], np.exp(q[2]), np.exp(q[2]) * q[3], q[4], q[5], q[6] * (v == 'haut')]
                r = (projette(c, A) - B).ravel()
                # sans repère contraire : caméra proche de l'horizontale et assez loin
                return np.r_[r, .15 * (q[1] - dep[v][1]), 1.0 * (q[0] - dep[v][0]) * (v != 'haut'), .3 * q[6]]
            r = least_squares(f, [a0, dep[v][1], np.log(D0), 22, *m, 0], loss='soft_l1', f_scale=12 if v == 'haut' else 4, bounds=([-200, -20, np.log(45), 5, -500, -500, -15], [200, 30, np.log(900), 60, 2000, 2000, 15]))
            if best is None or r.cost < best.cost:
                best = r
        q = best.x
        c = [q[0], q[1], float(np.exp(q[2])), float(np.exp(q[2]) * q[3]), q[4], q[5], q[6] * (v == 'haut')]
        e = np.hypot(*(projette(c, A) - B).T)
        res[v] = [float(x) for x in c]
        print(v, 'azimut %.1f hauteur %.1f distance %.0f roulis %.1f' % (*c[:3], c[6]), '| écart moyen %.1f px' % e.mean(), {k: round(float(x)) for k, x in zip(n, e) if x > 8})
    json.dump(res, open(sortie + '/calage.json', 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1])
