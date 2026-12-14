# Release do app Android nativo (apps/cqntrack_android) no GitHub Releases.
#
# Pré-requisito: a versão nova (versionCode/versionName em app/build.gradle.kts)
# e as mudanças do app já COMMITADAS e ENVIADAS ao GitHub — este script não
# commita nada; ele compila, testa, cria a tag e publica o APK.
#
# Por padrão publica como PRÉ-RELEASE: o atualizador do app (releases/latest) e o
# botão "Baixar APK" do site não enxergam pré-releases, então ninguém recebe a
# versão antes do seu teste no celular. Depois de testar, promova com o comando
# mostrado no fim (ou rode de novo com -Promote).
#
# Uso (a partir da raiz do cqntrack):
#   powershell -ExecutionPolicy Bypass -File scripts\release-android.ps1 -Version 1.6.1
#   powershell -ExecutionPolicy Bypass -File scripts\release-android.ps1 -Version 1.6.1 -Promote

param(
  [Parameter(Mandatory = $true)][string]$Version,
  # Só promove uma pré-release já publicada a versão oficial (não compila nada).
  [switch]$Promote,
  # Responde "sim" às confirmações (para rodar sem interação, ex.: num script maior).
  [switch]$Yes
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$android = Join-Path $repoRoot "apps\cqntrack_android"
$apk = Join-Path $android "app\build\outputs\apk\release\app-release.apk"
$repo = "lucasclf/cqntrack"
$tag = "v$Version"

function Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Check($what) { if ($LASTEXITCODE -ne 0) { throw "$what falhou (código $LASTEXITCODE)" } }
function Confirm($msg) {
  if ($Yes) { Write-Host "$msg [s/N]: s (-Yes)"; return }
  $answer = Read-Host "$msg [s/N]"
  if ($answer -notmatch '^[sS]') { throw "Parado por você. Nada além do que já foi feito mudou." }
}

if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Versão inválida: '$Version' (use o formato 1.6.1)." }
Set-Location $repoRoot

if ($Promote) {
  Step "Promovendo $tag a versão oficial"
  Confirm "O site e o aviso de atualização do app passam a oferecer $tag. Continuar?"
  gh release edit $tag --repo $repo --prerelease=false --latest --title $tag --notes "Versão $Version."
  Check "gh release edit"
  Write-Host "$tag agora é a versão oficial." -ForegroundColor Green
  exit 0
}

Step "1/4 Conferências"
gh auth status
Check "gh auth status (instale o GitHub CLI e rode 'gh auth login')"
if (-not (Test-Path (Join-Path $android "app\keystore.properties"))) {
  throw "Sem app\keystore.properties: o APK sairia sem assinatura e não instalaria por cima do atual."
}
$gradle = Get-Content (Join-Path $android "app\build.gradle.kts") -Raw
if ($gradle -notmatch "versionName = `"$([regex]::Escape($Version))`"") {
  throw "app/build.gradle.kts não está com versionName = `"$Version`". Suba versionCode e versionName e commite antes."
}
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne "main") { throw "Você está no branch '$branch', não no main." }
# Só o que importa para o APK precisa estar commitado; arquivos soltos (qa/) não atrapalham.
$dirty = git status --porcelain --untracked-files=no
if ($dirty) { throw "Há mudanças não commitadas em arquivos versionados. Commite (e envie) antes do release." }
git fetch origin
Check "git fetch"
$ahead = (git rev-list --count "origin/main..HEAD").Trim()
$behind = (git rev-list --count "HEAD..origin/main").Trim()
if ($ahead -ne "0") { throw "Há $ahead commit(s) locais não enviados. Rode 'git push' antes." }
if ($behind -ne "0") { throw "O main local está $behind commit(s) atrás do GitHub. Rode 'git pull' antes." }
if (git tag --list $tag) { throw "A tag $tag já existe." }

Step "2/4 Testes unitários + APK assinado (release)"
foreach ($jdk in @("$env:USERPROFILE\.jdks\corretto-21.0.6", "C:\Program Files\Android\Android Studio\jbr")) {
  if (Test-Path (Join-Path $jdk "bin\java.exe")) { $env:JAVA_HOME = $jdk; break }
}
Write-Host "JAVA_HOME = $env:JAVA_HOME"
Set-Location $android
.\gradlew.bat testDebugUnitTest assembleRelease --no-daemon
Check "gradle (testes ou build)"
if (-not (Test-Path $apk)) { throw "APK não encontrado em $apk" }
Write-Host ("APK: {0:N1} MB" -f ((Get-Item $apk).Length / 1MB)) -ForegroundColor Green
Set-Location $repoRoot

Step "3/4 Tag $tag"
Confirm "Criar e enviar a tag $tag (aponta para o commit atual do main)?"
git tag $tag
Check "git tag"
git push origin $tag
Check "git push tag"

Step "4/4 Pré-release no GitHub"
# O asset precisa se chamar cqntrack.apk: é o nome usado pelo link "Baixar APK" do site.
$upload = Join-Path ([IO.Path]::GetTempPath()) "cqntrack.apk"
Copy-Item $apk $upload -Force
Confirm "Publicar $tag como PRÉ-RELEASE (ninguém recebe aviso de atualização ainda)?"
gh release create $tag $upload --repo $repo --prerelease --title "$tag (teste)" --notes "Versão de teste $Version (pré-release)."
Check "gh release create"
Remove-Item $upload

Write-Host @"

Pronto. Baixe no celular para testar:
  https://github.com/$repo/releases/download/$tag/cqntrack.apk

Depois de testar, torne esta a versão oficial:
  powershell -ExecutionPolicy Bypass -File scripts\release-android.ps1 -Version $Version -Promote
"@ -ForegroundColor Green
