param(
    [switch]$BuildFirst
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Pkg = Get-Content (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
$VsixPath = Join-Path $RepoRoot "$($Pkg.name)-$($Pkg.version).vsix"

if ($BuildFirst -or -not (Test-Path $VsixPath)) {
    Write-Host "Building VSIX package..."
    & (Join-Path $RepoRoot "scripts\build-vsix.ps1")
}

$Candidates = @(
    "$env:LOCALAPPDATA\Programs\Antigravity IDE\bin\antigravity-ide.cmd",
    "D:\Antigravity IDE\bin\antigravity-ide.cmd",
    "antigravity-ide",
    "antigravity",
    "$env:LOCALAPPDATA\Programs\Microsoft VS Code\bin\code.cmd",
    "code"
)

$Installed = $false
foreach ($Cli in $Candidates) {
    $Resolved = Get-Command $Cli -ErrorAction SilentlyContinue
    if ($Resolved -or (Test-Path $Cli)) {
        Write-Host "Installing TUF Striver DSA into $Cli..."
        & $Cli --install-extension $VsixPath --force
        if ($LASTEXITCODE -eq 0) {
            $Installed = $true
        }
    }
}

if (-not $Installed) {
    Write-Error "Neither Antigravity IDE nor VS Code CLI was found in PATH. Install $VsixPath manually from Extensions -> Install from VSIX."
}

Write-Host "Done! Reload your IDE window if TUF Striver DSA does not appear immediately."
