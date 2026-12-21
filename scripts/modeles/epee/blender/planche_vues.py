"""Planche d'une étape : image en haut, modèle au milieu, écarts de silhouette en bas. Usage : python3 planche_vues.py <dossier>"""
import sys

from PIL import Image

dos = sys.argv[1]
vues = ("face", "trois_quarts", "profil", "dos")
trio = [Image.open(f"{dos}/trio_{v}.png") for v in vues]
w, h = trio[0].width // 3, trio[0].height
marges = (80, 130, 330, 80)  # colonnes vides de part et d'autre
large = sum(w - 2 * g for g in marges)
p = Image.new("RGB", (large, h * 3))
x = 0
for t, g in zip(trio, marges):
    for j in range(3):
        p.paste(t.crop((w * j + g, 0, w * (j + 1) - g, h)), (x, h * j))
    x += w - 2 * g
p.resize((large * 2 // 3, h * 2), 3).save(f"{dos}/planche_vues.png")
