"""Sous-bois, version jeu : plan de l'image commune (2048 × 2048) et mesures partagées par jeu.py (Blender) et jeu_glb.py."""
ATLAS = 2048
COTE = 2.0  # m : carreau de litière (LITIERE_COTE de render/shaders/litiere.js)
BANDE = .25  # m : débord fondu, pour un carreau sans raccord
HAUT0, HAUT1 = -.012, .030  # m : hauteurs du noir et du blanc, canal bleu du relief de la litière
CASES = {  # x, y (haut), largeur, hauteur, en pixels
    'mousse2': (0, 0, 512, 512), 'mousse3': (512, 0, 512, 512), 'mousse4': (1024, 0, 512, 512), 'mousse0': (1536, 0, 256, 256), 'mousse1': (1792, 0, 256, 256),
    'frange': (1536, 256, 512, 128), 'sec': (1536, 384, 512, 128),
    'rameau0': (0, 512, 512, 512), 'rameau1': (512, 512, 512, 512),
    **{f'loin_{n}': (1024 + 256 * (k % 4), 512 + 256 * (k // 4), 256, 256) for k, n in enumerate(['fougere0', 'fougere1', 'fougere2', 'fougere3', 'myrtille0', 'myrtille1', 'myrtille2'])},
    'ecaille': (1792, 768, 128, 128), 'crosse': (1920, 768, 128, 256),
    **{f'fronde{k}': (256 * k, 1024, 256, 1024) for k in range(3)},
    **{f'racine{k}': (768 + 128 * k, 1024, 128, 1024) for k in range(4)}, 'bois': (1280, 1024, 128, 1024),
    **{f'{n}_{k}{p}': (1408 + 213 * k, 1024 + 341 * r + (0 if p == '_chapeau' else 212), 210, 209 if p == '_chapeau' else 126) for r, n in enumerate(['cepe', 'amanite']) for k in range(3) for p in ('_chapeau', '_pied')},
    **{f'girolle_{k}': (1408 + 213 * (k % 3), 1706 + 171 * (k // 3), 210, 168) for k in range(5)},
}
