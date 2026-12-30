# Le vieux du bar, dit par Qwen3-TTS VoiceDesign (Apache 2.0) : la voix est décrite en mots, puis jouée d'un seul souffle, pour que les
# quatre répliques aient le même homme et le même élan. python papi.py <modèle> <sortie> <graine> [graine…]   (outils : mlx-audio 0.6.13)
import os, sys, time
import mlx.core as mx, numpy as np
from mlx_audio.tts.utils import load_model
from scipy.io import wavfile

VOIX = {
    # deux façons de décrire le même homme : le modèle suit mieux l'une ou l'autre
    'a': "An elderly French man, about seventy-five, a jovial grandfather and bon vivant in a village tavern. Deep, warm, gravelly, throaty voice, "
         "rough from years of wine and laughter, with a rustic countryside accent. He speaks loudly and playfully to the whole room, teasing with great affection, "
         "a chuckle in his voice, lively sing-song intonation, natural irregular rhythm, spontaneous, never like someone reading.",
    'b': "Voix d'un grand-père français de soixante-quinze ans, bon vivant et rieur. Voix grave, rauque, prise dans la gorge, chaude, avec un accent de campagne. "
         "Il plaisante au comptoir avec ses copains, il se retient de rire, il traîne sur les mots, intonation très vivante, parlée, spontanée.",
}
REPLIQUES = ["Eh ben ! C'est qui, ce garçon ?", "Ah, mon p'tit gars ! Au moins, t'as frappé avant d'entrer !",
             "Eh, mon p'tit gars ! La porte, faut la pousser. Pas la tuer !", "Allez, servez-y un lait, avant qu'il s'attaque aux murs !"]

if __name__ == '__main__':
    modele, sortie = sys.argv[1:3]
    os.makedirs(sortie, exist_ok=True)
    m = load_model(modele)
    for g in sys.argv[3:]:
        for v, texte in VOIX.items():
            f = os.path.join(sortie, f'{v}{g}.wav')
            if os.path.exists(f):
                continue
            mx.random.seed(int(g))
            t = time.time()
            x = np.concatenate([np.array(r.audio) for r in m.generate_voice_design(text='\n\n'.join(REPLIQUES), language='French', instruct=texte)])
            wavfile.write(f, m.sample_rate, (np.clip(x, -1, 1) * 32767).astype(np.int16))
            print(v, g, round(len(x) / m.sample_rate, 1), 's en', round(time.time() - t), 's', flush=True)
            mx.clear_cache()
