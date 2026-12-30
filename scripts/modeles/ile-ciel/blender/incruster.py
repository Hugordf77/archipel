# Incruste un rendu (ciel transparent) dans la capture : relief et enfant devant, nuages de la capture devant et derrière.
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
X0, Y0, W, H = 59, 65, 1941, 1125
def fond():
    if os.path.exists('fond.npz'): z = np.load('fond.npz'); return z['c'], z['m'], z['n']
    c = np.asarray(Image.open('../capture.png').convert('RGB'), 'f4') / 255
    # masque du ciel : au-dessus de la ligne du relief, affiné par la couleur près d'elle
    L = [(59, 868), (330, 876), (330, 806), (342, 798), (352, 806), (354, 850), (405, 880), (600, 858), (700, 890), (760, 935), (830, 942), (890, 995), (925, 1052), (1000, 1052), (1062, 1036), (1078, 1008), (1152, 1015), (1152, 1024), (1240, 1020), (1360, 985), (1470, 958), (1560, 942), (1700, 922), (1820, 914), (2000, 914)]
    im = Image.new('L', (2000, 1710)); d = ImageDraw.Draw(im); d.polygon([(59, 65)] + L + [(2000, 65)], fill=255); haut = np.asarray(im.filter(ImageFilter.MinFilter(25))) > 0; large = np.asarray(im.filter(ImageFilter.MaxFilter(25))) > 0
    bleu = (c[..., 2] > c[..., 1] + .006) & (c[..., 2] > .60); m = haut | (large & bleu); m = np.asarray(Image.fromarray((m * 255).astype('u1')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(.9)), 'f4') / 255
    # anciens cônes et vieille cascade : effacés (interpolation lisse du ciel autour)
    for x0, y0, x1, y1 in ((884, 985, 990, 1062), (1008, 955, 1130, 1034), (1356, 926, 1472, 992), (1182, 812, 1246, 908)):
        z = c[y0:y1, x0:x1].copy(); g = m[y0:y1, x0:x1] > .5; hh, ww = z.shape[:2]; tr = g.copy(); tr[0] = tr[:, 0] = tr[:, -1] = False
        z[tr] = z[0].mean(0)
        for _ in range(1500):
            p = np.pad(z, ((1, 1), (1, 1), (0, 0)), 'edge'); q = np.pad(g, 1, 'edge').astype('f4')[..., None]; s = p * q; w = q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]; moy = (s[:-2, 1:-1] + s[2:, 1:-1] + s[1:-1, :-2] + s[1:-1, 2:]) / np.maximum(w, 1); z[tr] = moy[tr]
        c[y0:y1, x0:x1] = z
    ciel = np.interp(np.arange(1710), [65, 500, 800, 1000], [.50, .43, .50, .58])[:, None]; n = np.clip((c[..., 0] - ciel - .06) / .36, 0, 1) * m  # part de nuage
    np.savez('fond.npz', c=c, m=m, n=n); return c, m, n
c, m, n = fond(); m = m.copy(); T_ = Image.new('L', (2000, 1710)); ImageDraw.Draw(T_).polygon([(341, 797), (345, 806), (355, 834), (353, 884), (328, 884), (327, 834), (337, 806)], fill=255); m *= 1 - np.asarray(T_.filter(ImageFilter.GaussianBlur(.7)), 'f4') / 255; src, but, *nu = sys.argv[1:]
r = Image.open(src).convert('RGBA').resize((W, H), Image.LANCZOS); r = np.asarray(r, 'f4') / 255; a = r[..., 3:]; f = r[..., :3]
im = c.copy(); z = im[Y0:Y0 + H, X0:X0 + W]
lum = f @ [.3, .59, .11]; f = np.clip(lum[..., None] + (f - lum[..., None]) * 1.06, 0, 1)
z[:] = z * (1 - a * m[Y0:Y0 + H, X0:X0 + W, None]) + f * a * m[Y0:Y0 + H, X0:X0 + W, None]
# nuages de la capture recollés devant : x0,y0,x1,y1 → position, échelle, force
for t in nu:
    x0, y0, x1, y1, x, y, e, k = map(float, t.split(',')); x0, y0, x1, y1 = map(int, (x0, y0, x1, y1)); w, h = int((x1 - x0) * abs(e)), int((y1 - y0) * abs(e)); P = np.dstack([c[y0:y1, x0:x1], n[y0:y1, x0:x1]])
    if e < 0: P = P[:, ::-1]
    P = np.dstack([np.asarray(Image.fromarray(P[..., i].astype('f4')).resize((w, h), Image.BICUBIC)) for i in range(4)]); bo = np.minimum(np.minimum(np.arange(w), np.arange(w)[::-1])[None] / 18, np.minimum(np.arange(h), np.arange(h)[::-1])[:, None] / 14).clip(0, 1); x, y = int(x), int(y); u0, v0, u1, v1 = max(x, X0), max(y, Y0), min(x + w, 2000), min(y + h, 1700); s = np.s_[v0:v1, u0:u1]; q = P[v0 - y:v1 - y, u0 - x:u1 - x]; al = (q[..., 3] * bo[v0 - y:v1 - y, u0 - x:u1 - x] * k * m[s])[..., None]; im[s] = im[s] * (1 - al) + np.maximum(q[..., :3], .80 * np.array([.93, .97, 1.04])) * al
Image.fromarray((np.clip(im, 0, 1) * 255).astype('u1')).crop((59, 65, 2000, 1710)).save(but, quality=93)
