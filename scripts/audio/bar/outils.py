# Outils communs des sons du bar : filtres, réverbération, mise à niveau
import numpy as np
from scipy import signal

FE = 44100


def passe(x, f, genre='lowpass', ordre=2):
    return signal.sosfilt(signal.butter(ordre, np.array(f) / (FE / 2), genre, output='sos'), x)


def reech(x, de, vers):
    n = int(len(x) * vers / de)
    if vers > de:  # le repliement n'est à craindre qu'en descendant
        y = signal.resample_poly(x, 4, 1)
        return np.interp(np.arange(n) * de / vers * 4, np.arange(len(y)), y)
    return np.interp(np.arange(n) * de / vers, np.arange(len(x)), x)


# salle de bois : premières réflexions, puis traîne dont l'aigu meurt plus vite
def salle(duree=0.9, graine=1, clair=5200):
    r = np.random.default_rng(graine)
    n = int(duree * 1.4 * FE)
    t = np.arange(n) / FE
    ir = np.zeros((2, n))
    for c in range(2):
        grave = passe(r.normal(size=n), 900) * 2.2 * np.exp(-6.9 * t / duree)
        aigu = passe(passe(r.normal(size=n), 900, 'highpass'), clair) * np.exp(-6.9 * t / (duree * 0.55))
        ir[c] = (grave + aigu) * np.minimum(1, t / 0.018) * 0.055
        for k in range(9):
            ir[c, int(r.uniform(0.004, 0.04) * FE)] += r.choice([-1, 1]) * r.uniform(0.15, 0.4)
    return ir / np.sqrt((ir ** 2).sum(1, keepdims=True))


def boucle_conv(x, ir):
    """convolution qui revient au début : la boucle n'a pas de raccord"""
    n = len(x)
    h = np.zeros(n)
    for i in range(0, len(ir), n):
        b = ir[i:i + n]
        h[:len(b)] += b
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(h), n)


def fondu(x, a=0.003, b=0.01):
    x = x.copy()
    n, m = int(a * FE), int(b * FE)
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m)
    return x
