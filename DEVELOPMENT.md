# Sviluppo e verifiche Koin

## Base di questo intervento

Ultima build verificata su GitHub: run 48798261247, commit 4eed4a2,
versione 1.1.4, versionCode 8, ramo build/koin-csv-preview.
Questo intervento parte da quella versione. Nessun APK nuovo viene generato dai
controlli di regressione. Incrementare il versionCode prima della prossima distribuzione.

## Responsabilità del codice

- `koin-data.js`: lettura dell'archivio, validazione backup v11 e salvataggio con giornale di recupero.
- `koin-data-ui.js`: messaggi di errore, blocco delle modifiche in caso di archivio illeggibile e copia di recupero.
- `koin-movements.js`: validazione delle divisioni e totali mensili in centesimi interi.
- `manual-entry.js`: bozza e schermata del movimento manuale; salva tramite il servizio comune.
- `analysis-export.js`: CSV per analisi con intervallo di date.
- `koin-picker.js`: selettori e calendario.
- `i18n.js`: italiano e inglese.
- `index.html`: integrazione e restante logica dell'app. La separazione in moduli è iniziata,
  non è ancora completa; ricorrenze e riconciliazione import restano qui.

## Compatibilità e gestione degli errori

Le chiavi `micio_*` esistenti e il formato backup v11 restano compatibili. Non vengono
tradotti o riscritti i nomi personali. I backup precedenti possono omettere le sezioni
opzionali: queste ricevono valori predefiniti. Campi presenti ma non validi, versioni future,
ID duplicati, date impossibili e divisioni incoerenti vengono rifiutati prima di scrivere.

Prima di scrivere viene conservata una copia dei valori precedenti in
`koin_pending_save_v1`. Dopo una scrittura completata il giornale viene rimosso.
In caso di errore si ripristinano i valori precedenti; se l'app viene interrotta,
il recupero avviene alla lettura successiva. Il giornale richiede spazio temporaneo
aggiuntivo. Questo protegge dagli aggiornamenti parziali delle chiavi, non sostituisce
un backup esterno e non recupera dati eliminati dalle impostazioni Android.

Se l'archivio non è leggibile, l'app non lo sostituisce con un archivio vuoto:
mostra il recupero e consente di esportare `koin-recupero.json`. Questo è un file
diagnostico con dati personali grezzi, non un normale backup da importare. Conservarlo
privatamente e non inserirlo nel repository.

Un ripristino riuscito azzera selezioni e vecchie azioni Annulla. La cancellazione
degli allegati parte soltanto dopo il salvataggio riuscito della cancellazione dati.
Gli allegati non sono ancora inclusi nel backup JSON; non è stata introdotta una
transazione unica tra archivio web e file Android.

## Test automatici

Con Node.js 22:

```sh
node --test tests/*.test.cjs
```

Copertura: backup vecchi/v11, campi personali, errori di schema, rollback a ogni
scrittura, ripresa dopo interruzione, JSON danneggiato, centesimi, divisioni e CSV.

Per i test browser, installare Playwright e Chromium nell'ambiente di sviluppo:

```sh
npm install --no-save playwright@1.62.1
npx playwright install chromium
node tests/browser-smoke.cjs
```

In alternativa `KOIN_PLAYWRIGHT_MODULE` può indicare il modulo già disponibile.
`KOIN_SCREENSHOTS` indica la cartella facoltativa degli screenshot. I test avviano un
server temporaneo su localhost e usano solo archivi sintetici in profili isolati.
Verificano italiano/inglese, temi, export e ripristino reali, errore di scrittura,
persistenza dopo reload, Annulla, riconciliazione uno a uno, ricorrenze, movimento
manuale, callback tastiera e copia di recupero.

`Koin regression checks` esegue questi controlli nelle PR e sui rami `harden/**`.
Il workflow Android esegue i test dati/CSV prima di compilare i pacchetti.

## Verifiche prima di consegnare un APK

1. Eseguire i test automatici; controllare build Android e lint sul commit da distribuire.
2. Aggiornare un'installazione esistente senza disinstallare: dati, categorie, note e budget devono restare presenti.
3. Aprire tastiera in ricerca e movimento manuale: barra inferiore nascosta, campi raggiungibili, barra ripristinata alla chiusura.
4. Salvare un movimento diviso, verificare totale e categorie in Home, Statistiche e dopo riavvio.
5. Esportare un backup e provarne il ripristino su un archivio di test; verificare anche il rifiuto di un file non valido.
6. Importare un PDF reale e reimportarlo: controllare riconciliazione e assenza di duplicati indesiderati.
7. Provare selettori, allegati, esportazione Android e Indietro nei due temi; ripetere su Android 16 se disponibile.

I test Chromium non certificano la WebView del telefono, la tastiera Android o le
finestre native. Occorre la verifica sul dispositivo prima di dichiarare pronta una release.
