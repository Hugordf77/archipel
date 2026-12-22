"""Construit le Château du Sommet givré dans Blender : matières, modules réutilisés, assemblage, collisions.

Usage : blender --background --factory-startup --python construit.py -- <dossier de travail>
Écrit <dossier>/chateau.blend et les textures dans <dossier>/textures.

Les modules (tour type paramétrée, courtine, baie, archère, pinacle, échauguette, tourelle, lucarne, statue,
bannière, fanion) sont des maillages partagés : chaque pose est un doublon lié (même maillage, autre objet),
rangé dans la collection CHA_assemblage avec sa propriété « groupe » (l'objet final : CHA_tour_01…).
Les pièces uniques (soubassement, portail, logis, grande tour, flèche) sont des objets seuls.
jeu.py applique ensuite les modificateurs, réunit par groupe, projette les UV et peint l'usure.
Propriétés des poses : cyl = (cx, cy, r) projection cylindrique de la pierre ; toit = (cx, cy, z_bas, z_pointe)
pour l'ardoise (rangs autour du cône, givre au faîte et aux rebords).
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import textures as TX  # noqa: E402
from cotes import (APOTHEME, ANGLES_TOURS, CONE, COTE, COUR, EP_MUR, ESC_L, ETAGES, FLECHE_BAS, FLECHE_HAUT,  # noqa: E402
                   FLECHE_R, FOND, GIRON, GT_X, GT_Y, H_MUR, LOGIS_H, LOGIS_TOIT, LOGIS_X, LOGIS_Y0, LOGIS_Y1, MARCHE,
                   PORTAIL_H, PORTAIL_L, PORTE_H, PORTE_L, POINTE, RAYON_ANGLE, SEG_TOUR, SOCLE, SOCLE_X, SOCLE_Y0,
                   SOCLE_Y1, SOUB, TALUS, TOURELLE_H, TOURELLE_R, TOURS)
from geo import (A, B, COULURE, M, NEIGE_NON, O, P, T, V, anneau, boite, cadre, ogive, plaque_xz, prisme,  # noqa: E402
                 profil, relie)

ARG = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["captures/blender/chateau"]
DOSSIER = os.path.abspath(ARG[0])
TB = 30 * math.tan(TALUS)             # avancée du talus sur 30 m
FACADE_AV = -(APOTHEME + EP_MUR / 2)  # face extérieure de la courtine du portail (−39,5)
FRONT = FACADE_AV - 1.0               # face du frontispice du portail
PALIER = FRONT - 1.5                  # bord du palier en haut de l'escalier d'honneur


# ---------------------------------------------------------------- matières

def _groupe_gltf():
    """Nœud « glTF Material Output » : l'exportateur y lit l'occlusion."""
    g = bpy.data.node_groups.get("glTF Material Output")
    if g:
        return g
    g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    g.interface.new_socket("Thickness", in_out="INPUT", socket_type="NodeSocketFloat")
    return g


def materiau(nom, couleur=None, normale=None, orm=None, sommet=False, emission=None, force=0.0, base=None, metal=0.0, rug=.5):
    """Matière Principled lisible par l'exportateur glTF : textures image seulement, couleur de sommet « Col »
    multipliée à la couleur de base, ORM séparé (R occlusion, G rugosité, B métal), émission réglable."""
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], sortie.inputs[0])

    def tex(im):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = im
        return n
    if couleur is None:
        bsdf.inputs["Base Color"].default_value = base
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Roughness"].default_value = rug
        return mat
    tc = tex(couleur)
    if sommet:
        ca = nt.nodes.new("ShaderNodeVertexColor")
        ca.layer_name = "Col"
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        nt.links.new(tc.outputs["Color"], mix.inputs[6])
        nt.links.new(ca.outputs["Color"], mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    if normale is not None:
        tn = tex(normale)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if orm is not None:
        to = tex(orm)
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(to.outputs["Color"], sep.inputs[0])
        nt.links.new(sep.outputs[1], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs[2], bsdf.inputs["Metallic"])
        go = nt.nodes.new("ShaderNodeGroup")
        go.node_tree = _groupe_gltf()
        nt.links.new(sep.outputs[0], go.inputs["Occlusion"])
    else:
        bsdf.inputs["Roughness"].default_value = rug
    if emission is not None:
        te = tex(emission)
        nt.links.new(te.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = force
    return mat


def materiaux():
    d = os.path.join(DOSSIER, "textures")
    os.makedirs(d, exist_ok=True)
    ims = {}
    for nom in ["pierre", "ardoise", "tissu", "bois_fer", "verre"]:
        r = getattr(TX, nom)()
        for k, a in zip(["couleur", "normale", "orm", "emission"], r):
            ims[nom, k] = TX.image(f"CHA_{nom}_{k}", a, os.path.join(d, f"{nom}_{k}.jpg"), donnees=k in ("normale", "orm"))
    for nom in ["pierre", "ardoise", "tissu", "bois_fer", "verre"]:
        mat = materiau("CHA_" + nom, ims[nom, "couleur"], ims[nom, "normale"], ims[nom, "orm"], sommet=nom in ("pierre", "ardoise"),
                       emission=ims.get((nom, "emission")), force=4.0)
        mat.use_backface_culling = nom != "tissu"  # bannières et fanions vus des deux côtés (doubleSided)
    materiau("CHA_or", base=(.86, .55, .16, 1), metal=1.0, rug=.28).use_backface_culling = True


# ---------------------------------------------------------------- assemblage

COLL, MODULES = {}, {}


def collection(nom):
    c = bpy.data.collections.new(nom)
    bpy.context.scene.collection.children.link(c)
    COLL[nom] = c
    return c


def module(nom, m, biseau=False):
    """Maillage partagé d'un module (créé une fois)."""
    MODULES[nom] = (m.maillage("CHA_mod_" + nom), biseau)
    return nom


def pose(nom_module, groupe, x=0.0, y=0.0, z=0.0, rot=0.0, echelle=1.0, **props):
    """Doublon lié d'un module. rot : degrés autour de Z ; le −Y local du module regarde alors vers rot − 90°."""
    me, biseau = MODULES[nom_module]
    o = bpy.data.objects.new(f"{groupe}.{nom_module}", me)
    COLL["CHA_assemblage"].objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, math.radians(rot))
    o.scale = (echelle,) * 3
    o["groupe"] = groupe
    for k, v in props.items():
        o[k] = v
    if biseau:
        b = o.modifiers.new("biseau", "BEVEL")
        b.width, b.segments, b.limit_method = .03, 1, "ANGLE"
        b.angle_limit = math.radians(30)
    return o


