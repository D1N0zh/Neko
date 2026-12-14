# Analisi AI locale in Koin

Apri Statistiche → Analisi AI · Prova e scegli un esempio fittizio. Koin calcola i totali, distingue i rimborsi dalle entrate e segnala dati mancanti o divisioni incoerenti. Il primo utilizzo richiede il download di Qwen3 0.6B INT4 (347 MB). Premi Analizza spese per generare il commento nella stessa schermata, anche offline dopo il download.

Il modello Qwen è distribuito con licenza Apache 2.0 dalla comunità LiteRT. Koin scarica la revisione fissata, confronta dimensione e SHA-256 prima di attivarla e conserva il modello nella memoria privata dell’app esclusa dal backup. Il runtime LiteRT-LM 0.18.1 usa la CPU. Le analisi lavorano su due esempi fittizi. Koin ricava i fatti già verificati e il modello li riformula. La tabella di Koin resta il riferimento per gli importi. Il commento AI può avere imprecisioni di linguaggio.

[Modello Qwen](https://huggingface.co/litert-community/Qwen3-0.6B-int4) · [LiteRT-LM](https://developers.google.com/edge/litert-lm/android)

I test Node verificano totali e testo dato al modello. I test Chromium simulano i passaggi tra app e runtime. La prova sul telefono verifica download, tempo di risposta e qualità del commento generato.
