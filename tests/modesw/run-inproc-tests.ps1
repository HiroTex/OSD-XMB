# INPROC test launcher: builds an isolated test instance from the repo
# runtime (bin/), boots it in PCSX2 (-nogui), waits for the in-ELF harness
# to finish, then verifies the emulog evidence and prints a verdict.
# Single-boot run: PAL -> 720p -> 480p -> 1080i -> NTSC (keeps) then a
# 1080i request answered No (in-process revert). Zero ELF reboots.
#
# Usage:
#   .\run-inproc-tests.ps1 -BiosPath C:\path\to\SCPH30004.bin `
#       [-Pcsx2Exe C:\path\to\pcsx2-qt.exe] [-TimeoutSec 420] [-BuildOnly]
#   The PCSX2 executable may also be provided via the PCSX2_EXE environment
#   variable. A PCSX2 BIOS image is required and is never shipped with the
#   repo - bring your own legally dumped BIOS.
param(
    [string]$Pcsx2Exe = $env:PCSX2_EXE,
    [Parameter(Mandatory = $true)][string]$BiosPath,
    [int]$TimeoutSec = 420,
    [switch]$BuildOnly
)

$ErrorActionPreference = "Stop"

$testsDir   = $PSScriptRoot
$repoRoot   = Split-Path -Parent (Split-Path -Parent $testsDir)
$runtimeDir = Join-Path $repoRoot "bin"
$instance   = Join-Path $testsDir "instance"
$profDir    = Join-Path $testsDir "instance-profile"   # PCSX2 appends "\PCSX2" itself
$profRoot   = Join-Path $profDir "PCSX2"
$template   = Join-Path $testsDir "pcsx2-profile-template\PCSX2"

if (-not (Test-Path (Join-Path $runtimeDir "OSDXMB.ELF"))) { throw "repo runtime missing: $runtimeDir" }
if (-not (Test-Path $BiosPath))      { throw "BIOS image not found: $BiosPath" }
if (-not $Pcsx2Exe)                  { throw "PCSX2 executable not set: pass -Pcsx2Exe or set PCSX2_EXE" }
if (-not (Test-Path $Pcsx2Exe))      { throw "pcsx2-qt.exe not found: $Pcsx2Exe" }
if (-not (Test-Path $template))      { throw "profile template missing: $template" }

Write-Host "== Building test instance =="
if (Test-Path $instance) { Remove-Item -Recurse -Force $instance }
Copy-Item -Recurse $runtimeDir $instance
Set-Content -Path (Join-Path $instance "modesw-test.flag") -Value "inproc-test"
Copy-Item (Join-Path $testsDir "testrun.js") (Join-Path $instance "XMB\js\testrun.js") -Force
Set-Content -Path (Join-Path $instance "CFG\main.cfg") -Value "vmode=1`nvmodeAsk=0`nwarn=0`nwaves=true`n"
Set-Content -Path (Join-Path $instance "CFG\inproc-test-state.cfg") -Value "step=0`nreqIdx=-1`nreqPrev=-1`nswitches=0`n"
Remove-Item (Join-Path $instance "XMB\test-results.txt") -ErrorAction SilentlyContinue
Remove-Item (Join-Path $instance "XMB\log.txt") -ErrorAction SilentlyContinue

Write-Host "== Building PCSX2 profile =="
if (Test-Path $profDir) { Remove-Item -Recurse -Force $profDir }
New-Item -ItemType Directory -Force -Path (Join-Path $profRoot "inis")  | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $profRoot "bios")  | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $profRoot "memcards") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $profRoot "logs")  | Out-Null
Copy-Item (Join-Path $template "inis\PCSX2.ini") (Join-Path $profRoot "inis\PCSX2.ini")
Copy-Item $BiosPath (Join-Path $profRoot "bios") -Force
# Point the profile at the user's BIOS file name (case-sensitive replace so
# the [Folders] "Bios = bios" line is untouched).
$iniPath = Join-Path $profRoot "inis\PCSX2.ini"
$biosName = Split-Path -Leaf $BiosPath
(Get-Content $iniPath) -creplace '^BIOS\s*=.*$', "BIOS = $biosName" | Set-Content $iniPath

if ($BuildOnly) { Write-Host "BuildOnly set - stopping."; exit 0 }

$stamp   = Get-Date -Format "yyyyMMdd-HHmmss"
$logsDir = Join-Path $testsDir "logs\keep-$stamp"
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$emulog  = Join-Path $logsDir "emulog.txt"
$results = Join-Path $instance "XMB\test-results.txt"

