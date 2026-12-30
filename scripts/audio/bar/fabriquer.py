# Assemble les sons du bar d'essai à partir de vrais enregistrements : python3 fabriquer.py <sources> <répliques>
#   <sources>   : dossier rempli par sources.sh      <répliques> : dossier rempli par repliques.sh (voix françaises)
# Écrit public/audio/bar/*.m4a et src/essais/bar/sons.json (place de chaque son dans son fichier).
import json, os, subprocess, sys
import numpy as np
from scipy import signal
from gorge import naturel
from outils import FE, boucle_conv, fondu, passe, reech, salle

SRC, DIT = sys.argv[1:3]
RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
SORTIE = os.path.join(RACINE, 'public/audio/bar')
MARGE = 0.25  # s : un bout de la boucle avant et après, pour qu'aucun raccord ne s'entende
r = np.random.default_rng(5)
os.makedirs(SORTIE, exist_ok=True)
fiche = {'boucles': {}, 'voix': {}, 'bruits': {}}
db = lambda v: 10 ** (v / 20)
eff = lambda x: np.sqrt((x ** 2).mean())


def lire(f, voies=1):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', str(voies), '-ar', str(FE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(b, np.float32).astype(float)
    return x if voies == 1 else x.reshape(-1, voies).T


def banque(k, voies=1):
    return lire(next(f'{SRC}/{f}' for f in os.listdir(SRC) if f.split('.')[0].endswith(k)), voies)


# sons séparés par du calme dans un enregistrement
def morceaux(x, seuil=-26, calme=0.12, avant=0.006, apres=0.10, mini=0.03, maxi=1.2):
    n = int(0.004 * FE)
    e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same'))
    fort = np.flatnonzero(e > e.max() * db(seuil))
    if not len(fort):
        return []
    c = np.flatnonzero(np.diff(fort) > calme * FE)
    l = []
    for a, b in zip(np.r_[fort[0], fort[c + 1]], np.r_[fort[c], fort[-1]]):
        if b - a < mini * FE:
            continue
        y = x[max(0, a - int(avant * FE)):min(len(x), min(b, a + int(maxi * FE)) + int(apres * FE))]
        l.append(fondu(y, 0.002, min(0.09, len(y) / FE / 3)))
    return l


# les n plus proches de la médiane en force : on écarte les ratés
def choisir(l, n):
    f = np.array([np.log(eff(x)) for x in l])
    return [l[i] for i in sorted(np.argsort(abs(f - np.median(f)))[:n])]


crete = lambda x, c=0.8: x * c / np.abs(x).max()
vite = lambda x, k: reech(x, FE * k, FE)  # k > 1 : plus aigu et plus court


def melange(*couches):
    """(son, départ s, niveau)…"""
    y = np.zeros(max(int(t * FE) + len(x) for x, t, _ in couches))
    for x, t, g in couches:
        i = int(t * FE)
        y[i:i + len(x)] += x * g
    return y


