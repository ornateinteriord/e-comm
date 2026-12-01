################################################################################
# E-Shopy Rider — Build, Sign, Commit & GitHub Release Script
# Run from the repo root:  .\scripts\build-and-release-rider.ps1
################################################################################
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."

$VERSION      = "1.0.7"
$VERSION_CODE = "107"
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
- **New E-Shopy Rider App Icon** — updated Android Adaptive, Round & Legacy launcher icons plus Web/PWA favicons from 'Shophy Fast Delivery Icon.png'.
- **Native APK Update Cache Cleanup** — automatically deletes installed APK cache files on boot and resets update state cleanly so the 'Install Update' button never stays stuck after updating.
- **No More Recurring Lockscreen Permission Gates** — on Android 14+, keeping Display Over Other Apps (Overlay) allowed satisfies lockscreen order alerts across APK updates even if Full-Screen Intent resets.
- **Strict Profile & KYC Locking** — prevents tampering with saved profile/bank details and uploaded/verified KYC documents; empty fields lock once saved, with Rejected KYC re-upload & Resubmit support.
- **End-to-End Rider Support & Queries** — raise tickets with photo attachments for order issues, COD/payouts, app bugs, or locked profile update requests and chat with Support live.
- **GPS Location Settings Recovery** — tapping GPS Off / Enable GPS opens Android Location Settings directly when device GPS is turned off.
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