def unique(nom, m, groupe, biseau=False, **props):
    MODULES[nom] = (m.maillage("CHA_" + nom), biseau)
    return pose(nom, groupe, **props)


def sur_facade(cx, cy, rot_obj, lx, ly):
    """Point (lx, ly) du repère local d'un objet posé en (cx, cy) et tourné de rot_obj degrés."""
    a = math.radians(rot_obj)
    return cx + lx * math.cos(a) - ly * math.sin(a), cy + lx * math.sin(a) + ly * math.cos(a)


# ---------------------------------------------------------------- modules

def m_baie(w, hs, e=.22, prof=.18, n=4, meneau=False, appui=True, coulure=True):
    """Baie en arc brisé : encadrement en saillie, vitrail ambré, appui, coulure sous l'appui."""
    m = M()
    cadre(m, ogive(w, hs, n, e), ogive(w, hs, n), -prof, .12, P, fond=.06)
    vit = ogive(w, hs, n)
    plaque_xz(m, vit, -.04, V, uv=[(x, z) for x, z in vit])          # vitrail : texture de 1 m
    if meneau:
        boite(m, -.09, .09, -.14, -.04, 0, hs + .866 * w - .5, P, sans=("bas", "yp"))
        boite(m, -w / 2, w / 2, -.14, -.04, hs - .12, hs + .05, P, sans=("yp",))
    if appui:
        boite(m, -w / 2 - e - .1, w / 2 + e + .1, -prof - .12, .12, -.16, 0, P, sans=("yp",))
    if coulure:
        z0 = -.16 if appui else 0
        m.quad((-.35, -.025, z0 - 2.6), (.35, -.025, z0 - 2.6), (.35, -.025, z0), (-.35, -.025, z0), P, COULURE)
    return m


def m_archere():
    """Archère : fente croisée dans un encadrement de pierre ; la fente est du fer sombre (atlas bois/fer)."""
    m = M()
    cadre(m, [(-.32, -.9), (.32, -.9), (.32, .9), (-.32, .9)], [(-.07, -.8), (.07, -.8), (.07, .8), (-.07, .8)], -.1, .12, P, fond=.03)
    plaque_xz(m, [(-.07, -.8), (.07, -.8), (.07, .8), (-.07, .8)], -.01, B, uv=[(.9, .2), (.95, .2), (.95, .8), (.9, .8)])
    plaque_xz(m, [(-.25, .05), (.25, .05), (.25, .17), (-.25, .17)], -.012, B, uv=[(.9, .5), (.95, .5), (.95, .55), (.9, .55)])
    return m


def m_pinacle():
    """Pinacle : fût carré, corniche, pyramide effilée, bouton."""
    m = M()
    boite(m, -.3, .3, -.3, .3, 0, 1.6, P, sans=("bas",))
    boite(m, -.38, .38, -.38, .38, 1.6, 1.78, P, sans=("bas",))
    profil(m, 0, 0, [(.48, 1.78), (.12, 3.2), (.06, 3.45), (0, 3.6)], 4, math.radians(45), P, lisse=False)
    return m


def m_epi(z0, g=1.0):
    """Épi doré au sommet d'un cône : bague, boule, aiguille ; la hampe du fanion monte jusqu'à z0 + 4,1 g."""
    m = M()
    profil(m, 0, 0, [(.14 * g, z0 - .4 * g), (.14 * g, z0 + .5 * g), (.26 * g, z0 + .62 * g), (.34 * g, z0 + .9 * g), (.26 * g, z0 + 1.18 * g),
                     (.07 * g, z0 + 1.35 * g), (.05 * g, z0 + 3.9 * g), (0, z0 + 4.1 * g)], 8, 0, O)
    return m


def m_tour(r, h):
    """Tour type paramétrée (rayon du fût, hauteur de la corniche) : base talutée enterrée, cordon, fût, corniche
    à mâchicoulis sur consoles, parapet, toit conique d'ardoise (hauteur = 1,6 × diamètre) à coyau, épi doré."""
    m, n = M(), SEG_TOUR
    a0 = math.radians(-90 + 180 / n)       # une facette face au −Y local (vers l'extérieur)
    profil(m, 0, 0, [(r + .9 + TB, FOND), (r + 1.2, -3), (r + .9, 0), (r + .5, 2.5), (r, 5.0), (r + .25, 5.0), (r + .25, 5.45),
                     (r, 5.45), (r, h * .55), (r, h)], n, a0, P)
    for i in range(n):                     # consoles des mâchicoulis, une par facette
        t = math.radians(-90 + 360 * i / n)
        c, s, w = math.cos(t), math.sin(t), .24
        q = lambda rr, zz, k: m.pt((rr * c - k * w * s, rr * s + k * w * c, zz))  # noqa: E731
        b0, b1 = q(r - .05, h - .3, -1), q(r - .05, h - .3, 1)
        f0, f1 = q(r + .3, h - .3, -1), q(r + .3, h - .3, 1)
        t0, t1 = q(r + 1.12, h + 1.2, -1), q(r + 1.12, h + 1.2, 1)
        k0, k1 = q(r - .05, h + 1.2, -1), q(r - .05, h + 1.2, 1)
        m.face([b0, f0, t0, k0], P)
        m.face([k1, t1, f1, b1], P)
        m.face([f0, f1, t1, t0], P)
        m.face([b0, b1, f1, f0], P)
    R = r + 1.6
    zb = h + 3.3
    za = zb + CONE * 2 * R
    kz, kr = zb + 1.0, R - .55
    z7 = kz + .7 * (za - kz)
    profil(m, 0, 0, [(r, h + 1.2), (r + 1.12, h + 1.2), (r + 1.12, h + 3.0), (r + 1.32, h + 3.0), (r + 1.32, zb), (R, zb),
                     (kr, kz), (kr * (za - z7) / (za - kz), z7), (0, za)], n, a0, mats=[P, P, P, P, P, A, A, A])
    m.ajoute(m_epi(za))
    return m, za


