################################################################################
# E-Shopy Rider — Build, Commit & GitHub Release Script
# Run from the repo root:  .\scripts\build-and-release-rider.ps1
################################################################################
$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."

$VERSION      = "1.0.2"
$VERSION_CODE = "102"
$TAG          = "rider-v$VERSION"
$APK_NAME     = "EShopyRider-$VERSION.apk"
$GH           = "C:\Program Files\GitHub CLI\gh.exe"
$JAVA_HOME    = "C:\Program Files\Java\jdk-21.0.12"
$ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"

Write-Host "`n=== Step 1: pnpm build (Vite) ===" -ForegroundColor Cyan
Set-Location apps/delivery
pnpm run build
Set-Location "$PSScriptRoot\.."

Write-Host "`n=== Step 2: Capacitor sync (web → Android) ===" -ForegroundColor Cyan
Set-Location apps/delivery
npx cap sync android --no-open
Set-Location "$PSScriptRoot\.."

Write-Host "`n=== Step 3: Gradle assembleRelease ===" -ForegroundColor Cyan
$gradlew = "apps\delivery\android\gradlew.bat"
$env:JAVA_HOME = $JAVA_HOME
$env:ANDROID_HOME = $ANDROID_HOME

& $gradlew -p apps\delivery\android assembleRelease
if ($LASTEXITCODE -ne 0) { throw "Gradle build failed (exit $LASTEXITCODE)" }

$apkSrc = Get-ChildItem "apps\delivery\android\app\build\outputs\apk\release\" -Filter "*.apk" | Select-Object -First 1
if (-not $apkSrc) { throw "No APK found after build!" }

$apkDest = "apps\delivery\android\app\build\outputs\apk\release\$APK_NAME"
Copy-Item $apkSrc.FullName $apkDest -Force
Write-Host "APK ready: $apkDest" -ForegroundColor Green

Write-Host "`n=== Step 4: Git commit & push ===" -ForegroundColor Cyan
git add -A
git commit -m "feat(rider): v$VERSION — fix alarm audio stream, overlay permission UX, app release store"
git push origin main

Write-Host "`n=== Step 5: Create GitHub Release ===" -ForegroundColor Cyan
# Delete existing tag/release if any
& $GH release delete $TAG --yes 2>$null
git tag -d $TAG 2>$null
git push origin ":refs/tags/$TAG" 2>$null

$releaseNotes = @"
## E-Shopy Rider v$VERSION (build $VERSION_CODE)

### Bug Fixes
- **Bell sound not playing** — switched audio stream from RING to ALARM so the alert rings at full volume even in Silent/Vibrate mode. Auto-raises alarm volume to 50% if the user had it at 0.
- **WebView was silencing its own bell** — the React side no longer calls stopRinging when it opens; it lets the native service keep playing uninterrupted.
- **Notification channel updated** (v3→v4) so Android recreates the channel with the new ALARM audio attributes.

### Permissions
- **Display over other apps now non-blocking** — if Full-Screen Intents (Android 14+) is granted, Overlay is treated as optional so riders on sideloaded APKs aren't locked out.
- **New "Blocked?" help panel** — shows step-by-step "Allow restricted settings" instructions (⋮ menu in App Info) when Overlay is OS-blocked.
"@

& $GH release create $TAG $apkDest `
    --title "E-Shopy Rider v$VERSION" `
    --notes $releaseNotes `
    --repo ornateinteriord/e-comm

Write-Host "`n=== Done! Release $TAG published ===" -ForegroundColor Green
Write-Host "APK download: https://github.com/ornateinteriord/e-comm/releases/tag/$TAG" -ForegroundColor Cyan