Write-Host "== Launching PCSX2 (own PID only) =="
$procArgs = @(
    "-datapath", $profDir,
    "-nogui",
    "-elf", (Join-Path $instance "OSDXMB.ELF"),
    "-logfile", $emulog
)
$proc = Start-Process -FilePath $Pcsx2Exe -ArgumentList $procArgs -PassThru
Write-Host ("PCSX2 PID: {0}" -f $proc.Id)
Write-Host ("Emulog:    {0}" -f $emulog)

$deadline = (Get-Date).AddSeconds($TimeoutSec)
$finalSeen = $false
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    if ($proc.HasExited) { Write-Host "PCSX2 exited on its own (exit code $($proc.ExitCode))."; break }
    $src = $results
    if (-not (Test-Path $src)) { $src = $emulog }
    if (Test-Path $src) {
        $tail = Get-Content $src -Tail 40 -ErrorAction SilentlyContinue
        if ($tail -match "FINAL:") { $finalSeen = $true; Write-Host "FINAL marker seen."; break }
    }
}

if (-not $proc.HasExited) {
    if ($finalSeen) {
        Write-Host "Grace period for clean shutdown..."
        Start-Sleep -Seconds 20
    }
    if (-not $proc.HasExited) {
        Write-Host "Stopping PCSX2 (PID $($proc.Id)) - only the process this script started."
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
}

if (-not (Test-Path $emulog) -or (Get-Item $emulog -ErrorAction SilentlyContinue).Length -eq 0) {
    $alt = Join-Path $profRoot "logs\emulog.txt"
    if (Test-Path $alt) { Copy-Item $alt $emulog -Force; Write-Host "Used fallback emulog: $alt" }
}

Write-Host "== Collecting logs =="
Copy-Item $results $logsDir -Force -ErrorAction SilentlyContinue
Copy-Item (Join-Path $instance "XMB\log.txt") (Join-Path $logsDir "xmb-log.txt") -Force -ErrorAction SilentlyContinue
Copy-Item (Join-Path $instance "CFG\main.cfg") (Join-Path $logsDir "main.cfg.final") -Force -ErrorAction SilentlyContinue
Copy-Item (Join-Path $instance "CFG\inproc-test-state.cfg") (Join-Path $logsDir "inproc-test-state.cfg.final") -Force -ErrorAction SilentlyContinue

Write-Host "== Verifying emulog evidence =="
$emu = @(Get-Content $emulog -ErrorAction SilentlyContinue)
if ($emu.Count -eq 0) { Write-Host "WARNING: emulog empty or missing: $emulog" }
$checks = @()
function Add-Check($name, $ok, $detail) { $script:checks += [pscustomobject]@{ Name = $name; Ok = [bool]$ok; Detail = $detail } }

$bootMatches = @($emu | Select-String "\[SYS\] boot vmode=(\d+)")
$bootVals    = @($bootMatches | ForEach-Object { [int]$_.Matches[0].Groups[1].Value })
$reqMatches  = @($emu | Select-String "vmode request: idx=(\d+) prev=(\d+)")
$requests    = @($reqMatches | ForEach-Object { @{ idx = [int]$_.Matches[0].Groups[1].Value; prev = [int]$_.Matches[0].Groups[2].Value; line = $_.Line } })
$applied     = @($emu | Select-String "vmode switch applied in-process: idx=(\d+)").Count
$revertAppl  = @($emu | Select-String "vmode revert applied in-process: idx=(\d+)").Count
$prewrites   = @($emu | Select-String "vmode fallback pre-written durably").Count
$restarts    = @($emu | Select-String "restart dashboard").Count
$elfExec     = @($emu | Select-String "Executing Elf:").Count
$selfReload  = @($emu | Select-String "self-reload via no-reset ELF restart").Count
$reboots     = @($emu | Select-String "Get Reboot Request From EE").Count
$askOpens    = @($emu | Select-String "vmode ask dialog opened").Count
$askKept     = @($emu | Select-String "vmode ask: kept idx=").Count
$askNoRev    = @($emu | Select-String "vmode ask: reverting in-process").Count
$testLines   = @($emu | Select-String "\[TEST\]")
$finalMatch  = @($emu | Select-String "\[TEST\] FINAL: (PASS|FAIL)")
$finalLine   = if ($finalMatch.Count -gt 0) { $finalMatch[$finalMatch.Count - 1] } else { $null }
$crtcLines   = @(@($emu | Select-String "Set GS CRTC configuration") | ForEach-Object { $_.Line })

Add-Check "exactly 1 boot (zero ELF reboots beyond startup)" (($bootVals.Count -eq 1) -and ($bootVals[0] -eq 3)) ("boots: " + ($bootVals -join ","))
Add-Check "zero 'restart dashboard' lines" ($restarts -eq 0) "count: $restarts"
Add-Check "zero generic 'Executing Elf:' lines" ($elfExec -eq 0) "count: $elfExec"
Add-Check "zero self-reload lines" ($selfReload -eq 0) "count: $selfReload"
Add-Check "exactly 1 EE reboot (initial fast boot)" ($reboots -eq 1) "count: $reboots"

$expReq = @(@(3,1),@(2,3),@(4,2),@(0,4),@(4,0),@(0,4))
$reqOk = ($requests.Count -eq 6)
for ($i = 0; $reqOk -and $i -lt 6; $i++) {
    if ($requests[$i].idx -ne $expReq[$i][0] -or $requests[$i].prev -ne $expReq[$i][1]) { $reqOk = $false }
}
Add-Check "6 menu requests: 5 forward + 1 production revert (720p,480p,1080i,NTSC,1080i-No->NTSC)" $reqOk ("requests: " + (($requests | ForEach-Object { "$($_.idx)<-$($_.prev)" }) -join " "))
$revReqOk = (@($requests | Where-Object { $_.line -match "in-process, revert" }).Count -eq 1)
Add-Check "exactly 1 revert request flagged in-process" $revReqOk ""

Add-Check "5 forward in-process switch applies (4 keeps + apply-before-No-dialog)" ($applied -eq 5) "count: $applied"
Add-Check "1 in-process revert apply" ($revertAppl -eq 1) "count: $revertAppl"
Add-Check "5 durable fallback prewrites (forward requests only)" ($prewrites -eq 5) "count: $prewrites"
Add-Check "ask dialog opened 5 times" ($askOpens -eq 5) "count: $askOpens"
Add-Check "4 dialog keeps" ($askKept -eq 4) "count: $askKept"
Add-Check "1 dialog No revert" ($askNoRev -eq 1) "count: $askNoRev"

$expCrtc = @("PAL\s+640x512", "1280x720", "720x480", "1920x1080", "NTSC 640x448", "NTSC 640x448")
$crtcOk = $true
$pos = 0
$seen = @()
foreach ($pat in $expCrtc) {
    $found = $false
    for ($i = $pos; $i -lt $crtcLines.Count; $i++) {
        if ($crtcLines[$i] -match $pat) { $found = $true; $pos = $i + 1; $seen += ($crtcLines[$i] -replace "^\[\s*[0-9,]+\]\s*", ""); break }
    }
    if (-not $found) { $crtcOk = $false; $seen += "MISSING: $pat"; break }
}
Add-Check "CRTC order PAL->720p->480p->1080i->NTSC->NTSC(revert)" $crtcOk ("crtc: " + ($seen -join " | "))

$finalOk = ($finalLine -and $finalLine.Matches[0].Groups[1].Value -eq "PASS")
Add-Check "harness FINAL: PASS" $finalOk ("final: " + $(if ($finalLine) { $finalLine.Line } else { "<none>" }))
$passLines = ($testLines | Select-String "PASS").Count
$failLines = ($testLines | Select-String -CaseSensitive "FAIL").Count
Add-Check "zero [TEST] FAIL lines" ($failLines -eq 0) "pass lines: $passLines, fail lines: $failLines"
$menuUsable = (@($testLines | Select-String "menu-check: context closed through production back path").Count -ge 1)
Add-Check "menu usable post-switch (production path)" $menuUsable ""

$failed = $checks | Where-Object { -not $_.Ok }
foreach ($c in $checks) {
    $tag = if ($c.Ok) { "PASS" } else { "FAIL" }
    $d = if ($c.Detail) { " | " + $c.Detail } else { "" }
    Write-Host ("[{0}] {1}{2}" -f $tag, $c.Name, $d)
}

$summaryPath = Join-Path $logsDir "summary.txt"
$checks | ForEach-Object { "[{0}] {1}{2}" -f ($(if ($_.Ok) {"PASS"} else {"FAIL"})), $_.Name, $(if ($_.Detail) {" | " + $_.Detail} else {""}) } | Set-Content $summaryPath
Write-Host ("Logs collected in: {0}" -f $logsDir)
if ($failed.Count -eq 0) { Write-Host "VERDICT: ALL CHECKS PASS"; exit 0 }
else { Write-Host ("VERDICT: {0} CHECK(S) FAILED" -f $failed.Count); exit 1 }
