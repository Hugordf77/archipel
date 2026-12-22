"""Sculpture d'un bloc de roche (étape 3) : champ de distance dans une fine bande autour de la surface, maillé par OpenVDB.

Formes, de la plus grande à la plus petite :
  1. les grands plans du bloc (roches.plans) ;
  2. arêtes abattues de biais, éclats manquants, marches de cassure, méplats ;
  3. une à trois fissures anguleuses et ramifiées ;
  4. grain, piqûres et stries d'une direction propre au bloc (déplacement des sommets, puis relief du matériau).
"""
import zlib

import bpy
import numpy as np
import openvdb

from roches import sommets

F = np.float32


def bruit(p, freq, graine):
    """Bruit de valeurs lissé, de -1 à 1, aux points p (n×3)."""
    r = np.random.default_rng(graine)
    tab = r.uniform(-1, 1, (32, 32, 32)).astype(F)
    q = p * F(freq) + r.uniform(0, 32, 3).astype(F)
    i = np.floor(q).astype(np.int32)
    t = q - i
    t = t * t * (3 - 2 * t)
    i &= 31
    j = (i + 1) & 31
    x = [i[:, 0], j[:, 0]]
    y = [i[:, 1], j[:, 1]]
    z = [i[:, 2], j[:, 2]]
    res = np.zeros(len(p), F)
    for a in (0, 1):
        wa = t[:, 0] if a else 1 - t[:, 0]
        for b in (0, 1):
            wb = wa * (t[:, 1] if b else 1 - t[:, 1])
            res += wb * ((1 - t[:, 2]) * tab[x[a], y[b], z[0]] + t[:, 2] * tab[x[a], y[b], z[1]])
    return res


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def aretes(n, d):
    """Arêtes du polyèdre : (i, j, extrémité, extrémité, longueur)."""
    s = sommets(n, d)
    sur = s @ n.T > d - 1e-5
    res = []
    for i in range(len(n)):
        for j in range(i + 1, len(n)):
            k = s[sur[:, i] & sur[:, j]]
            if len(k) > 1:
                e = np.linalg.norm(k[:, None] - k[None], axis=2)
                a, b = np.unravel_index(e.argmax(), e.shape)
                if e[a, b] > .01:
                    res.append((i, j, k[a], k[b], e[a, b]))
    return res


def surface(n, d, u):
    """Point du polyèdre dans la direction u, et son plan."""
    c = n @ u
    t = np.where(c > 1e-6, d / np.maximum(c, 1e-6), 1e9)
    return u * t.min(), int(t.argmin())


def fissures(n, d, r, taille, nb):
    """Tracés : listes de segments (a, b, normale, largeur, profondeur)."""
    segs = []

    def marche(u, dire, pas, w, prof, reste, branche):
        p, _ = surface(n, d, u)
        for k in range(reste):
            dire = unit(dire - (dire @ u) * u)
            ang = r.normal(0, .55) + (.5 if k % 2 else -.5) * r.uniform(.3, 1)
            lat = np.cross(u, dire)
            dire = unit(dire * np.cos(ang) + lat * np.sin(ang))
            l = pas * r.uniform(.5, 1.5)
            u2 = unit(p + dire * l)
            q, f = surface(n, d, u2)
            fin = 1 - .5 * k / reste
            segs.append((p, q, n[f], w * fin, prof * fin))
            if branche and r.random() < .5:
                s = r.choice([-1, 1])
                marche(u2, unit(dire + lat * s * r.uniform(.8, 1.6)), pas * .6, w * .72, prof * .7, int(r.integers(2, 4)), False)
            p, u = q, u2

    for _ in range(nb):
        u = unit(r.normal(size=3))
        marche(u, r.normal(size=3), taille * .13, r.uniform(.012, .017), r.uniform(.018, .030), int(r.integers(5, 9)), True)
    return segs