def m_courtine(avant=False):
    """Module de courtine (axe le long de X, extérieur vers −Y) : mur de 3 m, chemin de ronde à 16 m, parapet
    sur mâchicoulis et consoles, merlons et créneaux, deux contreforts plats (sauf la courtine du portail)."""
    m, L, e = M(), COTE, EP_MUR / 2
    xs = [-L / 2, -10, -5, 0, 5, 10, L / 2]
    for a, b in zip(xs, xs[1:]):
        for z0, z1 in zip([0, 2.5, 6, 12], [2.5, 6, 12, 15]):
            m.quad((a, -e, z0), (b, -e, z0), (b, -e, z1), (a, -e, z1))
        for z0, z1 in zip([COUR, COUR + 2.5, 10], [COUR + 2.5, 10, H_MUR]):
            m.quad((b, e, z0), (a, e, z0), (a, e, z1), (b, e, z1))
    pa, pi = -e - .8, -e - .2          # parapet : face extérieure et intérieure
    m.quad((-L / 2, pi, H_MUR), (L / 2, pi, H_MUR), (L / 2, e, H_MUR), (-L / 2, e, H_MUR))   # chemin de ronde
    m.quad((L / 2, pa, 15), (-L / 2, pa, 15), (-L / 2, -e, 15), (L / 2, -e, 15))            # dessous des mâchicoulis
    m.quad((-L / 2, pa, 15), (L / 2, pa, 15), (L / 2, pa, 17.2), (-L / 2, pa, 17.2))        # parapet extérieur
    m.quad((L / 2, pi, H_MUR), (-L / 2, pi, H_MUR), (-L / 2, pi, 17.2), (L / 2, pi, 17.2))  # parapet intérieur
    m.quad((-L / 2, pa, 17.2), (L / 2, pa, 17.2), (L / 2, pi, 17.2), (-L / 2, pi, 17.2))    # dessus du parapet
    for x in [-9 + 2 * i for i in range(10)]:                                               # consoles
        prisme(m, [(x - .2, -e), (x - .2, pa + .05), (x + .2, pa + .05), (x + .2, -e)], 13.8, 15, P, haut=False)
    for x in [-7.8, -5.2, -2.6, 0, 2.6, 5.2, 7.8]:                                          # merlons
        boite(m, x - .8, x + .8, pa, pi, 17.2, 18.6, P, sans=("bas",))
    if not avant:
        for x in (-5, 5):                                                                   # contreforts à glacis
            pts = [(-e, 0), (-e - .7, 0), (-e - .7, 10), (-e, 11.5)]
            a, b = [m.pt((x - 1, y, z)) for y, z in pts], [m.pt((x + 1, y, z)) for y, z in pts]
            m.face(a, P)
            m.face(b[::-1], P)
            m.face([a[1], b[1], b[2], a[2]], P)
            m.face([a[2], b[2], b[3], a[3]], P)
    return m


def m_echauguette():
    """Tourelle en encorbellement : cul-de-lampe à ressauts, fût, corniche, poivrière d'ardoise, épi."""
    m, n = M(), 12
    za = 4.6 + CONE * 2 * 1.95
    profil(m, 0, 0, [(.3, -2.6), (.9, -1.4), (1.1, -1.4), (1.45, -.5), (1.6, 0), (1.6, 4.2), (1.8, 4.2), (1.8, 4.6), (1.95, 4.6),
                     (0, za)], n, 0, mats=[P] * 8 + [A], bas=True)
    m.ajoute(m_epi(za, .6))
    return m, za


def m_tourelle(r, z0, z1):
    """Tourelle fine des angles du logis : fût, encorbellement, parapet, flèche d'ardoise, épi."""
    m, n = M(), 16
    R = r + .8
    za = z1 + 2.3 + CONE * 2 * R
    profil(m, 0, 0, [(r, z0), (r, (z0 + z1) / 2), (r, z1), (r + .5, z1 + .8), (r + .5, z1 + 2.0), (r + .7, z1 + 2.0), (r + .7, z1 + 2.3),
                     (R, z1 + 2.3), (R - .3, z1 + 3.0), (0, za)], n, math.radians(-90 + 180 / n), mats=[P] * 7 + [A, A])
    m.ajoute(m_epi(za, .8))
    return m, za


def m_clocheton():
    m = M()
    profil(m, 0, 0, [(.6, 0), (.6, 3.8), (.75, 3.8), (.75, 4.1), (0, 8.5)], 8, 0, mats=[P, P, P, A])
    m.ajoute(m_epi(8.5, .45))
    return m


def m_lucarne():
    """Lucarne de pierre à pignon (façade vers −Y, pied au bas de la façade), toit d'ardoise à deux pans,
    petite baie, pinacle ; le corps s'enfonce de 3,5 m dans le pan du toit."""
    m = M()
    w, hm, hp, p = 2.6, 2.8, 4.5, 3.5
    face = [(-w / 2, 0), (w / 2, 0), (w / 2, hm), (0, hp), (-w / 2, hm)]
    av = [m.pt((x, 0, z)) for x, z in face]
    ar = [m.pt((x, p, z)) for x, z in face]
    m.face(av, P)
    m.face([av[1], ar[1], ar[2], av[2]], P)
    m.face([ar[0], av[0], av[4], ar[4]], P)
    for s in (-1, 1):
        a, b = (0, -.25, hp + .15), (s * (w / 2 + .3), -.25, hm - .15)
        c, d = (s * (w / 2 + .3), p, hm - .15), (0, p, hp + .15)
        m.quad(*((a, b, c, d) if s > 0 else (b, a, d, c)), A)
    m.ajoute(m_baie(1.0, 1.0, e=.14, prof=.12, n=3, coulure=False), 0, 0, .5)
    m.ajoute(m_pinacle(), 0, -.05, hp - .2)
    return m


def m_statue():
    """Gardien de pierre : robe, épaules, capuchon, mains posées sur la garde d'une épée plantée devant lui."""
    m = M()
    profil(m, 0, 0, [(.55, 0), (.5, .9), (.38, 1.45), (.46, 1.72), (.2, 1.95), (.16, 2.02), (.22, 2.1), (.25, 2.3), (.2, 2.5), (0, 2.62)], 10, 0, P)
    boite(m, -.05, .05, -.62, -.56, .12, 1.25, P)            # lame
    boite(m, -.28, .28, -.66, -.52, 1.25, 1.36, P)           # garde
    boite(m, -.06, .06, -.64, -.54, 1.36, 1.62, P)           # fusée
    boite(m, -.16, .16, -.58, -.38, 1.48, 1.66, P)           # mains
    return m


