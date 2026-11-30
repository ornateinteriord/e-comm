<#
.SYNOPSIS
  Smart E-Shopy Rider release tool: automatically chooses OTA Web Bundle vs Full APK Update.

.DESCRIPTION
  Compares git changes since the last APK tag against native Android boundaries:
    - apps/delivery/android/
    - apps/delivery/capacitor.config.ts
    - @capacitor/* dependencies in apps/delivery/package.json

  If any native path changed -> builds, zipaligns, signs & publishes a Full APK Release.
  Otherwise -> builds dist/, zips it, and publishes a silent OTA Web Bundle Release.

.EXAMPLES
  .\scripts\release-rider.ps1 -DryRun
  .\scripts\release-rider.ps1 -Mode auto -Notes "Fixed pickup screen layout"
  .\scripts\release-rider.ps1 -Mode ota -Notes "UI spacing fix"
  .\scripts\release-rider.ps1 -Mode apk -Notes "Updated native audio service"
#>
param(
    [ValidateSet("auto", "ota", "apk")]
    [string]$Mode = "auto",
    [string]$SinceTag = "",
    [string]$Notes = "",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
Set-Location "$PSScriptRoot\.."

$GH = "C:\Program Files\GitHub CLI\gh.exe"
$REPO = "ornateinteriord/e-comm"

git fetch --tags --quiet 2>$null

# Read current APK versionName & versionCode from build.gradle
$gradleText = Get-Content "apps/delivery/android/app/build.gradle" -Raw
$apkVerMatch = [regex]::Match($gradleText, 'versionName\s+"([^"]+)"')
$apkCodeMatch = [regex]::Match($gradleText, 'versionCode\s+(\d+)')
$apkVersion = $apkVerMatch.Groups[1].Value
$apkCode = [int]$apkCodeMatch.Groups[1].Value

# Find latest APK tag if -SinceTag was not provided
if (-not $SinceTag) {
    $allTags = git tag --sort=-v:refname | Where-Object { $_ -match '^\d+\.\d+\.\d+$' }
    $SinceTag = $allTags | Select-Object -First 1
}

function Test-NativeChanges {
    param([string]$BaseRef)
    if (-not $BaseRef) {
        return @{ NeedsApk = $true; Reasons = @("No prior APK tag found in git history") }
    }

    $committedChanges = @(git diff --name-only "$BaseRef..HEAD")
    $workingChanges   = @(git diff --name-only HEAD)
    $untrackedChanges = @(git ls-files --others --exclude-standard)
    $changedFiles = @($committedChanges + $workingChanges + $untrackedChanges | Where-Object { $_ } | Select-Object -Unique)
    $reasons = @()

    foreach ($f in $changedFiles) {
        if ($f -like "apps/delivery/android/*") {
            $reasons += "Native Android file changed: $f"
        } elseif ($f -eq "apps/delivery/capacitor.config.ts") {
            $reasons += "Capacitor native config changed: $f"
        } elseif ($f -eq "apps/delivery/package.json") {
            $pkgDiff = (git diff "$BaseRef" -- "apps/delivery/package.json") -join "`n"
            if ($pkgDiff -match '@capacitor/') {
                $reasons += "@capacitor/* dependency changed in apps/delivery/package.json"
            }
        }
    }

    return @{
        NeedsApk = ($reasons.Count -gt 0)
        Reasons  = $reasons
        ChangedFiles = $changedFiles
    }
}

$decision = Test-NativeChanges -BaseRef $SinceTag
$resolvedMode = $Mode
if ($Mode -eq "auto") {
    $resolvedMode = if ($decision.NeedsApk) { "apk" } else { "ota" }
}

Write-Host "`n==========================================" -ForegroundColor Cyan
Write-Host " E-Shopy Rider Smart Release Check" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Current APK Version : $apkVersion (versionCode $apkCode)"
Write-Host "Last APK Git Tag    : $(if ($SinceTag) { $SinceTag } else { '<none>' })"
Write-Host "Selected Mode       : $($resolvedMode.ToUpper()) (requested: $Mode)"
if ($decision.Reasons.Count -gt 0) {
    Write-Host "Native Change Triggers:" -ForegroundColor Yellow
    $decision.Reasons | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
} else {
    Write-Host "No native Android/Capacitor changes since $SinceTag -> safe for silent OTA!" -ForegroundColor Green
}

if ($DryRun) {
    Write-Host "`n[DryRun] Exiting without building or publishing." -ForegroundColor Magenta
    exit 0
}

if ($resolvedMode -eq "apk") {
    Write-Host "`nRunning Full APK build & release..." -ForegroundColor Cyan
    & "$PSScriptRoot\build-and-release-rider.ps1"
    exit $LASTEXITCODE
}

# --- OTA Web Bundle Release ---
# Determine next webBuild number from git ota-* tags for this native APK
$existingOtaTags = git tag | Where-Object { $_ -match "^ota-$apkCode-b(\d+)$" }
$maxWebBuild = 0
foreach ($t in $existingOtaTags) {
    if ($t -match "^ota-$apkCode-b(\d+)$") {
        $n = [int]$Matches[1]
        if ($n -gt $maxWebBuild) { $maxWebBuild = $n }
    }
}
$nextWebBuild = $maxWebBuild + 1
$webVersion = "$apkVersion+$nextWebBuild"
$otaTag = "ota-$apkCode-b$nextWebBuild"
$zipPath = "apps/delivery/dist-ota-$webVersion.zip"

Write-Host "`n=== Step 1: Build Vite web bundle ===" -ForegroundColor Cyan
Set-Location apps/delivery
$env:NODE_OPTIONS = "--max-old-space-size=4096"
pnpm run build
if ($LASTEXITCODE -ne 0) { throw "Vite build failed" }
Set-Location "$PSScriptRoot\.."

Write-Host "`n=== Step 2: Zip dist/ (excluding sourcemaps) -> $zipPath ===" -ForegroundColor Cyan
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$otaStage = "apps/delivery/.ota-stage"
if (Test-Path $otaStage) { Remove-Item $otaStage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $otaStage | Out-Null
Copy-Item "apps/delivery/dist/*" $otaStage -Recurse -Force
Get-ChildItem -Path $otaStage -Recurse -Filter "*.map" | Remove-Item -Force
Compress-Archive -Path "$otaStage/*" -DestinationPath $zipPath -Force
Remove-Item $otaStage -Recurse -Force

if (-not $Notes) {
    $Notes = "Silent React/UI OTA update ($webVersion) for Rider APK v$apkVersion+."
}

$releaseBody = @"
<!-- ota:minNative=$apkCode;webBuild=$nextWebBuild;webVersion=$webVersion -->
## E-Shopy Rider OTA Web Update $webVersion

- **Target Native APK:** v$apkVersion (Build $apkCode+)
- **OTA Web Build:** #$nextWebBuild
- **Type:** Silent Over-The-Air update (no APK reinstall required)

### Changes
$Notes
"@

Write-Host "`n=== Step 3: Publish GitHub OTA Release ($otaTag) ===" -ForegroundColor Cyan
& $GH release create $otaTag $zipPath `
    --title "Rider OTA $webVersion (min APK $apkCode)" `
    --notes $releaseBody `
    --target main `
    --repo $REPO
if ($LASTEXITCODE -ne 0) { throw "GitHub OTA release failed" }

Remove-Item $zipPath -Force -ErrorAction SilentlyContinue

Write-Host "`n=== OTA Release Published ===" -ForegroundColor Green
Write-Host "Tag: $otaTag | WebVersion: $webVersion | MinNativeBuild: $apkCode" -ForegroundColor Cyan
Write-Host "The auth-service will auto-sync this OTA bundle within 2 minutes (or click 'Fetch Latest from GitHub' in Admin -> Rider APK & OTA Releases)." -ForegroundColor Yellow
