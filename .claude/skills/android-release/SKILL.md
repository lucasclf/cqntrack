---
name: android-release
description: Builda, testa e publica o app Android NATIVO do cqntrack (apps/cqntrack_android, Kotlin/Compose) no GitHub Releases, como pré-release para teste e depois como versão oficial. Use ao preparar uma nova versão do APK, ao testar uma mudança do app no emulador, ou ao depurar um problema do app via logcat.
---

# Build e release do app Android nativo

`apps/cqntrack_android` é um app **nativo** (Kotlin/Compose/Hilt/Retrofit) — não empacota o
`cqntrack_fe` (o wrapper Capacitor antigo, `apps/cqntrack_mobile`, foi removido). Ele consome a
mesma API REST do backend e faz login no **cqn-login** (`ApiConfig.AUTH_BASE_URL`,
`https://login.cqn.xyz.br`), com token Bearer.

## 1. Versão

`versionCode` (inteiro, sempre +1) e `versionName` (semver) ficam em
`apps/cqntrack_android/app/build.gradle.kts`. A tag do git é `v<versionName>`.

- Correção: `1.6.0 → 1.6.1`. Funcionalidade nova: `1.6.1 → 1.7.0`.
- Commite e envie a mudança de versão **junto** com as mudanças do app antes do release
  (`release-android.ps1` recusa rodar com coisa não commitada ou não enviada).

## 2. JDK

Use, na ordem de preferência já validada nesta máquina (o script já faz isso sozinho):

```powershell
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\corretto-21.0.6"
# ou: C:\Program Files\Android\Android Studio\jbr
```

Se o build falhar por certificado SSL ausente no keystore do JDK, já foi resolvido antes copiando
`cacerts`/`tzdb.dat` do JDK Eclipse Adoptium para o Corretto — cheque primeiro se o Corretto acima
já funciona direto antes de repetir esse debug.

## 3. Testes e build

```powershell
cd apps\cqntrack_android
.\gradlew.bat testDebugUnitTest            # testes unitários (JUnit 5) de todos os módulos
.\gradlew.bat assembleDebug                 # APK de debug
.\gradlew.bat assembleRelease               # APK assinado (precisa de app\keystore.properties)
```

`app\keystore.properties` e `app\cqntrack-release.keystore` ficam **só nesta máquina** (estão no
`.gitignore`). Sem eles o `assembleRelease` gera um APK sem assinatura, que não instala por cima da
versão atual. APK em `app\build\outputs\apk\release\app-release.apk`.

## 4. Testar no emulador

```bash
SDK="/c/Users/lucas/AppData/Local/Android/Sdk"
"$SDK/emulator/emulator.exe" -list-avds
nohup "$SDK/emulator/emulator.exe" -avd Galaxy_S24 -no-snapshot-load &
"$SDK/platform-tools/adb.exe" devices        # espera aparecer "device" (não "offline")
"$SDK/platform-tools/adb.exe" install -r apps/cqntrack_android/app/build/outputs/apk/debug/app-debug.apk
```

Screenshot (Git Bash precisa de `MSYS_NO_PATHCONV=1`, senão `/sdcard/...` vira path Windows):

```bash
MSYS_NO_PATHCONV=1 "$SDK/platform-tools/adb.exe" shell screencap -p /sdcard/screen.png
MSYS_NO_PATHCONV=1 "$SDK/platform-tools/adb.exe" pull /sdcard/screen.png <scratchpad>/screen.png
```

Logs: `adb.exe logcat --pid=$(adb.exe shell pidof xyz.cqn.cqntrack)`.

## 5. Publicar (GitHub Releases)

```powershell
# compila, testa, cria a tag e publica como PRÉ-RELEASE (para testar no celular)
powershell -ExecutionPolicy Bypass -File scripts\release-android.ps1 -Version 1.6.1
# depois de testar: vira a versão oficial
powershell -ExecutionPolicy Bypass -File scripts\release-android.ps1 -Version 1.6.1 -Promote
```

Por que pré-release primeiro: o aviso de atualização do app (`UpdateApi` →
`GET repos/lucasclf/cqntrack/releases/latest`) e o botão "Baixar APK" do site
(`releases/latest/download/cqntrack.apk`) **ignoram pré-releases**. Ninguém recebe a versão antes do
teste; o link direto `releases/download/v<versão>/cqntrack.apk` funciona para você.

O asset precisa se chamar exatamente **`cqntrack.apk`** (o script cuida disso) — senão o link do
site quebra silenciosamente.

**Publicar é público, trate como deploy:** não rode sem confirmação explícita do usuário.

## Armadilhas já encontradas

- **Json não envia valores padrão** (`NetworkModule.provideJson()` não liga `encodeDefaults`). Um
  campo de request com valor padrão (`val x: Boolean = true`) **não vai no body** — o servidor usa o
  padrão dele. Campos que o servidor precisa receber não podem ter default; ver
  `AuthModelsSerializationTest` (foi o que fez a troca de senha não derrubar as outras sessões até a
  v1.6.0).
- **Comentário de bloco aninhado no Kotlin**: `/*` dentro de um KDoc `/** ... */` (ex.: escrever
  `/api/auth/*` num comentário) abre outro comentário e quebra a compilação com "Unclosed comment".
- **Hosts**: API do app em `ApiConfig.BASE_URL` (`api.track.cqn.xyz.br`), login em
  `ApiConfig.AUTH_BASE_URL` (`login.cqn.xyz.br`). O tracker não tem mais `/api/auth/*`.
