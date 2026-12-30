"""Matières propres à la taverne (25/12/2026), avec les nœuds du bar (matieres.py) : cuir rouge, cire, terre cuite, fer bleuté, étoffe brodée,
verre ambré et flamme. Longueurs en mètres ; aucune photo."""
import bpy
import numpy as np

import embleme
import matieres as M
from matieres import occlusion, vecteur
from noeuds import V, Atelier, hypot, lineaire

# le bois de l'image : brun roux, plus chaud que le chêne du bar
M.TEINTES["roux"] = ("a8683f", "7b452a", "4c2719", "22110b", "c98a57")
M.TEINTES["douelle"] = ("93583a", "693a26", "432318", "1c0e0a", "b87c50")


def doux():
    """La cuisson du bar double les pentes (creux du bois) : étoffe, cire, cuir et terre n'en veulent pas."""
    return 0.5 if M.JEU[0] else 1.0


def cuir(couleur="9c2a20", creux_="4a100e", use="cf6a48"):
    """Cuir rembourré : grain en écailles, plis, dos poli par l'usage, teinte partie sur les arêtes."""
    A = Atelier("cuir")
    X, Y, Z = A.position()
    onde = A.bruit(X * 60.0, Y * 60.0, Z * 60.0, 2.0)
    ecaille = A.cellules(X * 420.0 + onde, Y * 420.0, Z * 420.0 + onde, bord=True).pas(0.0, 0.16)
    pli = (A.bruit(X * 11.0, Y * 11.0, Z * 30.0, 1.0, 0.4) - 0.5).abs().pas(0.034, 0.0) * A.bruit(X * 9.0, Y * 9.0, Z * 9.0, 1.0).pas(0.50, 0.66) * 0.45
    tache = A.bruit(X * 14.0, Y * 14.0, Z * 14.0, 4.0, 0.6)
    fin = A.bruit(X * 170.0, Y * 170.0, Z * 170.0, 3.0, 0.6)
    arete = (1.0 - occlusion(A, 0.010, True)).pas(0.30, 0.72)
    creux = (1.0 - occlusion(A, 0.018)).pas(0.20, 0.75)
    frotte = (arete * 0.9 + tache.pas(0.56, 0.74) * 0.38).borne() * (0.55 + fin * 0.7)
    c = A.melange(couleur, creux_, (tache.pas(0.62, 0.30) * 0.45 + (1.0 - ecaille) * 0.42).borne())
    c = A.melange(c, use, (frotte * 0.62).borne())
    c = A.melange(c, creux_, (creux * 0.85 + pli * 0.7).borne())
    h = (ecaille * 0.00022 + fin * 0.00010 - pli * 0.0011 + tache * 0.0008) * doux()
    return A.finir(c, (0.50 - frotte * 0.12 + (1.0 - ecaille) * 0.14 + creux * 0.2 + (fin - 0.5) * 0.14).max(0.28).min(0.9), 0.0, h)


def fer_bleu(nom="fer_bleu", clair="737888", sombre="3c404c", rouille=0.30, metal=1.0, poli="b4b8c4"):
    """Cercles et cage : fer battu bleuté, plus clair que les ferrures du bar ; martelage large, arêtes polies, rouille aux joints."""
    A = Atelier(nom)
    X, Y, Z = A.position()
    onde = A.bruit(X * 30.0, Y * 30.0, Z * 30.0, 2.0)
    coup = A.cellules(X * 74.0 + onde, Y * 74.0, Z * 74.0 + onde, 0.12)
    grain = A.bruit(X * 700.0, Y * 700.0, Z * 700.0, 4.0, 0.65)
    tache = A.bruit(X * 28.0, Y * 28.0, Z * 28.0, 5.0, 0.65)
    raye = (A.bruit(X * 40.0, Y * 40.0, Z * 640.0, 2.0) - 0.5).abs().pas(0.05, 0.0) * tache.pas(0.45, 0.6)
    arete = (1.0 - occlusion(A, 0.005, True)).pas(0.35, 0.78)
    creux = (1.0 - occlusion(A, 0.016)).pas(0.22, 0.8)
    roux = ((tache.pas(0.56, 0.72) * 0.55 + creux * 0.75) * rouille).borne()
    c = A.melange(clair, sombre, (coup.pas(0.12, 0.7) * 0.32 + (tache - 0.36) * 0.8).borne())
    c = A.melange(c, poli, (arete * 0.62 + raye * 0.25).borne())
    c = A.melange(c, "6a3a20", roux)
    c = A.melange(c, "1d1c20", creux * 0.55)
    return A.finir(c, (0.42 + (grain - 0.5) * 0.18 + roux * 0.4 + creux * 0.15 + (tache - 0.5) * 0.2 - arete * 0.12).max(0.24).min(0.92), (1.0 - roux * 0.9) * metal,
                   0.0 - coup * 0.0007 + grain * 0.00006)


