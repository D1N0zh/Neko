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
- `./gradlew assembleDebug`

APK previsto:
`app/build/outputs/apk/debug/app-debug.apk`

## Nota PDF
La versione web attuale usa PDF.js da cdnjs. L'app Android ha il permesso INTERNET,
quindi il parsing PDF funziona con connessione. Un passaggio successivo consigliato
è includere PDF.js localmente per rendere l'import completamente offline.

## Prossimi step nativi
1. Test reale import PDF e persistenza.
2. Export CSV/backup con Storage Access Framework nativo.
3. Eventuale blocco biometrico/PIN.


## GitHub Actions
Il workflow `Build Koin APK and AAB` genera `Koin.apk` su GitHub. Vedi la [guida alla build](GITHUB_BUILD_GUIDE.md).