def m_banniere():
    """Bannière de 1,6 × 6 m à queue d'aronde, une rangée par mètre pour l'animer au vent. UV : moitié gauche de
    l'atlas tissu (u 0..0,5), haut en v = 1. Pendue dans le plan y = 0, tournée vers −Y, haut à z = 0."""
    m = M()
    uv = lambda x, z: ((x / .8 * .5 + .5) * .5, (z + 6) / 6)  # noqa: E731
    for k in range(5):
        z0, z1 = -k - 1.0, -k * 1.0
        for a, b in ((-.8, 0), (0, .8)):
            q = [(a, z0), (b, z0), (b, z1), (a, z1)]
            m.quad(*[(x, 0, z) for x, z in q], T, uv=[uv(x, z) for x, z in q])
    for q in ([(-.8, -6), (0, -5.4), (0, -5), (-.8, -5)], [(0, -5.4), (.8, -6), (.8, -5), (0, -5)]):
        m.quad(*[(x, 0, z) for x, z in q], T, uv=[uv(x, z) for x, z in q])
    return m


def m_fanion(L=3.0, H=1.1):
    """Fanion triangulaire flottant vers +X depuis sa hampe (x = 0), légèrement ondulé ; UV : moitié droite."""
    m = M()
    xs = [0, L / 3, 2 * L / 3]
    pts = [(x, .12 * math.sin(x * 2.2 / L * 3), H / 2 * (1 - x / L)) for x in xs]
    uvp = lambda p: (.5 + p[0] / L * .5, .5 + p[2] / H)  # noqa: E731
    for (x0, y0, h0), (x1, y1, h1) in zip(pts, pts[1:]):
        q = [(x0, y0, -h0), (x1, y1, -h1), (x1, y1, h1), (x0, y0, h0)]
        m.quad(*q, T, uv=[uvp(p) for p in q])
    x0, y0, h0 = pts[-1]
    tri = [(x0, y0, -h0), (L, 0, 0), (x0, y0, h0)]
    m.face([m.pt(p) for p in tri], T, uv=[uvp(p) for p in tri])
    return m


# ---------------------------------------------------------------- pièces uniques

def escalier(m, x0, x1, y_haut, z_haut, n, palier_y=None, fond=-1.0):
    """Escalier droit descendant vers −Y depuis (y_haut, z_haut), n marches ; palier jusqu'à palier_y."""
    y_bas, z_bas = y_haut - n * GIRON, z_haut - n * MARCHE
    prof = [(y_bas, fond), (y_bas, z_bas)]
    for i in range(n):
        y, z = y_bas + i * GIRON, z_bas + (i + 1) * MARCHE
        prof += [(y, z), (y + GIRON, z)]
    if palier_y is not None:
        prof.append((palier_y, z_haut))
    prof.append((prof[-1][0], fond))
    g = [m.pt((x0, y, z)) for y, z in prof]
    d = [m.pt((x1, y, z)) for y, z in prof]
    m.face(g, P)
    m.face(d[::-1], P)
    for i in range(len(prof) - 1):
        m.face([g[i], d[i], d[i + 1], g[i + 1]], P, NEIGE_NON)
    return y_bas, z_bas


def muret(m, x0, x1, y_bas, z_bas, y_haut, z_haut, y_fin, h=1.1, fond=-1.0):
    """Muret d'échiffre : chaperon parallèle à la pente, puis horizontal jusqu'à y_fin."""
    prof = [(y_bas, fond), (y_fin, fond), (y_fin, z_haut + h), (y_haut, z_haut + h), (y_bas, z_bas + h)]
    g = [m.pt((x0, y, z)) for y, z in prof]
    d = [m.pt((x1, y, z)) for y, z in prof]
    m.face(g[::-1], P)
    m.face(d, P)
    for i in range(len(prof)):
        j = (i + 1) % len(prof)
        m.face([g[i], g[j], d[j], d[i]], P)


def p_soubassement():
    """Soubassement octogonal en talus (12°) de −30 m à 0, sol de la cour intérieure."""
    m = M()
    R = lambda a: a / math.cos(math.pi / 8)  # noqa: E731
    a0 = math.radians(-67.5)
    profil(m, 0, 0, [(R(SOUB + TB), FOND), (R(SOUB + 3 * math.tan(TALUS)), -3), (R(SOUB), 0)], 8, a0, P, lisse=False)
    m.face(anneau(m, 0, 0, R(SOUB), 0, 8, a0), P, NEIGE_NON)
    m.face(anneau(m, 0, 0, R(APOTHEME - EP_MUR / 2), COUR, 8, a0), P, NEIGE_NON)
    return m


