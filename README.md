# Koin Finance Manager per Android

App Android per gestire movimenti, budget e ricorrenze.

## Cosa contiene
- Interfaccia Koin in `app/src/main/assets/`
- WebView Android con JavaScript e localStorage/DOM storage
- selettore file Android per l'importazione PDF
- icona Koin per tutte le densità Android
- package: `com.neko.finance`
- minSdk 26, targetSdk 36
- Home Edit con pressione prolungata, riordino drag-and-drop e ordine salvato in locale

## Build
Aprire la cartella in Android Studio e lasciare sincronizzare Gradle.
Poi:
- Build > Build APK(s)
oppure
- `gradle assembleDebug` (con Gradle 8.11.1 disponibile e firma locale configurata)

APK previsto:
`app/build/outputs/apk/debug/app-debug.apk`

## PDF e file
PDF.js e il relativo worker sono inclusi negli asset dell'app. L'importazione PDF
non richiede una CDN. CSV e backup vengono salvati attraverso il selettore Android.
Gli allegati restano sul dispositivo e non sono inclusi nel backup JSON.

## Sviluppo e controlli
Vedi [DEVELOPMENT.md](DEVELOPMENT.md) per moduli, test automatici e verifiche su dispositivo.

## Prototipo AI
Nelle Statistiche è disponibile un laboratorio con due casi fittizi, calcoli locali
e passaggio manuale a Google AI Studio. Vedi [AI_PROTOTYPE.md](AI_PROTOTYPE.md).


## GitHub Actions
Il workflow `Build Koin APK and AAB` genera `Koin.apk` su GitHub. Vedi la [guida alla build](GITHUB_BUILD_GUIDE.md).
