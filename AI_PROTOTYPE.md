# Prototipo AI gratuito — Koin 1.1.6, build 10

## Flusso disponibile

Statistiche → Analisi AI · Prova → Prova.

1. Scegli Tre mesi completi oppure Dati incompleti e rimborsi.
2. Koin calcola la tabella e mostra eventuali problemi dei dati.
3. Usa Copia richiesta e Apri AI Studio. L'app Android apre il browser esterno;
   non apre il servizio nella WebView che contiene l'archivio personale.
4. In una nuova Chat scegli un modello gratuito disponibile nel tuo account e incolla
   la richiesta. Fermati se viene richiesto un pagamento.
5. Copia la risposta JSON completa prodotta con questa richiesta e incollala nel
   campo Risposta di AI Studio. Premi Mostra risposta breve.

Questo è un laboratorio con dati fittizi: non effettua chiamate AI automatiche,
non contiene chiavi e non attiva fatturazione. Non mostra una risposta locale
precompilata fingendo che provenga dall'AI. La risposta incollata è identificata
come testo AI da verificare. Non viene salvata nell'archivio personale.

## Dati e calcoli

- 63 movimenti nel primo esempio, 29 nel secondo: i due casi già verificati nelle prove precedenti.
- Importi elaborati in centesimi interi in `koin-ai-analysis.js`.
- Periodi senza dati distinti da periodi completi con zero entrate e periodi parziali.
- Rimborsi di cassa separati dalle altre entrate nel mese di incasso.
- Trasferimenti e righe escluse non entrano nei totali.
- Le divisioni valide non duplicano la spesa; quelle errate conservano il movimento
  valido in Da classificare. Importi mancanti e date impossibili non vengono inventati.
- Le regole sono quelle di questo laboratorio: non modificano le statistiche
  personali o introducono un collegamento rimborsi nell'archivio dell'app.

`koin-ai-demo.js` contiene soltanto esempi fittizi. `koin-ai-lab.js` usa questi esempi,
non legge `moves`, note, descrizioni, allegati o localStorage. La richiesta è costruita
da una lista esplicita di aggregati; non comprende ID delle operazioni o riferimenti
del rimborso. Una prova automatica inserisce dati personali sintetici nell'archivio
e verifica che non compaiano nella richiesta e non vengano modificati.

## Risposte brevi

La richiesta chiede JSON con caseId, summary, observations, action e question.
Sono ammesse al massimo tre osservazioni e 180 parole complessive nel contenuto.
Koin accetta anche il blocco JSON tra delimitatori Markdown, rifiuta JSON errato,
campi aggiuntivi, risposte troppo lunghe o relative all'altro caso. I testi vengono
visualizzati con textContent e non eseguiti come HTML. La validazione controlla
formato e lunghezza, non certifica la correttezza semantica del testo AI.

Le cifre autorevoli restano nella tabella calcolata da Koin. Cambiare caso cancella
la risposta del caso precedente; cambiare il testo incollato nasconde la vecchia
risposta fino a una nuova conferma. Non sono presenti chat libera, salvataggi nel
backup, processi in background o invii dei movimenti reali.

## Verifiche

```sh
node --test tests/*.test.cjs
node tests/browser-smoke.cjs
node tests/ai-browser-smoke.cjs
```

I test browser richiedono Playwright come indicato in DEVELOPMENT.md.
Il workflow GitHub esegue entrambe le suite browser; il workflow Android compila
APK/AAB firmati ed esegue lint prima della consegna. L'apertura del browser e la
copia negli appunti vanno confermate sul telefono.

## Costo e limite della prova

Il passaggio attraverso AI Studio è manuale e dipende dai modelli e dalle quote
gratuite disponibili nell'account dello sviluppatore. Non equivale a un'integrazione
API gratuita da distribuire al pubblico. I termini Gemini richiedono Paid Services
per i client API offerti agli utenti SEE, Svizzera e Regno Unito:
https://ai.google.dev/gemini-api/terms

Per un'integrazione automatica serviranno una scelta separata del servizio,
protezione delle credenziali, limiti e verifica del trattamento dei dati.