def laiton():
    return M.metal("clou_laiton", "c39a52", "6b4a22", 0.34, 0.45)


def cire(H=0.09):
    """Cire d'abeille : plus claire et comme éclairée du dedans près de la flamme, coulures, poussière au pied."""
    A = Atelier("cire")
    X, Y, Z = A.position()
    x, y, z = vecteur(A, "local")
    nappe = A.bruit(X * 45.0, Y * 45.0, Z * 22.0, 3.0, 0.55)
    fin = A.bruit(X * 260.0, Y * 260.0, Z * 120.0, 3.0, 0.6)
    creux = (1.0 - occlusion(A, 0.012)).pas(0.2, 0.8)
    haut = z.pas(-0.045, 0.0)
    c = A.melange("e6c690", "f8e6bd", (haut * 0.8 + (nappe - 0.5) * 0.9).borne())
    c = A.melange(c, "b98a50", (creux * 0.55 * z.pas(0.0, -0.05) + (1.0 - nappe).pas(0.60, 0.75) * 0.25).borne())
    m = A.finir(c, 0.42 + (fin - 0.5) * 0.18 - haut * 0.08, 0.0, (nappe * 0.0016 + fin * 0.00012) * doux())
    p = A.t.nodes["surface"]
    p.inputs["Subsurface Weight"].default_value = 0.85
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.55, 0.22)
    p.inputs["Subsurface Scale"].default_value = 0.014
    return m


def meche():
    A = Atelier("meche")
    X, Y, Z = A.position()
    return A.finir(A.melange("1a100c", "4a2a18", A.bruit(X * 900.0, Y * 900.0, Z * 500.0, 2.0)), 0.95, 0.0, 0.0)


def terre(clair="c07a48", sombre="8d4c2c"):
    """Terre cuite tournée : traces de doigts en anneaux, cuisson inégale, éclats au bord."""
    A = Atelier("terre")
    X, Y, Z = A.position()
    x, y, z = vecteur(A, "local")
    r = hypot(x, y)
    tour = A.bruit(r * 300.0 + z * 420.0, 1.0, 2.0, 2.0, 0.6)  # anneaux inégaux, à peine sensibles
    tache = A.bruit(X * 40.0, Y * 40.0, Z * 40.0, 4.0, 0.6)
    grain = A.bruit(X * 800.0, Y * 800.0, Z * 800.0, 3.0, 0.65)
    arete = (1.0 - occlusion(A, 0.004, True)).pas(0.35, 0.8)
    creux = (1.0 - occlusion(A, 0.014)).pas(0.2, 0.8)
    c = A.melange(clair, sombre, (tache.pas(0.35, 0.7) * 0.7 + (tour - 0.5) * 0.35 + (grain - 0.5) * 0.4).borne())
    c = A.melange(c, "d9a474", arete * 0.6)
    c = A.melange(c, "3e2216", creux * 0.6)
    return A.finir(c, (0.74 + (grain - 0.5) * 0.2 - arete * 0.1).borne(), 0.0, (tour * 0.00060 + grain * 0.00010) * doux())


