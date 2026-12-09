################################################################################
# E-Shopy Rider — Build, Sign, Commit & GitHub Release Script
# Run from the repo root:  .\scripts\build-and-release-rider.ps1
################################################################################
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."

$VERSION      = "1.0.8"
$VERSION_CODE = "108"
$TAG          = "$VERSION"
$APK_NAME     = "EShopyRider-$VERSION.apk"
$GH           = "C:\Program Files\GitHub CLI\gh.exe"
$JAVA_HOME    = "C:\Program Files\Java\jdk-21.0.12"
$ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$BUILD_TOOLS  = "$ANDROID_HOME\build-tools\36.0.0"

Write-Host "`n=== Step 1: pnpm build (Vite) ===" -ForegroundColor Cyan
Set-Location apps/delivery
$env:NODE_OPTIONS = "--max-old-space-size=4096"
pnpm run build
if ($LASTEXITCODE -ne 0) { throw "Vite build failed (exit $LASTEXITCODE)" }
Set-Location "$PSScriptRoot\.."

Write-Host "`n=== Step 2: Capacitor sync (web -> Android) ===" -ForegroundColor Cyan
Set-Location apps/delivery
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw "Capacitor sync failed (exit $LASTEXITCODE)" }
Set-Location "$PSScriptRoot\.."

Write-Host "`n=== Step 3: Gradle assembleRelease + Zipalign + Sign ===" -ForegroundColor Cyan
$gradlew = "apps\delivery\android\gradlew.bat"
$env:JAVA_HOME = $JAVA_HOME
$env:ANDROID_HOME = $ANDROID_HOME

& $gradlew -p apps\delivery\android assembleRelease
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed (exit $LASTEXITCODE)" }

$releaseDir = "apps\delivery\android\app\build\outputs\apk\release"
$unsignedApk = "$releaseDir\app-release-unsigned.apk"
$signedApk   = "$releaseDir\app-release-signed.apk"
$alignedApk  = "$releaseDir\app-release-aligned.apk"
$finalApk    = "$releaseDir\$APK_NAME"

if (Test-Path $unsignedApk) {
    & "$BUILD_TOOLS\zipalign.exe" -f -p 4 $unsignedApk $alignedApk
    if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

    $keystore = "$env:USERPROFILE\.android\debug.keystore"
    & "$BUILD_TOOLS\apksigner.bat" sign `
        --ks $keystore `
        --ks-key-alias androiddebugkey `
        --ks-pass pass:android `
        --key-pass pass:android `
        --out $finalApk `
        $alignedApk
    if ($LASTEXITCODE -ne 0) { throw "apksigner failed" }
} elseif (Test-Path $signedApk) {
    Copy-Item $signedApk $finalApk -Force
} else {
    $apkSrc = Get-ChildItem $releaseDir -Filter "*.apk" | Select-Object -First 1
    if (-not $apkSrc) { throw "No APK found after build!" }
    Copy-Item $apkSrc.FullName $finalApk -Force
}

Write-Host "Signed APK ready: $finalApk" -ForegroundColor Green

Write-Host "`n=== Step 4: Git commit & push ===" -ForegroundColor Cyan
git add -A
$pendingCommit = git status --porcelain
if ($pendingCommit) {
    git commit -m "feat(rider): v$VERSION — release build"
    if ($LASTEXITCODE -ne 0) { throw "git commit failed" }
}
git push origin main
if ($LASTEXITCODE -ne 0) { throw "git push failed" }

Write-Host "`n=== Step 5: Create GitHub Release ===" -ForegroundColor Cyan
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
& $GH release delete $TAG --yes --repo ornateinteriord/e-comm 2>$null | Out-Null
git tag -d $TAG 2>$null | Out-Null
git push origin ":refs/tags/$TAG" 2>$null | Out-Null
$ErrorActionPreference = $prevEap

$releaseNotes = @"
## Delivery Rider App v$VERSION (versionCode $VERSION_CODE)

Configured for https://api-geteway.vercel.app

### What's New & Fixed in v$VERSION
- **Custom E-Shopy Rider Launch Splash Screen** — replaced the default Capacitor blue cross splash drawables and Android 12+ SplashScreen icon with the E-Shopy Rider logo.
- **Single-Device Session Lock (One Phone at a Time)** — prevents logging into the same rider account from a second phone while another session (especially Online / On Delivery) is active, with an Admin "Reset Device Lock" option for lost/switched phones.
- **Online & Active-Trip Sign-Out Guard** — blocks signing out while Online or on an active delivery assignment until trips are completed and duty is switched Offline.
- **Isolated Per-Rider Cache & Profile State** — clears React Query caches on login/register/logout and resets Profile/Bank inputs on rider switch.
- **Security & Stability Hardening** — disabled Android cloud backup (`allowBackup="false"`) so stale auth tokens don't restore across devices, stopped background order monitor cleanly on revoked sessions, and closed self-registration admin-override loophole.
"@

$notesFile = Join-Path $env:TEMP "rider-release-notes-$TAG.md"
Set-Content -Path $notesFile -Value $releaseNotes -Encoding UTF8

& $GH release create $TAG $finalApk `
    --title "Delivery Rider App v$VERSION" `
    --notes-file $notesFile `
    --target main `
    --repo ornateinteriord/e-comm
$ghExit = $LASTEXITCODE
Remove-Item $notesFile -Force -ErrorAction SilentlyContinue
if ($ghExit -ne 0) { throw "GitHub release create failed" }

Write-Host "`n=== Done! Release $TAG published ===" -ForegroundColor Green
Write-Host "APK download: https://github.com/ornateinteriord/e-comm/releases/tag/$TAG" -ForegroundColor Cyan