def ecrire(nom, x, debit):
    f = f'{DIT}/{nom}-mix.f32'
    x = np.atleast_2d(x)
    np.clip(x.T, -1, 1).astype(np.float32).tofile(f)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(FE), '-ac', str(len(x)), '-i', f, '-c:a', 'aac', '-b:a', debit, '-movflags', '+faststart', f'{SORTIE}/{nom}.m4a'], check=True)
    os.remove(f)
    print(nom, round(x.shape[-1] / FE, 1), 's', os.path.getsize(f'{SORTIE}/{nom}.m4a') // 1024, 'Ko, crête', round(float(np.abs(x).max()), 2), 'eff', round(20 * np.log10(eff(x)), 1), flush=True)


def boucle(nom, x, debit, **infos):
    m = int(MARGE * FE)
    fiche['boucles'][nom] = {'marge': MARGE, 'duree': round(x.shape[-1] / FE, 6), **infos}
    ecrire(nom, np.concatenate([x[..., -m:], x, x[..., :m]], -1), debit)


# une boucle dans une foule : la fin se fond dans le début à puissance égale
def boucler(x, t0, duree, f=2.0):
    a, n, m = int(t0 * FE), int(duree * FE), int(f * FE)
    y = x[..., a:a + n + m].copy()
    k = np.sin(np.linspace(0, np.pi / 2, m))
    y[..., :m] = y[..., :m] * k + y[..., n:n + m] * k[::-1]
    return y[..., :n]


# le passage le plus égal : ni éclat ni trou
def calme(x, duree):
    e = np.array([eff(b) for b in np.array_split(x, len(x) // (FE // 4))])
    n = int(duree * 4)
    return min(range(4, len(e) - n - 4), key=lambda i: np.log(e[i:i + n] + 1e-5).std() + 0.02 * np.log(e[i:i + n].max() / e[i:i + n].mean())) / 4


def ruban(cle, sons, debit):
    l, t = [np.zeros(int(0.1 * FE))], 0.1
    for nom, x in sons:
        fiche[cle][nom] = [round(t, 4), round(len(x) / FE, 4)]
        l += [x, np.zeros(int(0.12 * FE))]
        t += (len(x) + int(0.12 * FE)) / FE
    ecrire(cle, np.concatenate(l), debit)


# --- brouhaha : vingt-cinq personnes qui parlent fort, en français, sans musique ni autre bruit
x = banque('0685', 2)
t = calme(x.mean(0), 42)
foule = boucler(x, t, 40)
ir = salle(0.95, 9, 4200)
foule = np.stack([foule[c] * 0.8 + boucle_conv(foule[c], ir[c]) * 0.35 for c in (0, 1)])
boucle('foule', np.tanh(foule * db(-21) / eff(foule) * 1.05), '96k')

# --- conversations de près : quinze personnes à table ; chaque table en joue un autre passage
x = passe(banque('3542'), 110, 'highpass')
boucle('tables', np.tanh(boucler(x, calme(x, 62), 60) * db(-22) / eff(x)), '64k')

# --- musiques (RandomMind, OpenGameArt) ; pas : battements de la danse par boucle, relevés sur les attaques
for nom, f, pas in (('danse', 'Loop_Minstrel_Dance_0', 81), ('auberge', 'Loop_The_Old_Tower_Inn', 96), ('conte', 'Loop_The_Bards_Tale', 105.5)):
    x = lire(f'{SRC}/{f}.wav', 2)
    m = int(0.004 * FE)  # le raccord ne claque pas
    x[:, :m] *= np.linspace(0, 1, m)
    x[:, -m:] *= np.linspace(1, 0, m)
    boucle(nom, np.tanh(x * db(-17) / eff(x)), '112k', pas=pas)

# --- répliques ; celles de la blague : la prise retenue de chaque phrase (blague.js)
# Le vieux : une seule prise de Qwen3-TTS (papi.py), découpée ici, en secondes. (nom, ralenti comme une bande : sous 1, plus grave)
PRISES = {
    'a3': (0.97, {'question': (1.80, 4.55), 'chute1': (5.33, 9.20), 'chute2': (11.12, 13.86), 'chute3': (14.84, 17.92), 'papi': (0.42, 1.72)}),
    'b1': (0.92, {'question': (0.0, 2.22), 'chute1': (2.64, 6.26), 'chute2': (6.60, 9.88), 'chute3': (10.22, 12.80)}),
    'b4': (0.90, {'question': (0.32, 4.92), 'chute1': (5.18, 9.30), 'chute2': (9.58, 13.33), 'chute3': (13.61, 16.18)}),
}
PRISE = 'b1'
CONTEUR = {**PRISES[PRISE][1], 'papi': None}  # papi : son petit rire ; seule la prise a3 en a un, on le met à sa hauteur


# une vraie voix passe avant la synthèse : <répliques>/moi/question.m4a, chute1.m4a… (m4a, wav ou mp3), vieillie par le moteur (gorge.py)
def vraie(cle):
    return next((f for f in (f'{DIT}/moi/{cle}.{e}' for e in ('m4a', 'wav', 'mp3')) if os.path.exists(f)), None)


def cloche(x, f, gain, q=1.0):
    A, w = 10 ** (gain / 40), 2 * np.pi * f / FE
    a = np.sin(w) / (2 * q)
    return signal.lfilter([(1 + a * A), -2 * np.cos(w), 1 - a * A], [1 + a / A, -2 * np.cos(w), 1 - a / A], x)


def net(x, bas=0.02):
    e = np.abs(signal.hilbert(x))
    q = np.flatnonzero(e > e.max() * bas)
    return fondu(x[max(0, q[0] - 500):q[-1] + 2400], 0.004, 0.05)


# un grand-père jovial, la voix prise de la gorge : silences raccourcis, puis le moteur de voix naturelle (gorge.py)
def papi(f, **o):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'silenceremove=stop_periods=-1:stop_duration=0.24:stop_threshold=-38dB:stop_silence=0.12', '-ac', '1', '-ar', str(FE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = net(passe(np.frombuffer(b, np.float32).astype(float), 60, 'highpass'))
    x = naturel(x / np.abs(x).max(), FE, **o)
    return net(cloche(cloche(x, 550, 2.5, 1.0), 2900, -2, 0.9))


# la prise telle qu'elle est jouée : pauses resserrées, un peu plus grave, mots faibles remontés ; ni grain ni bruit ajoutés
def dire(cle, prise=PRISE, pause=0.1):
    if vraie(cle):
        return crete(papi(vraie(cle), corps=0.84, air=0.03))
    lent, coupes = PRISES[prise]
    if cle not in coupes:
        prise, lent, coupes = 'a3', 1.08, PRISES['a3'][1]
    a, b = coupes[cle]
    x = passe(lire(f'{DIT}/papi/{prise}.wav')[int(a * FE):int(b * FE)], 65, 'highpass')
    e = np.sqrt(np.convolve(x ** 2, np.ones(FE // 50) / (FE // 50), 'same'))
    calme = e < 0.03 * e.max()
    bords = np.flatnonzero(np.diff(np.r_[0, calme.astype(int), 0]))
    y, fin = [], 0
    for c, d in zip(bords[::2], bords[1::2]):  # au milieu de chaque long silence, on retire le surplus
        trop = (d - c) - int(pause * FE)
        if trop > 0 and c > 0 and d < len(x):
            m = c + int(pause * FE / 2)
            y.append(fondu(x[fin:m], 0.002, 0.004))
            fin = m + trop
    y.append(x[fin:])
    x = vite(np.concatenate(y), lent)
    e = np.sqrt(passe(x ** 2, 6).clip(1e-9))
    return crete(net(x * (np.maximum(e, 0.08 * e.max()) / e.max()) ** -0.25))


voix = []
for cle, f in [*((k, k) for k in CONTEUR), *((f[:-4], f[:-4]) for f in sorted(os.listdir(DIT)) if f.endswith('.wav') and 'question' not in f and 'chute' not in f and 'papi' not in f and not f.startswith('gp-'))]:
    x = dire(cle) if cle in CONTEUR else passe(lire(f'{DIT}/{f}.wav'), 75, 'highpass')
    e = np.abs(signal.hilbert(x))
    s = np.flatnonzero(e > e.max() * 0.02)
    x = fondu(x[max(0, s[0] - 600):s[-1] + 2600], 0.004, 0.05)
    voix.append((cle, crete(np.tanh((1.2 if cle in CONTEUR else 1.6) * x / np.abs(x).max()))))

# --- vrais rires d'homme, joués un par un ou tous ensemble
# sans le long « haaa » qui ouvre le premier : on dirait un hurlement (avis de l'utilisateur, 24/12/2026)
rires = [fondu(banque('0475')[int(0.8 * FE): int(3.0 * FE)], 0.03, 0.8)] + [fondu(q, 0.004, 0.15) for q in morceaux(banque('0490'), -34, 0.35, maxi=4)]
rires = [crete(passe(passe(x, 90, 'highpass'), 3400)) for x in rires]
print('rires', [round(len(x) / FE, 2) for x in rires])
voix += [(f'rire{i + 1}', x) for i, x in enumerate(rires)]
bravo = banque('2479')  # la fin seulement : des mains, plus de « ouuuh »
tous = [(vite(rires[i % len(rires)], k), 0.02 + 0.16 * i + r.uniform(0, 0.15), g) for i, (k, g) in enumerate(zip((1, 0.92, 0.88, 1.05, 0.96, 0.85), r.uniform(0.3, 0.6, 6)))]
sec = melange(*tous)
ir = salle(0.8, 4, 4500)[0]
voix.append(('hilarite', crete(fondu(melange((sec, 0, 0.7), (signal.fftconvolve(sec, ir)[: len(sec)], 0, 0.8)), 0.004, 0.9))))
voix += [('ovation1', crete(fondu(passe(bravo[int(2.8 * FE):], 1100, 'highpass'), 0.15, 1.2))), ('ovation2', crete(fondu(passe(bravo[int(3.6 * FE):], 1100, 'highpass'), 0.15, 1)))]
voix += [(f'toux{i + 1}', crete(x)) for i, x in enumerate(choisir(morceaux(banque('0488'), -30, 0.3), 2))]
ruban('voix', voix, '80k')

# --- bruits
B = []
serie = lambda nom, l, c=0.8: B.extend((f'{nom}{i + 1}', crete(x, c)) for i, x in enumerate(l))
un = lambda k: morceaux(banque(k), -40, 0.3)[0]
v1, v2 = un('1323'), un('1324')
serie('tchin', [v1, v2, vite(v1, 0.93), vite(v2, 1.07)])
serie('pose', choisir(morceaux(banque('1204'), -24, 0.2, maxi=0.25), 6) + choisir(morceaux(banque('1205'), -22, 0.2, maxi=0.3), 2))
serie('pas', choisir(morceaux(banque('0165'), -20, 0.15, maxi=0.35), 8))
serie('craque', choisir(morceaux(banque('0518'), -20, 0.12, maxi=0.7), 7))
serie('chaise', choisir(morceaux(passe(banque('0666'), 3500), -20, 0.2, maxi=0.6), 5))
toc = morceaux(banque('0015'), -38, 0.08, maxi=0.3)
serie('table', [passe(vite(x, k), 2600) for x, k in zip(choisir(toc, 4), (0.8, 0.86, 0.74, 0.9))])
serie('cible', [fondu(vite(x, 1.25), 0.001, 0.07) for x in choisir(morceaux(banque('0548'), -34, 0.2), 4)])
bois = morceaux(banque('1588'), -40, 0.3)[0]
serie('piece', [passe(vite(bois, k), 6000) for k in (1.5, 1.7, 1.35, 1.6)])
serie('sert', [fondu(banque('1391')[: int(3.0 * FE)], 0.05, 1.2)], 0.6)
# la porte : de vraies portes claquées, plus lentes et plus lourdes, et du bois qu'on casse
portes = morceaux(banque('0223'), -36, 0.2, maxi=0.9)
print('portes', [round(len(x) / FE, 2) for x in portes], 'coups', len(toc))
brin = morceaux(banque('1299'), -42, 0.05, mini=0.008, maxi=0.3)
lourd = lambda i, k: crete(vite(portes[i % len(portes)], k))
serie('coup', [melange((lourd(i, 0.78), 0, 0.8), (crete(vite(toc[i], 0.5)), 0, 0.6), (crete(vite(brin[i], 0.6)), 0.03, 0.18)) for i in (0, 1)])
pluie = [(crete(vite(brin[int(r.integers(len(brin)))], r.uniform(0.35, 0.9))), 0.02 + 0.75 * r.random() ** 1.7, r.uniform(0.12, 0.5)) for _ in range(26)]
serie('casse', [np.tanh(1.3 * melange((lourd(2, 0.62), 0, 1), (crete(vite(toc[2], 0.42)), 0, 0.7), *pluie))], 0.97)
serie('mur', [melange((lourd(3, 0.7), 0, 0.9), (crete(un('0103')), 0.02, 0.5))])
serie('grince', [fondu(vite(banque('3205')[: int(1.9 * FE)], 0.82), 0.05, 0.4)])
serie('eclat', [vite(x, k) for x, k in zip(choisir(brin, 6), (0.9, 1.1, 0.75, 1, 1.25, 0.85))])
# souffle d'une fléchette ou d'un coup de pied : de l'air, le seul son calculé
air = passe(r.normal(size=int(0.26 * FE)), [500, 2600], 'bandpass') * np.sin(np.linspace(0, np.pi, int(0.26 * FE))) ** 2.5
serie('lance', [air])
ruban('bruits', B, '96k')
json.dump(fiche, open(os.path.join(RACINE, 'src/essais/bar/sons.json'), 'w'), ensure_ascii=False, indent=1)
print({k: len([1 for n in fiche['bruits'] if n.rstrip('0123456789') == k]) for k in dict.fromkeys(n.rstrip('0123456789') for n in fiche['bruits'])})
