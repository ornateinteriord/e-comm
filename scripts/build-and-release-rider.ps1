################################################################################
# E-Shopy Rider — Build, Sign, Commit & GitHub Release Script
# Run from the repo root:  .\scripts\build-and-release-rider.ps1
################################################################################
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."

$VERSION      = "1.0.5"
$VERSION_CODE = "105"
$TAG          = "$VERSION"
$APK_NAME     = "EShopyRider-$VERSION.apk"
$GH           = "C:\Program Files\GitHub CLI\gh.exe"
$JAVA_HOME    = "C:\Program Files\Java\jdk-21.0.12"
$ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$BUILD_TOOLS  = "$ANDROID_HOME\build-tools\36.0.0"

Write-Host "`n=== Step 1: pnpm build (Vite) ===" -ForegroundColor Cyan
Set-Location apps/delivery
pnpm run build
Set-Location "$PSScriptRoot\.."

Write-Host "`n=== Step 2: Capacitor sync (web -> Android) ===" -ForegroundColor Cyan
Set-Location apps/delivery
npx cap sync android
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
git commit -m "feat(rider): v$VERSION — release build"
git push origin main

Write-Host "`n=== Step 5: Create GitHub Release ===" -ForegroundColor Cyan
& $GH release delete $TAG --yes --repo ornateinteriord/e-comm 2>$null
git tag -d $TAG 2>$null
git push origin ":refs/tags/$TAG" 2>$null

$releaseNotes = @"
## Delivery Rider App v$VERSION (versionCode $VERSION_CODE)

Configured for https://api-geteway.vercel.app

### Fixes in v$VERSION
- **Bell audio not playing** — always uses ``USAGE_ALARM`` stream (audible even in Silent/Vibrate mode) and auto-raises alarm volume if at 0.
- **WebView silencing native bell** — ``startOrderBellAlert`` on native no longer cuts off the background service's ringtone.
- **Updated notification channel** (``v3`` -> ``v4``) so Android recreates the channel with Alarm audio attributes.
- **Display over other apps UX** — non-blocking on Android 14+ when Full-Screen Intents is granted, plus a **"Blocked?"** help panel showing ``App Info -> ⋮ -> Allow restricted settings``.
- **Local MapLibre bundle** — bundled locally so route maps work cleanly in Android WebView.
"@

& $GH release create $TAG $finalApk `
    --title "Delivery Rider App v$VERSION" `
    --notes $releaseNotes `
    --target main `
    --repo ornateinteriord/e-comm

Write-Host "`n=== Done! Release $TAG published ===" -ForegroundColor Green
Write-Host "APK download: https://github.com/ornateinteriord/e-comm/releases/tag/$TAG" -ForegroundColor Cyan
