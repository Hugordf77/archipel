"""Château, étape 6 (Blender) : rendus de présentation.

Usage :
  Blender --background --factory-startup --python etape6.py -- [essai]
      réunit les 30 pièces « ensemble » de l'étape 4 avec les matières de l'étape 5, puis rend dans etape6/ :
      les quatre vues aux caméras calées de l'image (lumière dorée rasante, fond noir, 200 %), un trois-quarts en
      contre-plongée sous un ciel de couchant (comme reference/trois_quarts.png), une vue de nuit (vitraux allumés)
      et trois gros plans (portail, logis, sommet de la flèche). « essai » : la vue a seule, à 100 %, peu d'échantillons.
  La planche image | rendu est montée ensuite par planche6.py.
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import etape1 as E1  # noqa: E402
import etape3 as E3  # noqa: E402
import etape4 as E4  # noqa: E402

RACINE = E4.RACINE
SORTIE = os.path.join(RACINE, 'captures/blender/chateau/etape6')
# soleil bas à gauche, un peu devant, comme l'image : 13° au-dessus de l'horizon (lumière rasante, flancs droits
# des tours dans l'ombre)
SOLEIL = Vector((-.93, -.32, .22)).normalized()
GROS_PLANS = (
    ('gros_plan_portail.png', (0, -40, 14), (-.35, -1, .16), 70, 35, (1600, 1200)),
    ('gros_plan_logis.png', (0, 5, 80), (-.5, -1, .18), 95, 40, (1200, 1600)),
    ('gros_plan_fleche.png', (0, 5, 166), (-.55, -1, .1), 48, 45, (1000, 1500)),
)


def lumiere(sc, nuit=False):
    """Jour : soleil doré rasant, ciel lavande en lumière d'appoint, fond noir vu de la caméra.
    Nuit : lune froide, ciel bleu nuit très faible, vitraux trois fois plus forts."""
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    sol = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sc.collection.objects.link(sol)
    if nuit:
        sol.data.energy, sol.data.color, sol.data.angle = .25, (.55, .65, 1.0), math.radians(.5)
        d = Vector((.5, -.6, .55)).normalized()
    else:
        sol.data.energy, sol.data.color, sol.data.angle = 14.0, (1, .52, .22), math.radians(1.0)
        d = SOLEIL
    sol.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    nt = sc.world.node_tree
    fond_ = nt.nodes['Background']
    fond_.inputs['Color'].default_value = (.03, .04, .09, 1) if nuit else (.17, .17, .32, 1)
    fond_.inputs['Strength'].default_value = .5 if nuit else .45
    v = bpy.data.materials['CHA_verre'].node_tree
    b = [n for n in v.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    lien = b.inputs['Emission Strength'].links
    if lien:
        m = lien[0].from_node
        m.inputs['To Min'].default_value, m.inputs['To Max'].default_value = (5.0, 8.0) if nuit else (1.6, 2.6)


def fond(sc, noir):
    """Ce que voit la caméra : noir (planche de l'image) ou dégradé de couchant (trois-quarts)."""
    nt = sc.world.node_tree
    rampe = [n for n in nt.nodes if n.type == 'VALTORGB'][0]
    el = rampe.color_ramp.elements
    cols = ((0, 0, 0, 1),) * 3 if noir else ((.95, .55, .35, 1), (.42, .45, .78, 1), (.16, .3, .72, 1))
    for e, c in zip(sorted(el, key=lambda e: e.position), cols):
        e.color = c


def piton(col):
    """Sommet enneigé sous le château, pour la présentation seulement : cône de neige bosselé sous le talus (z = -10),
    plus large que l'emprise, qui descend hors du cadre comme le rocher de l'image."""
    lot = E4.T.Lot()
    n, k = 160, 14
    V, F = [], []
    for j in range(k + 1):
        t = j / k
        z = -10.05 - 190 * t ** 1.3
        for i in range(n):
            a = 2 * math.pi * i / n
            r0 = 80 + 110 * t
            bos = 1 + .12 * t * math.sin(5 * a + 3 * t) + .07 * math.sin(13 * a - 7 * t) * t
            V.append((r0 * bos * math.cos(a) * 1.0, r0 * bos * math.sin(a) * .8 + 5, z))
    for j in range(k):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            F += [[a, a + n, b + n], [a, b + n, b]]  # normales vers l'extérieur
    V.append((0, 5, -10.05))
    F += [[len(V) - 1, i, (i + 1) % n] for i in range(n)]
    lot.ajoute(np.array(V), np.array(F), E4.T.N, (0, 0, .5, 1))
    return E3.objet(col, 'piton', lot.maillage('CHA_presentation_piton'), E4.T.matieres())


def vues_calees(sc, pct, nom='rendu_%s.png', vues='abcd'):
    d = json.load(open(os.path.join(RACINE, 'captures/blender/chateau/etape1/calage.json')))
    for v in vues:
        sc.camera = E1.camera('camera_p_' + v, d['cameras'][v], E1.TAILLE[v])
        sc.render.resolution_x, sc.render.resolution_y = E1.TAILLE[v]
        sc.render.resolution_percentage = pct
        sc.render.film_transparent = False
        sc.render.filepath = os.path.join(SORTIE, nom % v)
        bpy.ops.render.render(write_still=True)


def main():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    essai = 'essai' in a
    os.makedirs(SORTIE, exist_ok=True)
    t0 = time.time()
    E4.vider()
    sc, cam = E3.scene()
    col, _ = E4.charge()
    piton(col)
    sc.cycles.samples = 48 if essai else 160
    lumiere(sc)
    fond(sc, True)
    print('ETAPE6 chargé', round(time.time() - t0, 1), flush=True)
    E3.SORTIE = SORTIE
    if essai:
        vues_calees(sc, 100, 'essai_%s.png', 'a')
        fond(sc, False)
        E3.vue(sc, cam, 'essai_trois_quarts.png', (0, -10, 66), (-.3, -1, -.08), 330, 28, (683, 1024))
        return
    vues_calees(sc, 200)
    print('ETAPE6 vues', round(time.time() - t0, 1), flush=True)
    fond(sc, False)
    E3.vue(sc, cam, 'trois_quarts.png', (0, -10, 66), (-.3, -1, -.08), 330, 28, (1024, 1536))
    fond(sc, True)
    for f, cible, dirc, dist, lens, res in GROS_PLANS:
        E3.vue(sc, cam, f, cible, dirc, dist, lens, res)
    print('ETAPE6 gros plans', round(time.time() - t0, 1), flush=True)
    lumiere(sc, nuit=True)
    vues_calees(sc, 200, 'nuit_%s.png', 'a')
    print('ETAPE6 nuit', round(time.time() - t0, 1), flush=True)


if __name__ == '__main__':
    main()
