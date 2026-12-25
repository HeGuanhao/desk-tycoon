# Run with PowerShell 7 on Windows from the repository root.
[CmdletBinding()]
param(
    [string] $Version = 'dev',
    [string] $Directory = 'dist'
)
$ErrorActionPreference = 'Stop'
$directoryPath = (Resolve-Path -LiteralPath $Directory).Path
$exe = Join-Path $directoryPath 'desk-tycoon.exe'
$archive = Join-Path $directoryPath 'desk-tycoon-windows-x64.zip'
$checksums = Get-Content -LiteralPath (Join-Path $directoryPath 'SHA256SUMS.txt')
foreach ($file in @($exe, $archive)) {
    $hash = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
    if ($checksums -notcontains ($hash + '  ' + [IO.Path]::GetFileName($file))) {
        throw "Checksum mismatch for $file"
    }
}

# Validate the EXE inside the actual ZIP, including non-ASCII filenames.
$folder = Join-Path $directoryPath ('verification-' + [guid]::NewGuid().ToString('N'))
[IO.Compression.ZipFile]::ExtractToDirectory($archive, $folder)
$zipExe = Join-Path $folder 'desk-tycoon.exe'
if ((Get-FileHash -LiteralPath $exe).Hash -ne (Get-FileHash -LiteralPath $zipExe).Hash) {
    throw 'The archive contains a different executable.'
}
foreach ($required in @('快速开始.txt', 'Three.js-LICENSE.txt')) {
    if ((Get-Item -LiteralPath (Join-Path $folder $required)).Length -lt 200) {
        throw "Missing or incomplete $required"
    }
}
if ((& $zipExe -version) -ne "Desk Tycoon $Version") { throw "Incorrect version $Version" }

# Work with the embedded website, a random loopback port and no user data.
$log = Join-Path $folder 'startup.log'
$service = Start-Process -FilePath $zipExe -ArgumentList @('-open=false', '-data', 'off', '-addr', '127.0.0.1:0') -WorkingDirectory $folder -RedirectStandardOutput $log -WindowStyle Hidden -PassThru
$handler = [Net.Http.HttpClientHandler]::new()
$handler.UseProxy = $false
$client = [Net.Http.HttpClient]::new($handler)
$client.Timeout = [TimeSpan]::FromSeconds(10)
try {
    $url = ''
    for ($tick = 0; $tick -lt 100; $tick++) {
        if ($service.HasExited) { throw 'Packaged server exited unexpectedly.' }
        if ((Get-Content -LiteralPath $log -Raw) -match 'http://127\.0\.0\.1:\d+') {
            $url = $Matches[0]
            break
        }
        Start-Sleep -Milliseconds 100
    }
    if (-not $url) { throw 'Server startup timed out.' }
    $config = $client.GetStringAsync("$url/api/config").GetAwaiter().GetResult() | ConvertFrom-Json
    if ($config.catalog.sites.Count -ne 120 -or $config.catalog.numbers -ne 99) { throw 'Invalid game data.' }
    foreach ($path in @('/', '/app.js', '/vendor/three.module.min.js', '/table-renderer.js', '/lottery-crew.webp')) {
        $bytes = $client.GetByteArrayAsync($url + $path).GetAwaiter().GetResult()
        if ($bytes.Length -lt 100) { throw "Packaged resource is missing: $path" }
    }
    Write-Output "Verified Desk Tycoon $Version ZIP, EXE, launch, game data and offline assets."
} finally {
    $client.Dispose()
    if (-not $service.HasExited) {
        $service.Kill()
        $service.WaitForExit()
    }
    $service.Dispose()
}
