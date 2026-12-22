"""Golem, étape 6 : pierre, visage, runes et végétation. Usage : ... --python complet.py -- <sortie> <échantillons> <% taille>"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import assemble  # noqa: E402
import atelier as at  # noqa: E402
import vegetation  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
sortie = os.path.abspath(a[0])
hd, rig, cams, pivot = at.scene(int(a[1]))
sc = bpy.context.scene
cps, traces, objets = assemble.pierre(hd)
vegetation.pousse(hd, cps, traces)
os.makedirs(sortie, exist_ok=True)
at.enregistre(cams, pivot, os.path.join(sortie, "golem_06_vegetation.blend"))  # avant les rendus, par prudence
sc.render.resolution_percentage = int(a[2])
at.rend_vues(cams, pivot, sortie)
sc.render.resolution_percentage = 100
if len(a) > 3:
    for nom, c, az, h, d in (("visage", (.07, -.4, 3.62), -8, 0, 2.6), ("pectoral", (.1, -.5, 3.05), -12, 4, 3.4), ("avant_bras_D", (-1.55, .1, 1.95), -38, 6, 4.2)):
        assemble.gros_plan(rig, pivot, sortie, nom, c, az, h, d, int(a[3]))
at.enregistre(cams, pivot, os.path.join(sortie, "golem_06_vegetation.blend"))