# ---------------------------------------------------------------- étoffe
class Coupe:
    """Patron d'une bannière à plat : x en largeur, z vers le bas (négatif). cotes : largeur, bas des côtés, bas de la pointe."""

    def __init__(self, large, cote, pointe, blason, haut=0.12, dent=0.075, tombe=0.055):
        self.l, self.cote, self.pointe, self.haut, self.dent, self.tombe = large, cote, pointe, haut, dent, tombe
        self.blason = blason  # (hauteur du pied de l'emblème, hauteur de l'emblème)

    def bas(self, x):
        a, w = abs(x), self.l / 2
        if a > w - self.dent:  # petite dent : le bord descend vers l'intérieur puis remonte d'un coup
            return -self.cote - self.tombe * (w - a) / self.dent
        return -self.cote - (self.pointe - self.cote) * (1 - a / (w - self.dent))

    def bord(self):
        w, d = self.l / 2, self.l / 2 - self.dent
        droite = [(w, self.haut), (w, -self.cote), (d + 1e-4, -self.cote - self.tombe), (d - 1e-4, -self.cote)]
        return droite + [(0, -self.pointe)] + [(-x, z) for x, z in reversed(droite)]

    def liseret(self):
        w = self.l / 2
        return [(w, 9), (w, -self.cote), (0, -self.pointe), (-w, -self.cote), (-w, 9)]

    def image(self, nx=640):
        """Distances signées (rouge : emblème ; vert : bord ; bleu : liseré), 0,5 au trait, 1 à +12,5 cm."""
        x0, x1, z0, z1 = -self.l / 2, self.l / 2, -self.pointe, self.haut
        nz = round(nx * (z1 - z0) / (x1 - x0))
        X, Z = np.meshgrid(x0 + (np.arange(nx) + 0.5) / nx * (x1 - x0), z0 + (np.arange(nz) + 0.5) / nz * (z1 - z0))
        pied, h = self.blason
        P = np.ones((nz, nx, 4), np.float32)
        for k, d in enumerate((embleme.distance(X / h, (Z - pied) / h, embleme.contours()) * h, embleme.distance(X, Z, [self.bord()]), embleme.distance(X, Z, [self.liseret()]))):
            P[:, :, k] = np.clip(d * 4 + 0.5, 0, 1)
        im = bpy.data.images.new("patron", nx, nz, float_buffer=True, alpha=False)
        im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(P.ravel())
        im.pack()
        return im, (x0, x1, z0, z1)


def etoffe(coupe, fond="9c1b24", ombre="5a0f16", clair="b52f30", fil="e2b77c", nom="etoffe"):
    """Laine tissée : trame visible, liseré et emblème brodés en relief, ourlet cousu, couleur passée au soleil sur le bas."""
    A = Atelier(nom)
    x, y, z = vecteur(A, "local")
    im, (x0, x1, z0, z1) = coupe.image()
    t, s = A.noeud("ShaderNodeTexImage"), A.noeud("ShaderNodeSeparateColor")
    t.image, t.interpolation, t.extension = im, "Cubic", "EXTEND"
    A.t.links.new(A.point((x - x0) / (x1 - x0), (z - z0) / (z1 - z0), 0.0), t.inputs["Vector"])
    A.t.links.new(t.outputs[0], s.inputs[0])
    emb, bord, lis = [(V(A.t, o) - 0.5) * 0.25 for o in s.outputs[:3]]
    irr = A.bruit(x * 24.0, 1.0, z * 24.0, 3.0, 0.6) - 0.5
    trame = ((x * 1900.0 + irr * 3.0).sin() * (z * 1900.0 + irr * 3.0).sin() + 1.0) * 0.5
    fils = A.bruit(x * 420.0, 2.0, z * 22.0, 3.0, 0.6) * 0.5 + A.bruit(x * 22.0, 5.0, z * 420.0, 3.0, 0.6) * 0.5
    nappe = A.bruit(x * 5.0, 3.0, z * 3.2, 4.0, 0.6)
    # broderie : fil couché, bord en cordon
    dedans = (emb + irr * 0.0016).pas(-0.0008, 0.0012)
    cordon = (emb - 0.0045).abs().pas(0.0048, 0.0012)
    large = 0.0085
    ruban = ((lis - 0.052 + irr * 0.0016).abs() - large).pas(0.0012, -0.0008)
    ourlet = bord.pas(0.024, 0.021)
    couture = (bord - 0.0225).abs().pas(0.0022, 0.0006) * ((x + z) * 520.0).sin().pas(-0.2, 0.2)
    satin = ((x * 0.8 + z) * 1500.0 + irr * 4.0).sin() * 0.5 + 0.5
    brode = dedans.max(ruban)
    c = A.melange(fond, ombre, (nappe.pas(0.66, 0.30) * 0.26 + (fils - 0.5) * 1.1 + (1.0 - trame) * 0.18).borne())
    c = A.melange(c, clair, (nappe.pas(0.50, 0.78) * 0.22 + z.pas(z1 * 0.0 - 0.9, z0) * 0.30).borne())
    or_ = A.melange(fil, "a87843", ((satin - 0.4) * 0.45 + (nappe - 0.45) * 0.9 + (fils - 0.5) * 0.8).borne())
    c = A.melange(c, or_, brode * 0.96)
    c = A.melange(c, ombre, (ourlet * 0.22 + couture * 0.5 + (emb.abs().pas(0.0035, 0.0) * 0.45) * (1.0 - dedans)).borne())
    c = A.melange(c, "3a1c14", (bord.pas(0.012, 0.0) * nappe.pas(0.42, 0.62) * 0.5).borne())
    h = trame * 0.00028 + fils * 0.00050 + dedans * 0.0013 + cordon * 0.0009 + ruban * 0.0011 + satin * brode * 0.00025 + ourlet * 0.0010 - couture * 0.0008
    return A.finir(c, 0.88 - brode * 0.18 + (fils - 0.5) * 0.12, 0.0, h * doux())