def p_portail():
    """Frontispice du portail : grand arc brisé à trois voussures, larmier, vantaux de bois ferré, linteau et
    étoile sculptée au tympan, merlons ; escalier d'honneur, murets à piles, socles des gardiens."""
    m = M()
    fa, fr, W = FACADE_AV, FRONT, 7.5
    hs = PORTAIL_H - .866 * PORTAIL_L
    boite(m, -W, W, fr, fa + .2, 0, 19.4, P, sans=("yp",))
    boite(m, -W - .3, W + .3, fr - .3, fa + .2, 19.4, 20.2, P, sans=("yp",))
    for x in (-6.2, -3.1, 0, 3.1, 6.2):
        boite(m, x - .8, x + .8, fr - .3, fr + .3, 20.2, 21.6, P, sans=("bas",))
    prev = fr
    for k in range(3):                       # voussures : la plus large avance le plus
        w = PORTAIL_L + .9 * k
        yav = fr - .25 * (k + 1)
        cadre(m, ogive(w, hs, 5, .45, COUR), ogive(w, hs, 5, 0, COUR), yav, fr, P, fond=prev)
        prev = yav
    w = PORTAIL_L + 2.7                      # larmier
    cadre(m, ogive(w, hs, 5, .25, COUR), ogive(w, hs, 5, 0, COUR), fr - .95, fr, P, fond=fr - .75)
    porte = [(-PORTE_L / 2, COUR), (PORTE_L / 2, COUR), (PORTE_L / 2, COUR + PORTE_H), (-PORTE_L / 2, COUR + PORTE_H)]
    uvp = lambda x, z: ((x + PORTE_L / 2) / PORTE_L * .75, (z - COUR) / PORTE_H)  # noqa: E731
    plaque_xz(m, porte, fr - .03, B, uv=[uvp(x, z) for x, z in porte])
    boite(m, -2.9, 2.9, fr - .3, fr, COUR + PORTE_H, COUR + PORTE_H + .7, P)        # linteau
    et = []
    for k in range(16):                      # étoile à huit branches sculptée au tympan
        a = math.pi / 2 + k * math.pi / 8
        rr = .75 if k % 2 == 0 else .3
        et.append((rr * math.cos(a), COUR + PORTE_H + 1.9 + rr * math.sin(a)))
    av = [m.pt((x, fr - .14, z)) for x, z in et]
    ar = [m.pt((x, fr, z)) for x, z in et]
    m.face(av, P)
    for i in range(16):
        j = (i + 1) % 16
        m.face([ar[i], ar[j], av[j], av[i]], P)
    ycour = -(APOTHEME - EP_MUR / 2) + .03  # vantaux vus de la cour (tournés vers +Y)
    pc = porte[::-1]
    m.face([m.pt((x, ycour, z)) for x, z in pc], B, uv=[uvp(-x, z) for x, z in pc])
    yb, zb = escalier(m, -ESC_L / 2, ESC_L / 2, PALIER, COUR, 16, palier_y=fr - .9)
    for s in (-1, 1):
        x0, x1 = sorted((s * ESC_L / 2, s * (ESC_L / 2 + .8)))
        muret(m, x0, x1, yb + 1.2, zb, PALIER, COUR, fr - .9)
        boite(m, x0 - .2, x1 + .2, yb, yb + 1.2, -1, 2.2, P)                    # pile basse
        boite(m, x0 - .2, x1 + .2, PALIER - 1.2, PALIER, -1, COUR + 1.6, P)   # pile du palier
        boite(m, s * 7.6 - .8, s * 7.6 + .8, yb + .2, yb + 1.8, -1, 2.0, P)   # socle de gardien
    return m, yb


def p_logis():
    """Socle et son escalier de 50 marches, logis gothique, corniche, toit en pavillon, porte."""
    m = M()
    zs = [0, 2.5, COUR, COUR + 2.5, SOCLE]
    xs, ys = [-SOCLE_X, -11, 0, 11, SOCLE_X], [SOCLE_Y0, 0, SOCLE_Y1]
    for z0, z1 in zip(zs, zs[1:]):
        for a, b in zip(xs, xs[1:]):
            m.quad((a, SOCLE_Y0, z0), (b, SOCLE_Y0, z0), (b, SOCLE_Y0, z1), (a, SOCLE_Y0, z1))
            m.quad((b, SOCLE_Y1, z0), (a, SOCLE_Y1, z0), (a, SOCLE_Y1, z1), (b, SOCLE_Y1, z1))
        for a, b in zip(ys, ys[1:]):
            m.quad((SOCLE_X, a, z0), (SOCLE_X, b, z0), (SOCLE_X, b, z1), (SOCLE_X, a, z1))
            m.quad((-SOCLE_X, b, z0), (-SOCLE_X, a, z0), (-SOCLE_X, a, z1), (-SOCLE_X, b, z1))
    m.quad((-SOCLE_X, SOCLE_Y0, SOCLE), (SOCLE_X, SOCLE_Y0, SOCLE), (SOCLE_X, SOCLE_Y1, SOCLE), (-SOCLE_X, SOCLE_Y1, SOCLE), P, NEIGE_NON)
    e, hp = .5, 1.1                          # parapet du socle, ouvert devant l'escalier
    for x0, x1 in ((-SOCLE_X, -ESC_L / 2 - .8), (ESC_L / 2 + .8, SOCLE_X)):
        boite(m, x0, x1, SOCLE_Y0, SOCLE_Y0 + e, SOCLE, SOCLE + hp, P, sans=("bas",))
    boite(m, -SOCLE_X, SOCLE_X, SOCLE_Y1 - e, SOCLE_Y1, SOCLE, SOCLE + hp, P, sans=("bas",))
    for s in (-1, 1):
        x0, x1 = sorted((s * SOCLE_X, s * (SOCLE_X - e)))
        boite(m, x0, x1, SOCLE_Y0 + e, SOCLE_Y1 - e, SOCLE, SOCLE + hp, P, sans=("bas",))
    yb, zb = escalier(m, -ESC_L / 2, ESC_L / 2, SOCLE_Y0, SOCLE, 50, fond=COUR - .5)
    for s in (-1, 1):
        x0, x1 = sorted((s * ESC_L / 2, s * (ESC_L / 2 + .8)))
        muret(m, x0, x1, yb + 1.0, zb, SOCLE_Y0, SOCLE, SOCLE_Y0 + .5, fond=COUR - .5)
        boite(m, x0 - .2, x1 + .2, yb, yb + 1.0, COUR - .5, COUR + 2.0, P)
    X, Y0, Y1 = LOGIS_X, LOGIS_Y0, LOGIS_Y1
    cotes4 = [((-X, Y0), (X, Y0), (0, -1)), ((X, Y0), (X, Y1), (1, 0)), ((X, Y1), (-X, Y1), (0, 1)), ((-X, Y1), (-X, Y0), (-1, 0))]
    zl = [SOCLE, SOCLE + 2.5, SOCLE + 11, LOGIS_H]
    for (ax, ay), (bx, by), _ in cotes4:
        for z0, z1 in zip(zl, zl[1:]):
            m.quad((ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1))
    c = .5                                   # corniche moulurée
    for (ax, ay), (bx, by), (nx, ny) in cotes4:
        tx, ty = (bx - ax) / math.hypot(bx - ax, by - ay), (by - ay) / math.hypot(bx - ax, by - ay)
        prev = None
        for d, z in [(0, LOGIS_H - .7), (c * .4, LOGIS_H - .7), (c, LOGIS_H - .2), (c, LOGIS_H + .4)]:
            ring = [m.pt((ax - tx * c + nx * d, ay - ty * c + ny * d, z)), m.pt((bx + tx * c + nx * d, by + ty * c + ny * d, z))]
            if prev:
                m.face([prev[0], prev[1], ring[1], ring[0]], P)
            prev = ring
    o, z0, z1 = .8, LOGIS_H + .4, LOGIS_TOIT  # toit en pavillon, faîtage court le long de X
    bx0, bx1, by0, by1 = -X - o, X + o, Y0 - o, Y1 + o
    yc, demi = (by0 + by1) / 2, (by1 - by0) / 2
    f0, f1 = bx0 + demi, bx1 - demi
    base = [(bx0, by0), (bx1, by0), (bx1, by1), (bx0, by1)]
    som = [(f0, yc), (f1, yc), (f1, yc), (f0, yc)]
    t = .8                                   # rangée à 80 % de la hauteur, pour le givre du faîte
    mid = [(b[0] + (s[0] - b[0]) * t, b[1] + (s[1] - b[1]) * t) for b, s in zip(base, som)]
    zm = z0 + (z1 - z0) * t
    for i in range(4):
        j = (i + 1) % 4
        m.quad((*base[i], z0), (*base[j], z0), (*mid[j], zm), (*mid[i], zm), A)
        if i % 2 == 0:
            m.quad((*mid[i], zm), (*mid[j], zm), (*som[j], z1), (*som[i], z1), A)
        else:
            m.face([m.pt((*mid[i], zm)), m.pt((*mid[j], zm)), m.pt((*som[j], z1))], A)
    m.quad((bx1, by0, z0), (bx0, by0, z0), (-X - c, Y0 - c, z0), (X + c, Y0 - c, z0), P)   # sous-face du débord
    m.quad((bx1, by1, z0), (bx1, by0, z0), (X + c, Y0 - c, z0), (X + c, Y1 + c, z0), P)
    m.quad((bx0, by1, z0), (bx1, by1, z0), (X + c, Y1 + c, z0), (-X - c, Y1 + c, z0), P)
    m.quad((bx0, by0, z0), (bx0, by1, z0), (-X - c, Y1 + c, z0), (-X - c, Y0 - c, z0), P)
    pt = ogive(3.0, 2.8, 4, 0, SOCLE)        # porte du logis
    cadre(m, ogive(3.0, 2.8, 4, .45, SOCLE), pt, Y0 - .3, Y0 + .1, P, fond=Y0 - .05)
    plaque_xz(m, pt, Y0 - .06, B, uv=[((x + 1.5) / 3 * .75, (z - SOCLE) / 5.4) for x, z in pt])
    return m


