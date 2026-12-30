#!/bin/sh
# Répliques françaises du bar : sh repliques.sh <programme pocket-tts> <dossier du modèle> <sortie>
# Pocket TTS (Kyutai, programme MIT, modèle français french_24l CC BY 4.0) : https://github.com/kyutai-labs/pocket-tts (v4.0.1)
# <dossier du modèle> : model.safetensors, tokenizer.json et embeddings/ de
# huggingface.co/kyutai/pocket-tts-without-voice-cloning/languages/french_24l, plus fr.yaml (french_24l.yaml, chemins locaux).
PT=$1; M=$2; S=$3; mkdir -p "$S"; export HF_HUB_OFFLINE=1
d(){ [ -s "$S/$1.wav" ] || "$PT" generate -q --config "$M/fr.yaml" --temperature ${4:-0.6} --sampler-decode-steps ${5:-1} --voice "$M/embeddings/$2.safetensors" --text "$3" --output-path "$S/$1.wav"; }
# la blague, dite par un grand-père jovial, la voix prise de la gorge (demandes de l'utilisateur, 24/12/2026) : trois prises, de plus en
# plus libres, calculées plus finement (8 pas) ; fabriquer.py dit laquelle est retenue et la retravaille
for v in giovanni javert; do for t in 7 9; do
 d gp-$v-question-$t $v "Eh ben ! C'est qui, ce garçon ?" 0.$t 8
 d gp-$v-chute1-$t $v "Ah, mon p'tit gars ! Au moins, t'as frappé avant d'entrer !" 0.$t 8
 d gp-$v-chute2-$t $v "Eh, mon p'tit gars ! La porte, faut la pousser. Pas la tuer !" 0.$t 8
 d gp-$v-chute3-$t $v "Allez, servez-y un lait, avant qu'y s'attaque aux murs !" 0.$t 8
done; done
for v in giovanni javert paul estelle; do d $v-sante $v "Santé !"; done
d estelle-salut estelle "Ah, bonsoir mon petit !"; d javert-salut javert "Eh, salut gamin !"; d paul-salut paul "Entre, entre, reste pas dehors !"; d giovanni-salut giovanni "Viens t'asseoir avec nous !"
d giovanni-mille giovanni "Dans le mille !"; d paul-mille paul "Oh, bien joué !"
d paul-c1 paul "Tu l'as goûtée, la nouvelle bière ?"; d giovanni-c1 giovanni "Elle est bonne. Mais elle cogne !"
d paul-c2 paul "Et ta vache, elle va mieux ?"; d giovanni-c2 giovanni "Ma vache ? Elle va mieux que moi !"
d paul-c3 paul "Moi, je te dis qu'il va pleuvoir demain."; d giovanni-c3 giovanni "Avec mes genoux, je le sais avant les nuages."
d paul-c4 paul "Ils font un de ces vacarmes, là-dedans."; d giovanni-c4 giovanni "De mon temps, on buvait moins, et on chantait mieux."
