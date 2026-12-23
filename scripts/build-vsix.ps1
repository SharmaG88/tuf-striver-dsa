$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Pkg = Get-Content (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
$Name = $Pkg.name
$Version = $Pkg.version
$Publisher = $Pkg.publisher
$DisplayName = $Pkg.displayName
$Description = $Pkg.description

$OutVsix = Join-Path $RepoRoot "$Name-$Version.vsix"
$StageRoot = Join-Path $env:TEMP ("vsix-stage-" + [guid]::NewGuid().ToString("N"))
$ExtDir = Join-Path $StageRoot "extension"

New-Item -ItemType Directory -Path $ExtDir -Force | Out-Null

$ItemsToCopy = @(
    "package.json",
    "README.md",
    "LICENSE.txt",
    "media",
    "data",
    "out",
    "browser-helper"
)

foreach ($Item in $ItemsToCopy) {
    $Src = Join-Path $RepoRoot $Item
    if (Test-Path $Src) {
        Copy-Item -Path $Src -Destination $ExtDir -Recurse -Force
    }
}

$ContentTypes = @"
<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>
  <Default Extension=".txt" ContentType="text/plain"/>
  <Default Extension=".md" ContentType="text/markdown"/>
  <Default Extension=".svg" ContentType="image/svg+xml"/>
  <Default Extension=".js" ContentType="application/javascript"/>
</Types>
"@
[System.IO.File]::WriteAllText((Join-Path $StageRoot "[Content_Types].xml"), $ContentTypes, [System.Text.Encoding]::UTF8)

$Manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="$Name" Version="$Version" Publisher="$Publisher"/>
    <DisplayName>$DisplayName</DisplayName>
    <Description xml:space="preserve">$Description</Description>
    <Tags>takeuforward,striver,a2z,sde-sheet,dsa,cpp,antigravity</Tags>
    <Categories>Education,Programming Languages,Other</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.85.0"/>
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/media/icon.svg</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/media/icon.svg" Addressable="true"/>
  </Assets>
</PackageManifest>
"@
[System.IO.File]::WriteAllText((Join-Path $StageRoot "extension.vsixmanifest"), $Manifest, [System.Text.Encoding]::UTF8)

if (Test-Path $OutVsix) {
    Remove-Item $OutVsix -Force
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($StageRoot, $OutVsix)
Remove-Item $StageRoot -Recurse -Force

Write-Host "Built VSIX: $OutVsix"
Get-Item $OutVsix | Select-Object Name, Length