# ---------------------------------------------------------------- lumière (rendus Blender ; dans le jeu : src/essais/bar/taverne.js)
def lumineux(A, couleur, force):
    e, s = A.noeud("ShaderNodeEmission"), A.noeud("ShaderNodeOutputMaterial")
    A.t.links.new(couleur, e.inputs["Color"])
    A.relie(force, e.inputs["Strength"])
    A.t.links.new(e.outputs[0], s.inputs["Surface"])
    return A.m


def verre_ambre(z0=-0.385, z1=-0.205, force=2.2):
    """Verre épais, éclairé du dedans : cœur presque blanc derrière la vitre, bords orangés, bulles et coulures."""
    A = Atelier("verre_ambre")
    X, Y, Z = A.position()
    g = A.noeud("ShaderNodeNewGeometry")
    p, i = A.noeud("ShaderNodeSeparateXYZ"), A.noeud("ShaderNodeSeparateXYZ")
    A.t.links.new(g.outputs["Position"], p.inputs[0])
    A.t.links.new(g.outputs["Incoming"], i.inputs[0])
    o = A.noeud("ShaderNodeObjectInfo")
    l = A.noeud("ShaderNodeSeparateXYZ")
    A.t.links.new(o.outputs["Location"], l.inputs[0])
    P = [V(A.t, k) for k in p.outputs]
    I = [V(A.t, k) for k in i.outputs]
    C = [V(A.t, k) for k in l.outputs]
    d = [P[0] - C[0], P[1] - C[1], P[2] - C[2] - (z0 + 0.075)]
    k = d[0] * I[0] + d[1] * I[1] + d[2] * I[2]
    q = [d[n] - I[n] * k for n in range(3)]
    coeur = (0.0 - (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] * 0.45) * 620.0).exp()
    trouble = A.bruit(X * 26.0, Y * 26.0, Z * 9.0, 3.0, 0.55)
    lueur = (coeur * 0.95 + (trouble - 0.5) * 0.35 + (Z).pas(z1, z0) * 0.12).borne()
    c = A.melange("e08a22", "fbbd4c", lueur.pas(0.0, 0.35))
    c = A.melange(c, "fff3bc", lueur.pas(0.30, 0.95))
    return lumineux(A, c, (lueur * 1.5 + 0.34) * force)


def flamme(force=5.0):
    A = Atelier("flamme")
    x, y, z = vecteur(A, "local")
    c = A.melange("ff7a16", "ffdc82", (z / 0.066).pas(0.98, 0.35))
    c = A.melange(c, "5a6cff", (z / 0.066).pas(0.10, 0.0) * 0.4)
    return lumineux(A, c, force)
