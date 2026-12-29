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

    Write-Host "1/3 Building React + TypeScript + Tailwind production bundle..." -ForegroundColor Cyan
    npm run build

    Write-Host "2/3 Copying dist/ into desktop/web/ for Go embed..." -ForegroundColor Cyan
    $WebDir = Join-Path $RootDir "desktop\web"
    if (Test-Path $WebDir) { Remove-Item -Recurse -Force $WebDir }
    Copy-Item -Recurse -Force (Join-Path $RootDir "dist") $WebDir

    $ReleaseDir = Join-Path $RootDir "release"
    if (-not (Test-Path $ReleaseDir)) { New-Item -ItemType Directory -Path $ReleaseDir | Out-Null }

    Write-Host "3/3 Compiling self-contained Windows x64 executable..." -ForegroundColor Cyan
    Push-Location (Join-Path $RootDir "desktop")
    $env:GOOS = "windows"
    $env:GOARCH = "amd64"
    $env:CGO_ENABLED = "0"
    $OutExe = Join-Path $ReleaseDir "Cyient-DLM-Labor-Quote.exe"
    go build -ldflags="-H=windowsgui -s -w" -o $OutExe .
    Pop-Location

    Write-Host ""
    Write-Host "Build complete! Self-contained executable ready at:" -ForegroundColor Green
    Write-Host "  $OutExe" -ForegroundColor White
}
finally {
    Pop-Location
}