def galerie(m, cx, cy, r, z, n, a0):
    """Galerie en encorbellement : consoles, plancher débordant, balustrade (balustres et main courante)."""
    for i in range(n):
        t = a0 + 2 * math.pi * (i + .5) / n
        c, s, w = math.cos(t), math.sin(t), .22
        q = lambda rr, zz, k: (cx + rr * c - k * w * s, cy + rr * s + k * w * c, zz)  # noqa: E731
        b0, b1, f0, f1 = q(r - .05, z - 1.6, -1), q(r - .05, z - 1.6, 1), q(r + .25, z - 1.6, -1), q(r + .25, z - 1.6, 1)
        t0, t1 = q(r + 1.3, z - .3, -1), q(r + 1.3, z - .3, 1)
        k0, k1 = q(r - .05, z - .3, -1), q(r - .05, z - .3, 1)
        m.quad(b0, f0, t0, k0, P)
        m.quad(k1, t1, f1, b1, P)
        m.quad(f0, f1, t1, t0, P)
        m.quad(b0, b1, f1, f0, P)
    R = r + 1.4
    profil(m, cx, cy, [(r, z - .3), (R, z - .3), (R, z), (r, z)], n, a0, P, lisse=False)
    for i in range(n):
        t = a0 + 2 * math.pi * i / n
        px, py = cx + (R - .2) * math.cos(t), cy + (R - .2) * math.sin(t)
        boite(m, px - .1, px + .1, py - .1, py + .1, z, z + .95, P, sans=("bas", "haut"))
    rings = [anneau(m, cx, cy, rr, zz, n, a0) for rr, zz in ((R, z + .95), (R, z + 1.12), (R - .35, z + 1.12), (R - .35, z + .95))]
    for k in range(4):
        relie(m, rings[k], rings[(k + 1) % 4], P, lisse=False)


def p_grande_tour():
    """Grande tour : trois étages cylindriques qui rétrécissent, cordons, galeries à balustrade, tambour."""
    m = M()
    for k, (r, z0, z1) in enumerate(ETAGES):
        n = 32 if k == 0 else 24
        a0 = math.radians(-90 + 180 / n)
        zc = (z0 + z1) / 2 if k else (LOGIS_TOIT + z1) / 2
        zs = [z0, zc, z1] if k else [z0, LOGIS_TOIT - 6, zc, z1]
        profil(m, GT_X, GT_Y, [(r, z) for z in zs], n, a0, P)
        profil(m, GT_X, GT_Y, [(r, zc), (r + .2, zc), (r + .2, zc + .35), (r, zc + .35)], n, a0, P, lisse=False)
        galerie(m, GT_X, GT_Y, r, z1, n, a0)
    profil(m, GT_X, GT_Y, [(4.2, ETAGES[-1][2]), (4.2, FLECHE_BAS)], 16, 0, P)
    return m


def p_fleche():
    """Flèche d'ardoise très effilée (3,6 fois son diamètre), deux bagues, épi doré, hampe jusqu'à 170 m."""
    m, n = M(), 16
    za = FLECHE_HAUT
    R0, z0 = 4.5, FLECHE_BAS + 1.2
    rz = lambda z: R0 * (za - z) / (za - z0)  # noqa: E731
    pr = [(4.2, FLECHE_BAS), (FLECHE_R + .3, FLECHE_BAS), (R0, z0)]
    for zb in (140.0, 152.0):
        pr += [(rz(zb), zb), (rz(zb) + .22, zb), (rz(zb + .5) + .22, zb + .5), (rz(zb + .5), zb + .5)]
    pr += [(rz(159), 159), (0, za)]
    profil(m, GT_X, GT_Y, pr, n, 0, mats=[P] + [A] * (len(pr) - 2))
    e, s = m_epi(za), (POINTE - za) / 4.1
    e.v = [(x * s, y * s, za + (z - za) * s) for x, y, z in e.v]
    m.ajoute(e, GT_X, GT_Y)
    return m


