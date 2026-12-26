# Windows integration test. Neither the real game nor the actual desktop,
# Start menu, Run key or saved rooms are touched by this test product.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $Version,
    [string] $Directory = 'dist',
    [string] $WixPath = $env:WIX_BIN,
    [string] $LegacyExe = '',
    [Guid] $TestFamily = [Guid]::NewGuid(),
    [switch] $ExistingTestPackage
)
$ErrorActionPreference = 'Stop'
$dir = (Resolve-Path -LiteralPath $Directory).Path
$id = $TestFamily.ToString('N')
if ($TestFamily -eq [Guid]::Empty -or $id -eq 'c3df763d0f8e49fba798710147c34232') { throw 'Invalid QA identity.' }
$work = Join-Path $dir "qa-$id"
$portable = Join-Path $work '游戏 App\portable'
$legacy = Join-Path $portable 'desk-tycoon-data'
$program = Join-Path $work '游戏 App\工位大亨'
$data = Join-Path $program 'desk-tycoon-data'
$game = Join-Path $program 'desk-tycoon.exe'
$testProduct = Join-Path $dir 'setup-test.exe'
$registration = "HKCU:\Software\HeGuanhao\DeskTycoon\$id"
if ((Test-Path -LiteralPath $registration) -or (Test-Path -LiteralPath $work)) { throw 'Use a fresh QA identity.' }