def entaille(f, P, prof0, segs, g):
    """Creuse des fentes en V qui suivent la surface ; la profondeur se lit dans le champ lui-même."""
    for a, b, m, w, prof in segs:
        c, demi = (a + b) / 2, np.linalg.norm(b - a) / 2 + .03 + max(w, prof)
        pres = np.flatnonzero((np.abs(P - c.astype(F)) < demi).all(1))
        if not len(pres):
            continue
        q = P[pres] - a.astype(F)
        for k in range(3):
            q[:, k] += .0035 * bruit(P[pres], 30, g + 40 + k)
        q -= (q @ m.astype(F))[:, None] * m.astype(F)
        ab = b - a - ((b - a) @ m) * m
        t = np.clip(q @ ab.astype(F) / F(ab @ ab), 0, 1)
        e = np.linalg.norm(q - t[:, None] * ab.astype(F), axis=1)
        lar = w * .5 * (1 + .5 * bruit(P[pres], 18, g + 44))
        # flancs presque droits et fond plat : une pointe plus fine que la grille donnerait un chapelet de trous
        fente = np.minimum(lar * (1 - .45 * prof0[pres] / prof) - e, prof - prof0[pres])
        f[pres] = np.maximum(f[pres], np.minimum(fente, .02))


def vers_surface(n, d, o, axe):
    """Premier point du polyèdre touché par le rayon o + t·axe, ou None."""
    v, h = n @ axe, d - n @ o
    e = np.where(v < -1e-9, h / np.where(v < -1e-9, v, -1), -1e9).max()
    s = np.where(v > 1e-9, h / np.where(v > 1e-9, v, 1), 1e9).min()
    return o + axe * e if e < s else None


