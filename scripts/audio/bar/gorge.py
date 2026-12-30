# Moteur de voix naturelle : rend plus humaine une voix de synthèse, ou vieillit une vraie voix enregistrée (demandes de l'utilisateur,
# 24/12/2026 : « prise de la gorge », « grand-père », puis « la voix fait trop IA, crée un moteur pour la rendre plus naturelle »).
# Ce qui trahit une voix de synthèse, c'est la régularité. Le moteur en retire, dans cet ordre :
#   1. corps : la voix est ralentie comme une bande (note et poitrine descendent ensemble, sans défaut) ;
#   2. débit : chaque syllabe a sa durée, on traîne sur la dernière, on file sur les petits mots ; les consonnes ne bougent pas ;
#   3. mélodie : la note dérive un peu, comme une corde vocale qu'on ne tient jamais tout à fait ;
#   4. gorge : la rauquerie vient par moments, au hasard, et surtout en fin de souffle ; jamais un battement sur deux tout du long ;
#   5. effort : plus il monte, plus c'est fort et clair ; plus il retombe, plus c'est sourd ;
#   6. air : un filet d'air suit l'ouverture des cordes vocales.
import numpy as np
from scipy import signal


def hauteur(x, fe, mini=60, maxi=280, pas=0.005):
    """Hauteur (Hz, 0 si la voix ne vibre pas) toutes les 5 ms."""
    b = signal.sosfiltfilt(signal.butter(4, 900, fs=fe, output='sos'), x)
    n, h = int(0.045 * fe), int(pas * fe)
    k0, k1 = int(fe / maxi), int(fe / mini)
    f = []
    niveau = np.sqrt(np.mean(b ** 2))
    fen = np.hanning(2 * (n // 2))
    propre = np.fft.irfft(np.abs(np.fft.rfft(fen, 2 * n)) ** 2)[: k1 + 2]
    propre = propre / propre[0]  # la fenêtre s'efface d'elle-même : on la compense
    for i in range(0, len(b), h):
        w = b[max(0, i - n // 2): i + n // 2]
        if len(w) < len(fen) or np.sqrt(np.mean(w ** 2)) < 0.07 * niveau:
            f.append(0)
            continue
        w = (w - w.mean()) * fen
        a = np.fft.irfft(np.abs(np.fft.rfft(w, 2 * n)) ** 2)[: k1 + 2]
        a = a / (a[0] + 1e-12) / np.maximum(propre, 0.08)
        q = a[k0:k1]
        haut = q.max()
        # le premier sommet presque aussi haut que le meilleur : évite de tomber une octave trop bas
        pics = signal.find_peaks(q, height=0.88 * haut)[0]
        k = k0 + (pics[0] if len(pics) else q.argmax())
        f.append(fe / k if haut > 0.5 else 0)
    f = np.array(f, float)
    ok = f > 0
    if ok.sum() > 5:
        f[ok] = signal.medfilt(f[ok], 5)
        m = np.median(f[ok])
        f[f > 1.9 * m] /= 2  # une octave trop haut
        f[(f > 0) & (f < 0.52 * m)] *= 2
        # petits trous au milieu d'un mot : la note continue
        i = np.flatnonzero(f > 0)
        for a, b in zip(i[:-1], i[1:]):
            if 1 < b - a <= 6:
                f[a:b] = np.linspace(f[a], f[b], b - a, endpoint=False)
    return f, h


def battements(x, fe, f, h):
    """Instants des battements : un sommet par période ; sans vibration, un repère toutes les 6 ms."""
    b = signal.sosfiltfilt(signal.butter(3, [60, 700], 'bandpass', fs=fe, output='sos'), x)
    M, V, i = [], [], int(0.01 * fe)
    while i < len(x) - int(0.02 * fe):
        v = f[min(len(f) - 1, i // h)]
        if v > 0:
            T = int(fe / v)
            a = max(0, i - T // 4)
            m = a + int(np.argmax(b[a: i + T // 4 + 1]))
            if M and m - M[-1] < 0.6 * T:
                m = i
            M.append(m)
            V.append(v)
            i = m + T
        else:
            M.append(i)
            V.append(0)
            i += int(0.006 * fe)
    return np.array(M), np.array(V, float)


def flou(r, n, duree):
    """Hasard lisse, d'écart-type 1 : une valeur par battement, qui change en « duree » battements."""
    k = signal.windows.hann(max(3, int(2 * duree) + 1))
    x = np.convolve(r.normal(size=n + len(k)), k, 'same')[:n]
    return (x - x.mean()) / (x.std() + 1e-9)


def syllabes(x, fe):
    """Milieu de chaque syllabe (échantillons), d'après l'énergie des voyelles."""
    e = signal.sosfiltfilt(signal.butter(2, [300, 2500], 'bandpass', fs=fe, output='sos'), x) ** 2
    e = np.sqrt(signal.sosfiltfilt(signal.butter(2, 7, fs=fe, output='sos'), e).clip(0))
    return signal.find_peaks(e, height=0.1 * e.max(), distance=int(0.09 * fe), prominence=0.04 * e.max())[0]


def naturel(x, fe, corps=0.88, vif=1.22, chant=1.12, rauque=0.6, air=0.05, graine=5):
    """corps : sous 1, plus grave et plus large ; vif : débit rendu après le ralenti ; rauque, air : 0 à 1."""
    r = np.random.default_rng(graine)
    n = int(len(x) / corps)
    haut = signal.resample_poly(x, 4, 1)
    x = np.interp(np.arange(n) * corps * 4, np.arange(len(haut)), haut)
    f, h = hauteur(x, fe)
    M, V = battements(x, fe, f, h)
    N = len(M)
    voise = V > 0
    moyenne = np.median(V[voise])
    # souffle : place dans le groupe de mots, de 0 (début) à 1 (fin) ; un silence de plus de 0,12 s sépare deux groupes
    e = np.sqrt(signal.sosfiltfilt(signal.butter(2, 25, fs=fe, output='sos'), x ** 2).clip(0))
    parle = np.convolve(e > 0.03 * e.max(), np.ones(int(0.12 * fe)), 'same') > 0
    bords = np.flatnonzero(np.diff(np.r_[0, parle.astype(int), 0]))
    place = np.zeros(N)
    for a, b in zip(bords[::2], bords[1::2]):
        k = (M >= a) & (M < b)
        place[k] = (M[k] - a) / (b - a)
    # débit : une valeur par syllabe, lissée ; la dernière de chaque groupe traîne
    c = syllabes(x, fe)
    allure = np.full(N, float(vif))
    if len(c) > 1:
        q = vif * np.exp(0.10 * r.normal(size=len(c)))
        for i, m in enumerate(c):
            suite = c[i + 1] if i + 1 < len(c) else len(x)
            if not parle[m:suite].all():
                q[i] = vif * 0.8
        allure = np.interp(M, c, q)
    allure = np.where(voise, allure, 1.0)
    # mélodie, force et rauquerie, battement par battement
    derive = 0.012 * flou(r, N, 9) + 0.006 * flou(r, N, 2)
    tremble = 0.008 * np.sin(2 * np.pi * np.cumsum(np.full(N, 1 / 24) * (1 + 0.25 * flou(r, N, 12))))
    fin = np.clip((place - 0.72) / 0.28, 0, 1)
    accroc = np.clip(0.55 * flou(r, N, 7) - 0.35 + 1.1 * fin + 0.5 * (place < 0.05), 0, 1) * rauque
    y = np.zeros(int(len(x) * 1.6) + fe)
    t, k, pos = float(M[0]), 0, float(M[0])
    bruit = signal.sosfilt(signal.butter(2, [1400, 6500], 'bandpass', fs=fe, output='sos'), r.normal(size=len(y)))
    phase = 1
    while pos < M[-1]:
        k = int(np.searchsorted(M, pos))
        if k > 0 and pos - M[k - 1] < M[k] - pos:
            k -= 1
        m, v = M[k], V[k]
        if v > 0:
            v2 = moyenne * (v / moyenne) ** chant * (1 + derive[k] + tremble[k]) * (1 - 0.05 * fin[k])
            pas = fe / float(np.clip(v2, 55, 340)) * (1 + r.normal() * (0.006 + 0.03 * accroc[k]))
            # l'alternance se dérègle toute seule : elle change de sens, saute, disparaît
            phase = -phase if r.random() < 0.72 else phase
            g = 1 + r.normal() * 0.045 - (0.55 * accroc[k] * (0.6 + 0.8 * r.random()) if phase < 0 else 0)
            demi = int(fe / v)
        else:
            pas, g, demi = 0.006 * fe, 1.0, int(0.006 * fe)
        a, b = m - demi, m + demi
        if a >= 0 and b < len(x):
            fen = signal.windows.hann(2 * demi, sym=False)
            q = x[a:b] * fen
            d = int(t) - demi
            if v > 0:
                q = q * max(0.15, g)
                # un filet d'air juste après la fermeture, plus présent quand la voix faiblit
                o = int(0.55 * demi)
                q = q + air * (0.5 + fin[k] + accroc[k]) * e[m] * bruit[d + o: d + o + 2 * demi] * fen if d + o >= 0 else q
            if d >= 0:
                y[d: d + 2 * demi] += q
        t += pas
        pos += pas * allure[k]
    y = y[: int(t) + int(0.02 * fe)]
    # effort : la clarté suit le volume
    e = np.sqrt(signal.sosfiltfilt(signal.butter(2, 6, fs=fe, output='sos'), y ** 2).clip(1e-12))
    e = np.clip(e / np.percentile(e, 95), 0, 1.2)
    aigu = signal.sosfiltfilt(signal.butter(1, 1500, 'highpass', fs=fe, output='sos'), y)
    return y + aigu * (0.75 * e - 0.55)
