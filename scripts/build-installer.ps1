# PowerShell 7. Build from the verified portable package so the updater,
# portable EXE and installed app all run exactly the same game binary.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^v\d+\.\d+\.\d+$')][string] $Version,
    [string] $Directory = 'dist',
    [string] $WixPath = $env:WIX_BIN,
    [Guid] $TestFamily = [Guid]::Empty
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = (Resolve-Path -LiteralPath $Directory).Path
$installer = Join-Path $root 'installer'
$ico = Join-Path $root 'resources\desk-tycoon.ico'
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!$WixPath) { $WixPath = Join-Path $env:USERPROFILE '.nuget\packages\wix\3.14.1\tools' }
$candle = Join-Path $WixPath 'candle.exe'
$light = Join-Path $WixPath 'light.exe'
foreach ($tool in $candle, $light, $compiler) {
    if (!(Test-Path -LiteralPath $tool -PathType Leaf)) { throw "Missing build tool $tool" }
}
$versionNumber = $Version.Substring(1)
$test = $TestFamily -ne [Guid]::Empty
$family = [Guid]'c3df763d-0f8e-49fb-a798-710147c34232'
if ($test) {
    if ($TestFamily -eq $family) { throw 'Test package must not use the live product identity.' }
    $family = $TestFamily
}
$profileId = $family.ToString('N')
$productId = [Guid]::NewGuid().ToString('B').ToUpperInvariant()
$title = if ($test) { "Desk Tycoon QA $($profileId.Substring(0,8))" } else { '工位大亨' }
$filename = if ($test) { 'setup-test.exe' } else { 'desk-tycoon-setup-windows-x64.exe' }
$target = Join-Path $dir $filename
$archive = Join-Path $dir 'desk-tycoon-windows-x64.zip'
$exe = Join-Path $dir 'desk-tycoon.exe'
$hashes = Get-Content -LiteralPath (Join-Path $dir 'SHA256SUMS.txt')
foreach ($file in $archive, $exe) {
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
    if ($hashes -notcontains ($hash + '  ' + [IO.Path]::GetFileName($file))) { throw "Checksum mismatch for $file" }
}
$stage = Join-Path $dir ('setup-build-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -Path $stage -ItemType Directory
try {
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($name in 'desk-tycoon.exe', 'Three.js-LICENSE.txt', '快速开始.txt') {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($name), (Join-Path $stage $name))
        }
    } finally { $zip.Dispose() }
    if ((Get-FileHash -LiteralPath (Join-Path $stage 'desk-tycoon.exe')).Hash -ne (Get-FileHash -LiteralPath $exe).Hash) { throw 'Game EXE differs from archive.' }
    if ((& $exe -version | Out-String).Trim() -ne "Desk Tycoon $Version") { throw 'Release version does not match the game.' }
    $marker = Join-Path $stage 'desk-tycoon.install'
    [IO.File]::WriteAllLines($marker, @('DeskTycoon.Windows.v1', $profileId))
    $obj = Join-Path $stage 'Product.wixobj'
    $msi = Join-Path $stage 'DeskTycoon.msi'
    $defs = @("-dVersion=$versionNumber", "-dProfileId=$profileId", "-dFamilyId=$($family.ToString('B'))",
        "-dComponents=$($profileId.Substring(0,8))", "-dProductId=$productId", "-dTitle=$title",
        "-dTestPackage=$([int]$test)", "-dIconPath=$ico", "-dPayload=$stage")
    if ($test) { $defs += @('-dDesktop=TestDesktop', '-dStartMenu=TestMenu') }
    else { $defs += @('-dDesktop=DesktopFolder', '-dStartMenu=ProgramMenuFolder') }
    & $candle -nologo -arch x64 @defs -out $obj (Join-Path $installer Product.wxs)
    if ($LASTEXITCODE -ne 0) { throw 'WiX compilation failed.' }
    & $light -nologo -spdb -out $msi $obj
    if ($LASTEXITCODE -ne 0) { throw 'MSI generation failed.' }
    $source = Join-Path $stage 'Build.cs'
    [IO.File]::WriteAllText($source, @"
using System.Reflection;
[assembly:AssemblyTitle("$title 安装向导")]
[assembly:AssemblyCompany("HeGuanhao")]
[assembly:AssemblyProduct("$title")]
[assembly:AssemblyFileVersion("$versionNumber.0")]
[assembly:AssemblyVersion("$versionNumber.0")]
namespace DeskTycoonSetup {
    internal static class Build {
        internal const string ProfileId = "$profileId";
        internal const string Number = "$versionNumber";
        internal const string ProductId = "$productId";
    }
}
"@)
    $files = @((Join-Path $installer 'Wizard.cs'), (Join-Path $installer 'Package.cs'), (Join-Path $installer 'Profile.cs'), $source)
    $flags = @('/target:winexe')
    if ($test) {
        $flags = @('/define:TEST','/target:exe')
        $files += (Join-Path $installer 'SetupTests.cs')
    }
    $manifest = Join-Path $installer 'setup.manifest'
    & $compiler @flags /utf8output /nologo /codepage:65001 /optimize+ /platform:x64 /warnaserror+ "/win32manifest:$manifest" "/win32icon:$ico" "/resource:$msi,DeskTycoon.msi" /reference:System.Windows.Forms.dll,System.Drawing.dll,System.IO.Compression.dll "/out:$target" @files
    if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed.' }
    $digest = (Get-FileHash -Algorithm SHA256 -LiteralPath $target).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$target.sha256", $digest + '  ' + $filename + [char]10, [Text.Encoding]::ASCII)
    Write-Output "Built $target ($digest)"
} finally {
    if ((Split-Path -Parent $stage) -eq $dir -and (Split-Path -Leaf $stage) -match '^setup-build-[0-9a-f]{32}$') {
        foreach ($name in 'desk-tycoon.exe','Three.js-LICENSE.txt','快速开始.txt','desk-tycoon.install','Product.wixobj','DeskTycoon.msi','Build.cs') {
            [IO.File]::Delete((Join-Path $stage $name))
        }
        if ([IO.Directory]::GetFileSystemEntries($stage).Length -eq 0) { [IO.Directory]::Delete($stage) }
    }
}
