# Run with PowerShell 7 on Windows from the repository root.
[CmdletBinding()]
param(
    [string] $Version = 'dev',
    [string] $Directory = 'dist',
    [switch] $RequireSignature
)
$ErrorActionPreference = 'Stop'
$directoryPath = (Resolve-Path -LiteralPath $Directory).Path
if ($RequireSignature) {
    go run ./cmd/sign-update -verify -version $Version -dir $directoryPath
    if ($LASTEXITCODE -ne 0) { throw 'Signature check failed.' }
}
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
# GUI-subsystem executables must be piped for a synchronous version check.
if ((& $zipExe -version | Out-String).Trim() -ne "Desk Tycoon $Version") { throw "Incorrect version $Version" }
$pe = [IO.BinaryReader]::new([IO.File]::OpenRead($zipExe))
try {
    $pe.BaseStream.Position = 0x3C
    $header = $pe.ReadUInt32()
    $pe.BaseStream.Position = $header
    if ($pe.ReadUInt32() -ne 0x4550 -or $pe.ReadUInt16() -ne 0x8664) {
        throw 'Expected a Windows x64 executable.'
    }
    # The subsystem field is 68 bytes into the PE optional header.
    $pe.BaseStream.Position = $header + 24 + 68
    if ($pe.ReadUInt16() -ne 2) { throw 'The executable would launch a console window.' }
} finally {
    $pe.Dispose()
}

# Work with the embedded website, a random loopback port and no user data.
$log = Join-Path $folder 'startup.log'
$service = Start-Process -FilePath $zipExe -ArgumentList @('-tray=false', '-open=false', '-data', 'off', '-addr', '127.0.0.1:0') -WorkingDirectory $folder -RedirectStandardOutput $log -WindowStyle Hidden -PassThru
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
    if ($config.catalog.events.id -notcontains 'bodyguard' -or $config.catalog.events.Count -lt 113 -or $config.catalog.eventMS -ne 3000) { throw 'Incomplete event catalogue.' }
    if ($config.catalog.startCash -ne 5000000 -or $config.catalog.mayorCash -ne 300000 -or $config.catalog.mayorPoints -ne 3 -or
        $config.catalog.mayorInterval -ne 10 -or $config.catalog.takeoverPercent -ne 130 -or $config.catalog.inspectionBonus -ne 30000 -or
        $config.catalog.cards.Count -ne 17 -or $config.catalog.pointPrices.bodyguard -ne 4 -or $config.catalog.maxOrder -ne 100 -or $config.catalog.cards -notcontains 'steal' -or
        $config.catalog.cards -notcontains 'bail' -or $config.catalog.pointPrices.bail -ne 3 -or $config.catalog.bailFee -ne 50000 -or
        $config.catalog.cards -notcontains 'clean' -or $config.catalog.pointPrices.clean -ne 3 -or $config.catalog.cleanRange -ne 15 -or
        $config.catalog.events.id -notcontains 'clean' -or $config.catalog.events.id -notcontains 'bail') { throw 'Unexpected economy or tools.' }
    if ($config.catalog.cityBook.Count -ne 12 -or $config.catalog.cityInterval -ne 7 -or $config.catalog.showTimes.month -lt 1000) { throw 'Incomplete news and monthly summaries.' }
    if ($config.catalog.buildings.Count -ne 4 -or $config.catalog.buildings.id -notcontains 'lab' -or
        $config.catalog.shopLimit -ne 3 -or $config.catalog.monthLength -ne 30 -or $config.catalog.encouragement -ne 50000) {
        throw 'Missing development, shop or monthly award rules.'
    }
    foreach ($event in $config.catalog.events) {
        if ($event.id -notmatch '^[a-zA-Z0-9]+$') { throw 'Invalid event image name.' }
        $img = $client.GetByteArrayAsync("$url/events/$($event.id).webp").GetAwaiter().GetResult()
        if ($img.Length -lt 1000 -or [Text.Encoding]::ASCII.GetString($img, 8, 4) -ne 'WEBP') {
            throw "Missing event illustration: $($event.id)"
        }
    }
    foreach ($path in @('/', '/app.js', '/vendor/three.module.min.js', '/table-renderer.js', '/construction.js', '/targeting.js', '/movement-notice.js', '/item-art.js', '/sound.js', '/lottery-crew.webp', '/updates.js', '/updates.css', '/events.js', '/events.css', '/backups.js', '/backups.css',
        '/character-preview.js', '/roles.js', '/special-voices.js', '/journal.js', '/preferences.js', '/problems.js',
        '/manual.html', '/manual.css', '/manual.js', '/manual.md', '/newspaper.js', '/newspaper.css',
        '/city.webp', '/rounds.css', '/bulletins.js', '/reactions.js', '/gardens.js', '/tariffs.js',
        '/cursor-meet.svg', '/cursor-pit.svg', '/cursor-wreck.svg')) {
        $bytes = $client.GetByteArrayAsync($url + $path).GetAwaiter().GetResult()
        if ($bytes.Length -lt 100) { throw "Packaged resource is missing: $path" }
    }
    foreach ($clip in @('tea', 'effects', 'voice-0', 'voice-1', 'voice-2', 'voice-3', 'voice-more-1', 'voice-more-2', 'voice-more-3', 'voice-draw', 'voice-bail', 'voice-special-0', 'voice-special-1', 'voice-special-2', 'voice-special-3')) {
        $bytes = $client.GetByteArrayAsync("$url/audio/$clip.mp3").GetAwaiter().GetResult()
        if ($bytes.Length -lt 10000) { throw "Missing offline audio: $clip" }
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

# Only remove the files we just unpacked into our unique validation folder.
if ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($folder)) -eq $directoryPath -and
    [IO.Path]::GetFileName($folder) -match '^verification-[0-9a-f]{32}$') {
    foreach ($name in @('desk-tycoon.exe','快速开始.txt','Three.js-LICENSE.txt','startup.log')) {
        Remove-Item -LiteralPath (Join-Path $folder $name)
    }
    if (-not (Get-ChildItem -LiteralPath $folder -Force)) { Remove-Item -LiteralPath $folder }
}
