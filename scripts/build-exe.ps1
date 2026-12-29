$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
Push-Location $RootDir

try {
    if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
        $DefaultGoBin = "C:\Program Files\Go\bin"
        if (Test-Path (Join-Path $DefaultGoBin "go.exe")) {
            $env:Path = "$DefaultGoBin;$env:Path"
        }
    }

    Write-Host "0/3 Stopping any running Cyient-DLM-Labor-Quote.exe process..." -ForegroundColor Cyan
    Get-Process -Name "Cyient-DLM-Labor-Quote" -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Milliseconds 300

    Write-Host "1/3 Building React + TypeScript + Tailwind production bundle..." -ForegroundColor Cyan
    npm run build
    if ($LASTEXITCODE -ne 0) {
        throw "npm run build failed with exit code $LASTEXITCODE"
    }
    if (-not (Test-Path (Join-Path $RootDir "dist\index.html"))) {
        throw "dist\index.html missing after npm run build"
    }

    Write-Host "2/3 Copying dist\* into desktop\web\ for Go embed..." -ForegroundColor Cyan
    $WebDir = Join-Path $RootDir "desktop\web"
    if (Test-Path $WebDir) { Remove-Item -Recurse -Force $WebDir }
    New-Item -ItemType Directory -Path $WebDir -Force | Out-Null
    Copy-Item -Recurse -Force (Join-Path $RootDir "dist\*") $WebDir

    if (-not (Test-Path (Join-Path $WebDir "index.html"))) {
        throw "desktop\web\index.html missing after copy (possible nested folder bug)"
    }
    $JsAssets = Get-ChildItem -Path (Join-Path $WebDir "assets") -Filter "*.js" -ErrorAction SilentlyContinue
    if (-not $JsAssets -or $JsAssets.Count -eq 0) {
        throw "No .js bundle found in desktop\web\assets after copy"
    }

    $ReleaseDir = Join-Path $RootDir "release"
    if (-not (Test-Path $ReleaseDir)) { New-Item -ItemType Directory -Path $ReleaseDir | Out-Null }

    $OutExe = Join-Path $ReleaseDir "Cyient-DLM-Labor-Quote.exe"
    if (Test-Path $OutExe) { Remove-Item -Force $OutExe }

    Write-Host "3/3 Compiling self-contained Windows x64 executable..." -ForegroundColor Cyan
    Push-Location (Join-Path $RootDir "desktop")
    $env:GOOS = "windows"
    $env:GOARCH = "amd64"
    $env:CGO_ENABLED = "0"
    go build -ldflags="-H=windowsgui -s -w" -o $OutExe .
    $GoExit = $LASTEXITCODE
    Pop-Location
    if ($GoExit -ne 0) {
        throw "go build failed with exit code $GoExit"
    }

    $ExeInfo = Get-Item $OutExe
    Write-Host ""
    Write-Host "Build complete! Self-contained executable ready at:" -ForegroundColor Green
    Write-Host "  $OutExe" -ForegroundColor White
    Write-Host ("  Size: {0:N0} bytes | Built: {1}" -f $ExeInfo.Length, $ExeInfo.LastWriteTime) -ForegroundColor Gray
}
finally {
    Pop-Location
}