def sculpte(nom, n, d, pas=.004, nb_fissures=None, sol=None, rune=None, fentes=(), plaques=None, forme=None, calme=1.0):
    """(points, quadrilatères, masques) du bloc sculpté, dans son repère local.

    rune : (liste de points 3D du tracé, axe sortant, largeur, profondeur) ; fentes : segments imposés ;
    plaques : centres des plaques fissurées (crâne) ; forme(P, f) : retouche propre au bloc (tête) ;
    calme : 1 pour une roche cassée, vers 0 pour une pierre taillée plus lisse (tête).
    masques n×4 : courbure fine, courbure large, fond de rune, proximité de rune (1 au bord, 0 à 12 cm).
    """
    r = np.random.default_rng(zlib.crc32(("sculpte" + nom).encode()))
    g = int(r.integers(1 << 30))
    s = sommets(n, d)
    taille = float((s.max(0) - s.min(0)).mean())
    mini, maxi = s.min(0) - 4 * pas, s.max(0) + 4 * pas
    if sol is not None:
        mini[2] = max(mini[2], sol - 4 * pas)
    # bande de calcul, repérée sur une grille quatre fois plus large
    gros = 4
    dim = (np.ceil((maxi - mini) / pas / gros).astype(int) + 1) * gros
    cg = [mini[i] + (np.arange(dim[i] // gros) * gros + gros / 2 - .5) * pas for i in range(3)]
    x, y, z = np.meshgrid(*cg, indexing="ij", sparse=True)
    f0 = np.full([len(c) for c in cg], -9.0)
    for nn, dd in zip(n, d):
        f0 = np.maximum(f0, nn[0] * x + nn[1] * y + nn[2] * z - dd)
    creux = .13 if nom == "visage" else min(.06, .22 * taille)  # orbites : 10 cm de fond
    marge = 4 * pas
    bande = (f0 > -creux - marge) & (f0 < 3 * pas + marge)
    champ = np.where(f0 > 0, 1, -1).astype(F) * F(3 * pas)
    champ = champ.repeat(gros, 0).repeat(gros, 1).repeat(gros, 2)
    idx = np.argwhere(bande.repeat(gros, 0).repeat(gros, 1).repeat(gros, 2))
    P = (mini + idx * pas).astype(F)

    # arêtes jamais droites : le point de mesure ondule un peu
    W = P.copy()
    for k in range(3):
        W[:, k] += .0050 * bruit(P, 6, g + k) + .0008 * bruit(P, 22, g + 3 + k) + .0010 * bruit(P, 75, g + 6 + k)
    usure = np.clip(.5 + .9 * bruit(P, 5, g + 9), 0, 1)  # 0 : arête vive, 1 : arête usée
    k_bis = (.0015 + .009 * usure * usure).astype(F) * F(min(1, taille / .5))

    def dmax(a, b, k):
        h = np.maximum(k - np.abs(a - b), 0)
        return np.maximum(a, b) + h * h / (4 * k)

    f = np.full(len(P), -9, F)
    for nn, dd in zip(n, d):
        f = dmax(f, W @ nn.astype(F) - F(dd), k_bis)

    # taille au ciseau : petits plans inclinés, serrés le long des arêtes, rares et presque plats au milieu des faces
    ar = aretes(n, d)
    gp, gn, gd = [], [], []
    for i, j, a, b, l in ar:
        for _ in range(int(max(1, round(l / (taille * .085))))):
            if nom == "visage" and r.random() < .7:  # menton et joues lisses sur l'image
                continue
            t, ec = r.uniform(.05, .95), taille * r.normal(0, .028)
            m = unit(n[i] * t + n[j] * (1 - t) + r.normal(size=3) * .09)
            p = a + (b - a) * r.random()
            p, _ = surface(n, d, unit(p + r.normal(size=3) * abs(ec)))
            gp.append(p)
            gn.append(m)
            gd.append(p @ m - taille * float(r.beta(1.2, 3.0)) * .021 * calme)
    sur = []
    for _ in range(4000):
        p, k = surface(n, d, unit(r.normal(size=3)))
        if all((p - q) @ (p - q) > (taille * .13) ** 2 for q in sur):
            sur.append(p)
            m = unit(n[k] + r.normal(size=3) * .030)
            gp.append(p)
            gn.append(m)
            gd.append(p @ m - taille * r.uniform(-.004, .004) * calme)
    gp, gn, gd = np.array(gp, F), np.array(gn, F), np.array(gd, F)
    for i0 in range(0, len(P), 60000):
        w = W[i0:i0 + 60000]
        e = (w * w).sum(1)[:, None] + (gp * gp).sum(1)[None] - 2 * w @ gp.T
        v = np.argpartition(e, 6, axis=1)[:, :6]  # l'effet d'un plan s'éteint avec la distance : pas de trou entre deux plans
        h = np.einsum("ij,ikj->ik", w, gn[v]) - gd[v] - np.take_along_axis(e, v, 1) * F(.85 / taille)
        f[i0:i0 + 60000] = np.maximum(f[i0:i0 + 60000], np.minimum(h.max(1), f[i0:i0 + 60000] + F(.05 * taille)))

    # marches : une croûte s'est détachée d'une partie d'un grand plan, au bord anguleux
    aire = np.array([sum(l for i, j, _, _, l in ar if k in (i, j)) for k in range(len(n))])
    for k in r.permutation(np.argsort(-aire)[:16])[:int((4 + 3 * (taille > .6)) * (calme > .9))]:
        dans = [(a, b) for i, j, a, b, _ in ar if k in (i, j)]
        if len(dans) < 3:
            continue
        c = np.mean([(a + b) / 2 for a, b in dans], 0)
        a, b = dans[int(r.integers(len(dans)))]
        bord = (a + b) / 2
        vers = unit(bord - c)
        lat = np.cross(n[k], vers)
        for pal in range(int(r.integers(1, 4))):
            h = taille * r.uniform(.006, .012) * (pal + 1) + .002
            ou = c + (bord - c) * (r.uniform(.15, .5) + .18 * pal)
            t1, t2 = unit(vers + lat * r.uniform(.2, .9)), unit(vers - lat * r.uniform(.2, .9))
            t1, t2 = unit(t1 + .4 * n[k]), unit(t2 + .4 * n[k])  # contremarche évasée
            cont = np.minimum(W @ t1.astype(F) - F(ou @ t1), W @ t2.astype(F) - F(ou @ t2))
            cont += .012 * bruit(P, 12, g + 20 + pal) + .004 * bruit(P, 45, g + 24 + pal)
            enleve = np.minimum(W @ n[k].astype(F) - F(d[k] - h), cont * .8)
            f = np.maximum(f, enleve)

    # éclats manquants sur les arêtes et les coins
    for _ in range(int((5 + 9 * min(taille, 1)) * calme)):
        i, j, a, b, l = ar[int(r.integers(len(ar)))]
        p = a + (b - a) * r.random()
        ray = taille * r.uniform(.025, .075)
        dehors = unit(n[i] + n[j])
        c = p + dehors * ray * r.uniform(.2, .6)
        pres = np.flatnonzero((np.abs(P - c.astype(F)) < 2.3 * ray).all(1))
        if not len(pres):
            continue
        q = W[pres] - c.astype(F)
        m = unit(-dehors + r.normal(size=3) * .22)  # fond du trou
        e = q @ m.astype(F) - F(ray * r.uniform(.6, .9))
        for _ in range(7):  # parois toujours évasées vers le dehors : jamais de lèvre en surplomb
            lat = r.normal(size=3)
            lat = unit(lat - (lat @ dehors) * dehors)
            m = unit(lat - dehors * r.uniform(.25, .9))
            e = np.maximum(e, q @ m.astype(F) - F(ray * r.uniform(.6, 1)))
        f[pres] = np.maximum(f[pres], -e)

    intacte = -f  # profondeur avant les fissures : le fond des runes reste continu
    # fissures : fente en V suivant la surface, la profondeur est le champ lui-même
    if nb_fissures is None:
        nb_fissures = int(r.integers(1, 4)) if taille > .45 else int(r.integers(0, 2))
    if forme:
        f = forme(P, f)
    entaille(f, P, -f, fissures(n, d, r, taille, nb_fissures), g)
    if fentes:
        entaille(f, P, -f, fentes, g + 100)
    if plaques is not None:  # dôme de plaques : joints entre plaques et léger décalage de chacune
        ge = np.asarray(plaques, F)
        for i0 in range(0, len(P), 200000):
            w = W[i0:i0 + 200000]
            e = np.sqrt(np.maximum((w * w).sum(1)[:, None] + (ge * ge).sum(1)[None] - 2 * w @ ge.T, 0))
            o = np.argpartition(e, 1, axis=1)[:, :2]
            v = np.take_along_axis(e, o, 1)
            o = np.where(v[:, 0] < v[:, 1], o[:, 0], o[:, 1])
            h = np.random.default_rng(g).uniform(0, .007, len(ge)).astype(F)[o]
            fi = f[i0:i0 + 200000] + h
            f[i0:i0 + 200000] = np.maximum(fi, np.minimum((.0052 + .0030 * bruit(w, 9, g + 70)) * (1 + .6 * fi / .020) - np.abs(v[:, 0] - v[:, 1]) * .5, .018 + fi))
    drune = None
    if rune:
        trace, axe, lar, prof = rune
        prof0 = intacte
        drune = np.full(len(P), 9, F)
        for a, b in zip(trace[:-1], trace[1:]):
            q = P - a.astype(F)
            q -= (q @ axe.astype(F))[:, None] * axe.astype(F)
            ab = b - a - ((b - a) @ axe) * axe
            t = np.clip(q @ ab.astype(F) / F(ab @ ab), 0, 1)
            drune = np.minimum(drune, np.linalg.norm(q - t[:, None] * ab.astype(F), axis=1))
        drune[P @ axe.astype(F) < F(np.mean(trace, 0) @ axe - .16)] = 9
        bord = lar * .5 * (1 + .22 * bruit(P, 22, g + 60) + .16 * bruit(P, 60, g + 61))  # bords ébréchés
        f = np.maximum(f, np.minimum(bord - drune - .25 * np.maximum(prof0, 0), prof - prof0))

    if sol is not None:
        f = np.maximum(f, F(sol) - P[:, 2])
    champ[tuple(idx.T)] = np.clip(f, -3 * pas, 3 * pas)
    vdb = openvdb.FloatGrid(3 * pas)
    vdb.copyFromArray(champ)
    pts, q = vdb.convertToQuads(0.0)
    pts, q = sans_miettes(pts, q)
    # courbure : part de matière autour du point, à deux échelles (arête < 0.5 < creux), centrée sur 0
    plein = (champ < 0).astype(F)
    iv = np.clip(np.round(pts).astype(int), 0, np.array(champ.shape) - 1)
    m = np.zeros((len(pts), 4), F)
    for k, ray in enumerate((max(2, round(.010 / pas)), max(5, round(.035 / pas)))):
        m[:, k] = .5 - flou(plein, ray)[tuple(iv.T)]
    if rune:
        dense = np.full(champ.shape, 9, F)
        dense[tuple(idx.T)] = drune
        dr = dense[tuple(iv.T)]
        dense[tuple(idx.T)] = prof0
        fond = dense[tuple(iv.T)]
        m[:, 2] = np.clip((fond - .004) / .005, 0, 1) * (dr < lar)
        m[:, 3] = np.clip(1 - (dr - lar * .4) / .12, 0, 1)
    return pts * pas + mini, q[:, ::-1], m


def flou(a, ray):
    """Moyenne sur un cube de côté 2·ray + 1."""
    for k in range(3):
        c = np.cumsum(np.pad(a, [(ray + 1, ray) if i == k else (0, 0) for i in range(3)], mode="edge"), axis=k, dtype=np.float32)
        n = a.shape[k]
        a = (np.take(c, range(2 * ray + 1, 2 * ray + 1 + n), k) - np.take(c, range(n), k)) / (2 * ray + 1)
    return a


def sans_miettes(pts, q, tours=60):
    """Retire les petits morceaux détachés : leur étiquette se stabilise en quelques tours sans toucher une autre."""
    lab = np.arange(len(pts))
    for _ in range(tours):
        m = lab[q].min(1)
        np.minimum.at(lab, q.ravel(), np.repeat(m, 4))
    lq = lab[q]
    melees = np.zeros(len(pts), bool)
    melees[lq[(lq != lq[:, :1]).any(1)].ravel()] = True
    nb = np.bincount(lab, minlength=len(pts))
    garde = melees | (nb == nb.max())
    q = q[garde[lq[:, 0]]]
    ids, inv = np.unique(q, return_inverse=True)
    return pts[ids], inv.reshape(-1, 4)


def grain(me, nom, taille):
    """Forme tertiaire : grain, piqûres et stries ; plus fort près des arêtes et des creux, presque nul sur les plans."""
    r = np.random.default_rng(zlib.crc32(("grain" + nom).encode()))
    g = int(r.integers(1 << 30))
    nv = len(me.vertices)
    p = np.empty(nv * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)
    no = np.empty(nv * 3, F)
    me.vertex_normals.foreach_get("vector", no)
    no = no.reshape(-1, 3)
    ed = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", ed)
    ed = ed.reshape(-1, 2)
    # relief local : écart entre la normale et sa moyenne autour
    m = no.copy()
    for _ in range(6):
        t = m.copy()
        for k in range(3):
            t[:, k] += np.bincount(ed[:, 0], m[ed[:, 1], k], nv) + np.bincount(ed[:, 1], m[ed[:, 0], k], nv)
        m = t / np.linalg.norm(t, axis=1)[:, None]
    rel = np.clip(np.linalg.norm(no - m, axis=1) * 5, 0, 1)
    poids = .3 + .7 * rel
    axe = unit(r.normal(size=3)).astype(F)
    q = p - (p @ axe)[:, None] * axe * F(.88)  # étiré le long de l'axe : stries
    dep = .0006 * bruit(p, 45, g) + .0009 * bruit(p, 130, g + 1) + .0008 * bruit(q, 90, g + 2)
    creux = np.clip(bruit(p, 55, g + 3) - .55, 0, 1) * np.clip(bruit(p, 6, g + 4) + .35, 0, 1)
    p = p + no * (dep * poids - .009 * creux)[:, None]
    me.vertices.foreach_set("co", p.ravel())
    me.update()


def maillage(nom, pts, q, masques):
    """Maillage Blender avec grain et masques, encore dense."""
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(pts))
    me.vertices.foreach_set("co", pts.astype(F).ravel())
    me.loops.add(q.size)
    me.loops.foreach_set("vertex_index", q.astype(np.int32).ravel())
    me.polygons.add(len(q))
    me.polygons.foreach_set("loop_start", np.arange(0, q.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    grain(me, nom, 1)
    at = me.attributes.new("masques", "FLOAT_COLOR", "POINT")
    at.data.foreach_set("color", masques.astype(F).ravel())
    return me