# ---------------------------------------------------------------- collisions

def _col(o, nom, forme):
    o.name = "COL_" + nom
    for c in o.users_collection:
        c.objects.unlink(o)
    COLL["COL"].objects.link(o)
    o.display_type, o.hide_render = "WIRE", True
    o["forme"] = forme


def col_boite(nom, cx, cy, cz, lx, ly, lz, rot=0.0, pente=0.0):
    """Boîte de collision : centre, dimensions, rotation Z (degrés), inclinaison autour de X pour les rampes."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, cz), rotation=(math.radians(pente), 0, math.radians(rot)))
    o = bpy.context.active_object
    o.scale = (lx, ly, lz)
    _col(o, nom, "boite")


def col_cyl(nom, cx, cy, z0, r, h):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=r, depth=h, location=(cx, cy, z0 + h / 2))
    _col(bpy.context.active_object, nom, "cylindre")


# ---------------------------------------------------------------- assemblage complet

def construit():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    materiaux()
    collection("CHA_assemblage")
    collection("COL")

    module("baie_tour", m_baie(.8, 1.7, n=3))
    module("baie_gt", m_baie(1.3, 3.0))
    module("baie_logis", m_baie(2.4, 4.0, meneau=True))
    module("archere", m_archere())
    module("pinacle", m_pinacle(), biseau=True)
    module("courtine", m_courtine(), biseau=True)
    module("courtine_portail", m_courtine(avant=True), biseau=True)
    ech, za_ech = m_echauguette()
    module("echauguette", ech)
    tl, za_tl = m_tourelle(TOURELLE_R, SOCLE, TOURELLE_H)
    module("tourelle", tl)
    module("clocheton", m_clocheton())
    module("lucarne", m_lucarne(), biseau=True)
    module("statue", m_statue())
    module("banniere", m_banniere())
    module("fanion", m_fanion())
    module("grand_fanion", m_fanion(7.0, 2.6))

    unique("soubassement", p_soubassement(), "CHA_soubassement")

    # tours d'angle (les paires symétriques partagent leur maillage)
    za_tours = {}
    for k, (ang, (r, h)) in enumerate(zip(ANGLES_TOURS, TOURS)):
        cle = f"tour_{r:.1f}_{h:.0f}"
        if cle not in MODULES:
            mt, za_tours[cle] = m_tour(r, h)
            module(cle, mt)
        za = za_tours[cle]
        cx, cy = RAYON_ANGLE * math.cos(math.radians(ang)), RAYON_ANGLE * math.sin(math.radians(ang))
        rot, g = ang + 90, f"CHA_tour_{k + 1:02d}"
        pose(cle, g, cx, cy, 0, rot, cyl=(cx, cy, r), toit=(cx, cy, h + 3.3, za))
        rf = r * math.cos(math.pi / SEG_TOUR)
        for a_loc, z, mod in ((-60, h * .55, "baie_tour"), (-120, h * .55, "baie_tour"), (-60, h * .8, "baie_tour"), (-120, h * .8, "baie_tour"),
                              (90, h * .62, "baie_tour"), (-30, 10, "archere"), (-150, 10, "archere"), (-90, 8, "archere"),
                              (-30, h * .4, "archere"), (-150, h * .4, "archere")):
            a = math.radians(a_loc)
            x, y = sur_facade(cx, cy, rot, rf * math.cos(a), rf * math.sin(a))
            pose(mod, g, x, y, z, rot + a_loc + 90, cyl=(cx, cy, r))
        x, y = sur_facade(cx, cy, rot, 0, -(rf + .14))
        pose("banniere", "CHA_bannieres", x, y, h - .35, rot)
        pose("fanion", "CHA_fanions", cx, cy, za + 2.9)
        col_cyl(f"tour_{k + 1:02d}", cx, cy, 0, r + .3, h + 3.3)

    # courtines : le côté j est centré à −90 + 45 j degrés (j = 0 : le portail)
    for j in range(8):
        psi = -90 + 45 * j
        cx, cy = APOTHEME * math.cos(math.radians(psi)), APOTHEME * math.sin(math.radians(psi))
        rot = psi + 90
        pose("courtine_portail" if j == 0 else "courtine", "CHA_enceinte", cx, cy, 0, rot)
        col_boite(f"courtine_{j}", cx, cy, (H_MUR + 1.2) / 2, COTE, EP_MUR + .8, H_MUR + 1.2, rot)
        if j:
            for lx in (-2.5, 2.5):
                x, y = sur_facade(cx, cy, rot, lx, -EP_MUR / 2)
                pose("archere", "CHA_enceinte", x, y, 7, rot)
            x, y = sur_facade(cx, cy, rot, 0, -EP_MUR / 2 - 1.8)
            pose("echauguette", "CHA_enceinte", x, y, 15, rot, toit=(x, y, 19.6, 15 + za_ech))
            pose("fanion", "CHA_fanions", x, y, 15 + za_ech + 1.6, echelle=.7)
        if j in (1, 7):
            for lx in (-7.8, 7.8):
                x, y = sur_facade(cx, cy, rot, lx, -EP_MUR / 2 - .12)
                pose("banniere", "CHA_bannieres", x, y, 13.6, rot)

    # portail, escalier d'honneur, gardiens, pinacles, bannières
    mp, yb = p_portail()
    unique("portail", mp, "CHA_portail", biseau=True)
    for s in (-1, 1):
        pose("statue", "CHA_portail", s * 7.6, yb + 1.0, 2.0, 0, echelle=1.05)
        pose("pinacle", "CHA_portail", s * (ESC_L / 2 + .4), yb + .6, 2.2, 0, echelle=.8)
        pose("pinacle", "CHA_portail", s * (ESC_L / 2 + .4), PALIER - .6, COUR + 1.6, 0, echelle=.8)
        pose("pinacle", "CHA_portail", s * 7.4, FRONT - .1, 20.2, 0, echelle=1.6)
        pose("banniere", "CHA_bannieres", s * 5.9, FRONT - .32, 18.9, 0, echelle=.95)
    col_boite("frontispice", 0, (FRONT + FACADE_AV) / 2, 10.1, 15, 1.4, 20.2)
    col_boite("escalier_honneur", 0, PALIER - 8 * GIRON, COUR / 2 - .25, ESC_L, math.hypot(16 * GIRON, 16 * MARCHE), .5, 0,
              math.degrees(math.atan2(MARCHE, GIRON)))
    col_boite("palier", 0, (PALIER + FRONT - .9) / 2, COUR / 2, ESC_L, FRONT - .9 - PALIER, COUR)

    # logis, socle, tourelles, lucarnes, échauguettes du socle, baies
    unique("logis", p_logis(), "CHA_logis", biseau=True, toit=(0.0, 3.0, LOGIS_H + .4, LOGIS_TOIT))
    for sx in (-1, 1):
        for y in (LOGIS_Y0, LOGIS_Y1):
            pose("tourelle", "CHA_logis", sx * LOGIS_X, y, 0, 0, cyl=(sx * LOGIS_X, y, TOURELLE_R), toit=(sx * LOGIS_X, y, TOURELLE_H + 2.3, za_tl))
            pose("fanion", "CHA_fanions", sx * LOGIS_X, y, za_tl + 2.4, echelle=.8)
            col_cyl(f"tourelle_{'g' if sx < 0 else 'd'}_{'av' if y < 0 else 'ar'}", sx * LOGIS_X, y, SOCLE, TOURELLE_R + .2, TOURELLE_H - SOCLE)
        for y in (SOCLE_Y0, SOCLE_Y1):
            x, yy = sx * (SOCLE_X + .3), y + (-.3 if y < 0 else .3)
            pose("echauguette", "CHA_logis", x, yy, SOCLE + .4, 0, toit=(x, yy, SOCLE + 5.0, SOCLE + .4 + za_ech))
            pose("fanion", "CHA_fanions", x, yy, SOCLE + .4 + za_ech + 1.6, echelle=.7)
    for x, y, rot in ((-8, LOGIS_Y0 - .3, 0), (8, LOGIS_Y0 - .3, 0), (-8, LOGIS_Y1 + .3, 180), (8, LOGIS_Y1 + .3, 180),
                      (LOGIS_X + .3, 3.0, 90), (-LOGIS_X - .3, 3.0, -90)):
        pose("lucarne", "CHA_logis", x, y, LOGIS_H + .4, rot)
    for nx, ny, rot, places in ((0, LOGIS_Y0, 0, [(-11, 0), (-5, 0), (5, 0), (11, 0), (-11, 1), (-5, 1), (0, 1), (5, 1), (11, 1)]),
                                (0, LOGIS_Y1, 180, [(x, k) for x in (-11, -5, 0, 5, 11) for k in (0, 1)]),
                                (LOGIS_X, 0, 90, [(y, k) for y in (-3, 3, 9) for k in (0, 1)]),
                                (-LOGIS_X, 0, -90, [(y, k) for y in (-3, 3, 9) for k in (0, 1)])):
        for u, k in places:
            z = SOCLE + 2.6 + k * 9.5
            pose("baie_logis", "CHA_logis", *((u, ny) if rot in (0, 180) else (nx, u)), z, rot)
    col_boite("socle", 0, (SOCLE_Y0 + SOCLE_Y1) / 2, SOCLE / 2, 2 * SOCLE_X, SOCLE_Y1 - SOCLE_Y0, SOCLE)
    col_boite("escalier_socle", 0, SOCLE_Y0 - 25 * GIRON, (COUR + SOCLE) / 2 - .25, ESC_L, math.hypot(50 * GIRON, 50 * MARCHE), .5, 0,
              math.degrees(math.atan2(MARCHE, GIRON)))
    col_boite("logis", 0, (LOGIS_Y0 + LOGIS_Y1) / 2, (SOCLE + LOGIS_H) / 2, 2 * LOGIS_X, LOGIS_Y1 - LOGIS_Y0, LOGIS_H - SOCLE)
    col_cyl("cour", 0, 0, 0, APOTHEME - EP_MUR / 2, COUR)

    # grande tour, flèche
    unique("grande_tour", p_grande_tour(), "CHA_grande_tour", cyl=(GT_X, GT_Y, ETAGES[0][0]))
    for k, (r, z0, z1) in enumerate(ETAGES):
        n = 32 if k == 0 else 24
        rf = r * math.cos(math.pi / n)
        angles = [-90 + 45 * i for i in range(8)] if k < 2 else [-90 + 60 * i for i in range(6)]
        hauteurs = [LOGIS_TOIT + 4, LOGIS_TOIT + 15] if k == 0 else [z0 + 8] if k == 1 else [z0 + 5]
        for a in angles:
            for z in hauteurs:
                pose("baie_gt", "CHA_grande_tour", GT_X + rf * math.cos(math.radians(a)), GT_Y + rf * math.sin(math.radians(a)), z, a + 90,
                     cyl=(GT_X, GT_Y, r), echelle=1.0 if k < 2 else .8)
        if k < 2:
            for i in range(8):
                a = math.radians(-90 + 22.5 + 45 * i)
                pose("pinacle", "CHA_grande_tour", GT_X + (r + 1.2) * math.cos(a), GT_Y + (r + 1.2) * math.sin(a), z1, 0, echelle=1.5 if k == 0 else 1.1)
    for i in range(4):
        a = math.radians(45 + 90 * i)
        pose("clocheton", "CHA_fleche", GT_X + 5.4 * math.cos(a), GT_Y + 5.4 * math.sin(a), ETAGES[-1][2], 0,
             toit=(GT_X + 5.4 * math.cos(a), GT_Y + 5.4 * math.sin(a), ETAGES[-1][2] + 4.1, ETAGES[-1][2] + 8.5))
    unique("fleche", p_fleche(), "CHA_fleche", toit=(GT_X, GT_Y, FLECHE_BAS, FLECHE_HAUT))
    pose("grand_fanion", "CHA_fanions", GT_X, GT_Y, POINTE - 1.4)
    col_cyl("grande_tour", GT_X, GT_Y, SOCLE, ETAGES[0][0], LOGIS_TOIT - SOCLE)

    sc = bpy.context.scene
    sc.unit_settings.system, sc.unit_settings.scale_length = "METRIC", 1.0
    os.makedirs(DOSSIER, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(DOSSIER, "chateau.blend"))
    print("CONSTRUIT", len(COLL["CHA_assemblage"].objects), "poses,", len(MODULES), "maillages,", len(COLL["COL"].objects), "collisions")


if __name__ == "__main__":
    construit()