function Invoke-TestSetup([string] $Stage) {
    & $testProduct $Stage $work
    if ($LASTEXITCODE -ne 0) { throw "Failed to $Stage" }
}
function Invoke-GameApi([string] $Route, $Body) {
    $url = "$script:address/api/$Route"
    if ($null -eq $Body) { return Invoke-RestMethod -Uri $url -NoProxy -TimeoutSec 10 }
    return Invoke-RestMethod -Method Post -Uri $url -ContentType 'application/json' -NoProxy -Body ([Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Compress))) -TimeoutSec 10
}
function Invoke-TestGame([string] $Path, [scriptblock] $Checks) {
    $resolved = (Resolve-Path -LiteralPath $Path).Path
    if (!$resolved.StartsWith($work + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Not a test game' }
    $log = Join-Path $work ('server-' + [guid]::NewGuid().ToString('N') + '.log')
    $server = Start-Process -FilePath $resolved -WorkingDirectory (Split-Path -Parent $resolved) -ArgumentList @('-open=false', '-tray=false', '-addr', '127.0.0.1:0') -WindowStyle Hidden -RedirectStandardOutput $log -PassThru
    try {
        $script:address = ''
        for ($tick=0; $tick -lt 120; $tick++) {
            if ($server.HasExited) { throw "Test server stopped unexpectedly ($($server.ExitCode))" }
            if ((Get-Content -LiteralPath $log -Raw) -match 'http://127\.0\.0\.1:\d+') { $script:address = $Matches[0]; break }
            Start-Sleep -Milliseconds 100
        }
        if (!$script:address) { throw 'Startup timed out.' }
        & $Checks
    } finally {
        if (!$server.HasExited -and $server.Path -eq $resolved) { Stop-Process -InputObject $server; $server.WaitForExit() }
        $server.Dispose()
    }
}
function Test-UninstallEntry {
    $entry = Get-ItemProperty -LiteralPath $registration
    if ($entry.ProductCode -notmatch '^\{[A-F0-9\-]{36}\}$' -or $entry.DataDirectory -ne $data -or $entry.InstallLocation.TrimEnd('\') -ne $program) { throw 'Wrong MSI directory registration.' }
    $script:product = $entry.ProductCode
    # A per-user MSI may be registered in Installer\UserData, not a
    # conventional HKCU Uninstall key. Query the installer for this user.
    $api = New-Object -ComObject WindowsInstaller.Installer
    $current = $script:product
    $name = $api.ProductInfo($current,'ProductName')
    $number = $api.ProductInfo($current,'VersionString')
    if ($api.ProductState($current) -ne 5 -or $name -ne "Desk Tycoon QA $($id.Substring(0,8))" -or
        $number -ne $Version.Substring(1) -or $api.ProductInfo($current,'InstallLocation').TrimEnd('\') -ne $program) {
        throw "Unexpected Installer registration $name $number"
    }
    $guid = ([guid]$current).ToString('N')
    $packed = -join $guid[7..0 + 11..8 + 15..12 + @(for ($i=16;$i -lt 32;$i+=2){($i+1);$i})]
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $paths = @("HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$current",
        "HKLM:\Software\Microsoft\Windows\CurrentVersion\Installer\UserData\$sid\Products\$packed\InstallProperties")
    $script:arp = $paths | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (!$script:arp) { throw 'No Windows Installed apps registration found.' }
    $row = Get-ItemProperty -LiteralPath $script:arp
    if ($row.DisplayName -ne $name -or $row.WindowsInstaller -ne 1 -or $row.SystemComponent -eq 1 -or
         $row.UninstallString -notmatch 'msiexec' -or !$row.UninstallString.Contains($current) -or $row.DisplayVersion -ne $number) {
        throw "Missing or incorrect Windows Installed apps entry $name $number"
    }
    Write-Output "Verified Windows app registration and uninstall command for $name $number"
}
if (!$ExistingTestPackage) { & (Join-Path $PSScriptRoot build-installer.ps1) -Version $Version -Directory $dir -WixPath $WixPath -TestFamily $TestFamily }
Invoke-TestSetup inspect
$null = New-Item -ItemType Directory -Path $legacy
if (!$LegacyExe) { $LegacyExe = Join-Path $dir 'desk-tycoon.exe' }
$portableExe = Join-Path $portable 'legacy-game.exe'
Copy-Item -LiteralPath $LegacyExe -Destination $portableExe
[IO.File]::WriteAllText((Join-Path $legacy 'updates-disabled'), '1')
[IO.File]::WriteAllText((Join-Path $legacy 'preferences.json'), '{"name":"存档迁移","shortcut":"F7","role":"2","volume.voice":"65"}')
Invoke-TestGame $portableExe {
    $script:before = Invoke-GameApi create @{name='旧版验证';limit=2;rounds=150;quick=$true}
    if (!$script:before.token -or !$script:before.code) { throw 'No legacy seat' }
    $script:before = Invoke-GameApi action @{code=$script:before.code;token=$script:before.token;version=$script:before.version;type='card';card='plan';arg=1} | ForEach-Object {
        $_ | Add-Member -NotePropertyName legacyToken -NotePropertyValue $script:before.token -PassThru
    }
    Write-Output "Saved a real portable room, phase $($script:before.game.phase), cash $($script:before.game.players[0].cash)"
}
$oldRoom = Join-Path $legacy ($script:before.code + '.gwroom')
$roomHash = (Get-FileHash -LiteralPath $oldRoom).Hash
try {
    Invoke-TestSetup install
    Test-UninstallEntry
    if ((Get-FileHash -LiteralPath $game).Hash -ne (Get-FileHash -LiteralPath (Join-Path $dir 'desk-tycoon.exe')).Hash) { throw 'Installer changed the executable.' }
    $chosen = Join-Path $data ($script:before.code + '.gwroom')
    if ((Get-FileHash -LiteralPath $chosen).Hash -ne $roomHash) { throw 'Save altered during migration.' }
    if (!(Test-Path -LiteralPath (Join-Path $data 'updates-disabled'))) { throw 'Updated without preserving opt-out.' }
    Invoke-TestGame $game {
        $settings = Invoke-GameApi preferences
        if ($settings.interrupted) { throw 'Clean installation reported an abnormal shutdown.' }
        if ($settings.directory -ne $data -or $settings.values.'volume.voice' -ne '65') { throw 'Wrong host profile.' }
        $null = Invoke-GameApi preferences @{role='3';'volume.voice'='80'}
        $snap = Invoke-GameApi watch @{code=$script:before.code;token=$script:before.legacyToken;version=0}
        if ($snap.game.players[0].cash -ne $script:before.game.players[0].cash -or $snap.game.phase -ne $script:before.game.phase -or
            $snap.game.cost -ne $script:before.game.cost -or $snap.you -ne 0 -or $snap.game.serial -ne $script:before.game.serial) { throw 'Legacy room state changed' }
        $fresh = Invoke-GameApi create @{name='新版验证';role=3;limit=2;rounds=150;quick=$true}
        if ($fresh.game.players[0].cash -ne 3000000 -or $fresh.members[0].role -ne 3) { throw 'Wrong new room rules' }
        if (!(Test-Path -LiteralPath (Join-Path $data 'preferences.json'))) { throw 'Missing managed preferences.' }
        Write-Output 'Verified legacy token, pending decision, price, cash, host settings and new game.'
    }
    # Simulate abrupt process loss in the private test server only. The next
    # instance must report it, without dropping the room or its credentials.
    Invoke-TestGame $game {
        $prefs = Invoke-GameApi preferences
        $incidentLog = Join-Path $data 'Logs\diagnostics.log'
        if (!$prefs.interrupted -or !(Select-String -LiteralPath $incidentLog -SimpleMatch '[DT-G602]' -Quiet)) { throw 'Interrupted session was not diagnosed.' }
        $stderr = Join-Path $work 'conflict.log'
        $addressOnly = ([uri]$script:address).Authority
        $probe = Start-Process -FilePath $game -WorkingDirectory $program -ArgumentList @('-open=false','-tray=false','-addr',$addressOnly) -WindowStyle Hidden -RedirectStandardError $stderr -PassThru
        try {
            if (!$probe.WaitForExit(12000)) { throw 'Port conflict check timed out.' }
            if ($probe.ExitCode -ne 1 -or !(Select-String -LiteralPath $stderr -SimpleMatch '[DT-S302]' -Quiet)) { throw 'Missing startup error code.' }
        } finally {
            if (!$probe.HasExited -and $probe.Path -eq $game) { Stop-Process -InputObject $probe; $probe.WaitForExit() }
            $probe.Dispose()
        }
        $again = Invoke-GameApi watch @{code=$script:before.code;token=$script:before.legacyToken;version=0}
        if ($again.game.serial -ne $script:before.game.serial) { throw 'Abrupt shutdown lost saved state.' }
        Write-Output 'Verified crash recovery DT-G602, port conflict DT-S302 and preserved room.'
    }
    $keep = Join-Path $program 'user-note.txt'
    [IO.File]::WriteAllText($keep, 'preserve unrelated files')
    Invoke-TestSetup repair
    Test-UninstallEntry
    # Invoke the registered Windows Installer operation with UI suppressed.
    $msi = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\msiexec.exe') -WindowStyle Hidden -PassThru -Wait -ArgumentList @('/x', $script:product, '/qn', '/norestart')
    if ($msi.ExitCode -ne 0) { throw "Windows uninstall error $($msi.ExitCode)" }
    if ((Test-Path -LiteralPath $game) -or (Test-Path -LiteralPath $script:arp) -or (Test-Path -LiteralPath $registration) -or
        !(Test-Path -LiteralPath $chosen) -or !(Test-Path -LiteralPath $keep) -or (Get-FileHash -LiteralPath $oldRoom).Hash -ne $roomHash) { throw 'Uninstall failed to preserve user files or remove package registration.' }
    Invoke-TestSetup restore
    Invoke-TestGame $game {
        $prefs = Invoke-GameApi preferences
        $again = Invoke-GameApi watch @{code=$script:before.code;token=$script:before.legacyToken;version=0}
        if ($prefs.values.role -ne '3' -or $prefs.values.'volume.voice' -ne '80' -or $again.game.serial -ne $script:before.game.serial) { throw 'Reinstall lost state.' }
    }
    Invoke-TestSetup remove
    if ((Test-Path -LiteralPath $game) -or !(Test-Path -LiteralPath $chosen) -or !(Test-Path -LiteralPath $keep)) { throw 'Wizard uninstall failed.' }
    Write-Output "PASS install, migration, repair, app removal, reinstallation and wizard uninstall. Test files retained in $work"
} finally {
    if (Test-Path -LiteralPath $registration) { Invoke-TestSetup remove }
}
