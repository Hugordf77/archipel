# Voix de l'enfant par VOICEVOX (voix 白上虎太郎 ; crédit obligatoire dans le jeu : « VOICEVOX:白上虎太郎 »), appelé par
# voix-enfant.mjs : lit sur l'entrée [{ id, dit, jeu }], écrit <dossier>/<id>.wav, joué et mixé.
# Le moteur vit hors du dépôt, dans ~/developer/voicevox (ou VOICEVOX_DIR) : lib/ (voicevox_core 0.17.1),
# voicevox_onnxruntime, dictionnaire open_jtalk et telecharge/9.vvm (versions de VOICEVOX sur GitHub).
import copy, glob, io, json, os, subprocess, sys, wave, zlib
import numpy as np

D = os.environ.get('VOICEVOX_DIR', os.path.expanduser('~/developer/voicevox'))
sys.path.insert(0, os.path.join(D, 'lib'))
from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

# la voix d'origine a 13 ou 14 ans : on la rajeunit. Lue TAILLE fois plus vite, sa gorge rapetisse (timbre plus clair) ;
# l'allure et la mélodie sont compensées avant
TAILLE = 1.15
FE = 24000

# façons de jouer : style de la voix ; ton : hauteur moyenne (Hz) ; relief de l'intonation ; débit ; elan : montée sur
# l'attaque et les accents (log) ; traine : dernière syllabe de chaque souffle allongée ; chute : fin de phrase qui retombe
# (< 0) ou monte ; air : part de chuchotement dans la voix ; avant, apres : inspiration avant de parler et souffle relâché
# à la fin (s, niveau) ; il reprend aussi de l'air dans les pauses
JEUX = {
    'emerveille': dict(style=32, ton=335, relief=1.6, debit=0.98, elan=0.1, traine=1.5, chute=-0.06, air=2.6, avant=(0.3, 0.2), apres=None),
    'doute': dict(style=33, ton=305, relief=1.45, debit=0.95, elan=0.04, traine=1.35, chute=-0.1, air=2.6, avant=(0.26, 0.14), apres=(0.3, 0.12)),
    'ferme': dict(style=34, ton=320, relief=1.6, debit=1.08, elan=0.11, traine=1.25, chute=-0.02, air=2.2, avant=(0.2, 0.2), apres=None),
    'alerte': dict(style=34, ton=360, relief=1.5, debit=1.18, elan=0.13, traine=1.1, chute=0.04, air=1.8, avant=(0.12, 0.24), apres=None),
    'mal': dict(style=33, ton=315, relief=1.55, debit=0.94, elan=0.09, traine=1.5, chute=-0.13, air=3.2, avant=(0.2, 0.24), apres=(0.45, 0.2)),
    'fier': dict(style=32, ton=345, relief=1.6, debit=1.08, elan=0.12, traine=1.3, chute=0.03, air=2.2, avant=(0.22, 0.18), apres=(0.22, 0.12)),
}

# console : grave et boîte retirés, présence, chuintantes tenues, deux compresseurs doux (un rapide pour les pointes, un
# lent pour tenir la phrase), un peu de chaleur et d'air
MIX = ','.join([
    f'asetrate={round(FE * TAILLE)}', 'aresample=44100', 'highpass=f=105', 'equalizer=f=320:t=q:w=1:g=-2.5', 'equalizer=f=900:t=q:w=1.2:g=-1',
    'equalizer=f=2900:t=q:w=0.9:g=3', 'deesser=i=0.35:m=0.5:f=0.5',
    'acompressor=threshold=0.14:ratio=3:attack=3:release=60:makeup=1.6', 'acompressor=threshold=0.1:ratio=2:attack=25:release=180:makeup=1.3',
    'aexciter=amount=0.8:drive=5:freq=6500', 'highshelf=f=7500:g=2', 'alimiter=limit=0.8:level=false',
])


def jouer(q, j, rng):
    P = q.accent_phrases
    M = [m for p in P for m in p.moras if m.pitch > 0]
    if not M:
        return
    milieu = np.mean([m.pitch for m in M])
    ton = np.log(j['ton'] / TAILLE)
    debut = True
    for p in P:
        fin = p is P[-1] or p.pause_mora is not None
        elan = rng.uniform(0.95, 1.06)  # chaque groupe a son allure
        n = len(p.moras)
        for i, m in enumerate(p.moras):
            sommet = i + 1 == p.accent
            if m.pitch > 0:
                m.pitch = float(ton + (m.pitch - milieu) * j['relief'] + (j['elan'] if sommet else 0)
                                + (j['elan'] * 0.5 if debut and i < 2 else 0) + rng.normal(0, 0.012)
                                + (j['chute'] if fin and p is P[-1] and i == n - 1 and not p.is_interrogative else 0))
            k = elan * (1.14 if sommet else 0.95) * rng.uniform(0.95, 1.05) * (j['traine'] if fin and i == n - 1 else 1)
            m.vowel_length = float(m.vowel_length * k)
            if m.consonant_length and debut and i == 0:
                m.consonant_length = float(m.consonant_length * 1.15)
        debut = p.pause_mora is not None
        if p.pause_mora is not None:
            p.pause_mora['vowel_length'] = float(min(0.42, p.pause_mora['vowel_length']) * rng.uniform(0.75, 1.05))
    q.speed_scale = j['debit'] / TAILLE
    q.pre_phoneme_length = q.post_phoneme_length = 0.08


def son(q, style):
    w = wave.open(io.BytesIO(synthe.synthesis(q, style)))
    return np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32768


RESPIRE = 0.5  # le compresseur remonte les respirations : on les pose plus bas


# « haa » sans voix : de l'air, par la même gorge ; à l'envers, c'est une inspiration
def souffle(duree, niveau, style, inspire):
    q = synthe.create_audio_query_from_kana("ハ'ア", style)
    for m in q.accent_phrases[0].moras:
        m.pitch = 0.0
        m.vowel = 'A'
        m.vowel_length = duree * TAILLE / 2
    q.pre_phoneme_length = q.post_phoneme_length = 0.02
    x = son(q, style)
    n = len(x)
    bord = np.minimum(1, np.minimum(np.arange(n) / (n * 0.3), (n - np.arange(n)) / (n * 0.45)))
    x = x * bord
    return (x[::-1] if inspire else x) * niveau * RESPIRE / (np.sqrt((x ** 2).mean()) + 1e-9)


# la phrase : la voix, son propre chuchotement dessous, des nuances de force, et les respirations
def phrase(q, j):
    voix = son(q, j['style'])
    muet = copy.deepcopy(q)
    for p in muet.accent_phrases:
        for m in p.moras:
            m.pitch = 0.0
    air = son(muet, j['style'])
    n = min(len(voix), len(air))
    x = voix[:n] + air[:n] * j['air']
    niveau = np.sqrt((voix ** 2)[np.abs(voix) > 0.02].mean())
    # force de chaque syllabe : l'accent porte, la fin se relâche ; pauses relevées au passage
    t, T, G, pauses = q.pre_phoneme_length, [0.0], [1.0], []
    for p in q.accent_phrases:
        for i, m in enumerate(p.moras):
            d = (m.consonant_length or 0) + m.vowel_length
            fin = i == len(p.moras) - 1 and (p.pause_mora is not None or p is q.accent_phrases[-1])
            T.append(t + d / 2)
            G.append(1.3 if i + 1 == p.accent else 0.75 if fin else 0.95)
            t += d
        if p.pause_mora is not None:
            pauses.append((t, p.pause_mora['vowel_length']))
            t += p.pause_mora['vowel_length']
    x = x * np.interp(np.arange(n) / FE * q.speed_scale, T, G)
    for debut, d in pauses:
        d /= q.speed_scale
        if d < 0.2:
            continue
        s = souffle(d * 0.75 / TAILLE, niveau * j['avant'][1] * 0.7, j['style'], True)
        k = int((debut / q.speed_scale + d * 0.15) * FE)
        s = s[:max(0, n - k)]
        x[k:k + len(s)] += s
    bouts = [x]
    if j['avant']:
        bouts.insert(0, souffle(j['avant'][0], niveau * j['avant'][1], j['style'], True))
    if j['apres']:
        bouts.append(souffle(j['apres'][0], niveau * j['apres'][1], j['style'], False))
    x = np.concatenate(bouts)
    f = io.BytesIO()
    w = wave.open(f, 'wb')
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(FE)
    w.writeframes((np.clip(x * 0.9, -1, 1) * 32767).astype('<i2').tobytes())
    w.close()
    return f.getvalue()


dossier = sys.argv[1]
moteur = sorted(f for f in glob.glob(f'{D}/voicevox_onnxruntime-*/lib/libvoicevox_onnxruntime.*') if not os.path.islink(f))[-1]
synthe = Synthesizer(Onnxruntime.load_once(filename=moteur), OpenJtalk(glob.glob(f'{D}/open_jtalk_dic*')[0]))
with VoiceModelFile.open(f'{D}/telecharge/9.vvm') as modele:
    synthe.load_voice_model(modele)
for l in json.load(sys.stdin):
    j = JEUX[l['jeu']]
    q = synthe.create_audio_query_from_kana(l['dit'], j['style'])
    jouer(q, j, np.random.default_rng(zlib.crc32(l['id'].encode())))  # même phrase, même jeu à chaque fabrication
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '-', '-af', MIX, '-ac', '1', '-c:a', 'pcm_s16le', f"{dossier}/{l['id']}.wav"],
                   input=phrase(q, j), check=True)
