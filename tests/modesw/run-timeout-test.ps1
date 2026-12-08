# INPROC timeout test launcher: single-boot run where the ask dialog is
# left untouched so the production 10s inactivity timer reverts in-process.
#
# Usage:
#   .\run-timeout-test.ps1 -BiosPath C:\path\to\SCPH30004.bin `
#       [-Pcsx2Exe C:\path\to\pcsx2-qt.exe] [-TimeoutSec 300] [-BuildOnly]
#   The PCSX2 executable may also be provided via the PCSX2_EXE environment
#   variable. A PCSX2 BIOS image is required and is never shipped with the
#   repo - bring your own legally dumped BIOS.
param(
    [string]$Pcsx2Exe = $env:PCSX2_EXE,
    [Parameter(Mandatory = $true)][string]$BiosPath,
    [int]$TimeoutSec = 300,
    [switch]$BuildOnly
)

$ErrorActionPreference = "Stop"

$testsDir   = $PSScriptRoot
$repoRoot   = Split-Path -Parent (Split-Path -Parent $testsDir)
$runtimeDir = Join-Path $repoRoot "bin"
$instance   = Join-Path $testsDir "instance-timeout"
$profDir    = Join-Path $testsDir "instance-timeout-profile"
$profRoot   = Join-Path $profDir "PCSX2"
$template   = Join-Path $testsDir "pcsx2-profile-template\PCSX2"

if (-not (Test-Path (Join-Path $runtimeDir "OSDXMB.ELF"))) { throw "repo runtime missing: $runtimeDir" }
if (-not (Test-Path $BiosPath))      { throw "BIOS image not found: $BiosPath" }
if (-not $Pcsx2Exe)                  { throw "PCSX2 executable not set: pass -Pcsx2Exe or set PCSX2_EXE" }
if (-not (Test-Path $Pcsx2Exe))      { throw "pcsx2-qt.exe not found: $Pcsx2Exe" }
if (-not (Test-Path $template))      { throw "profile template missing: $template" }

Write-Host "== Building timeout test instance =="
if (Test-Path $instance) { Remove-Item -Recurse -Force $instance }
Copy-Item -Recurse $runtimeDir $instance
Set-Content -Path (Join-Path $instance "modesw-test.flag") -Value "inproc-test"
Copy-Item (Join-Path $testsDir "testrun-timeout.js") (Join-Path $instance "XMB\js\testrun.js") -Force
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
$logsDir = Join-Path $testsDir "logs\timeout-$stamp"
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
$applied     = @($emu | Select-String "vmode switch applied in-process: idx=(\d+)").Count
$revertAppl  = @($emu | Select-String "vmode revert applied in-process: idx=(\d+)").Count
$prewrites   = @($emu | Select-String "vmode fallback pre-written durably").Count
$restarts    = @($emu | Select-String "restart dashboard").Count
$elfExec     = @($emu | Select-String "Executing Elf:").Count
$reboots     = @($emu | Select-String "Get Reboot Request From EE").Count
$askOpens    = @($emu | Select-String "vmode ask dialog opened").Count
$askTimeout  = @($emu | Select-String "vmode ask: timeout, reverting in-process").Count
$askKept     = @($emu | Select-String "vmode ask: kept idx=").Count
$deltaMatch  = @($emu | Select-String "dialog open->resolved delta=(\d+) frames")
$testLines   = @($emu | Select-String "\[TEST\]")
$finalMatch  = @($emu | Select-String "\[TEST\] FINAL: (PASS|FAIL)")
$finalLine   = if ($finalMatch.Count -gt 0) { $finalMatch[$finalMatch.Count - 1] } else { $null }
$crtcLines   = @(@($emu | Select-String "Set GS CRTC configuration") | ForEach-Object { $_.Line })

Add-Check "exactly 1 boot (zero ELF reboots beyond startup)" (($bootVals.Count -eq 1) -and ($bootVals[0] -eq 3)) ("boots: " + ($bootVals -join ","))
Add-Check "zero 'restart dashboard' lines" ($restarts -eq 0) "count: $restarts"
Add-Check "zero generic 'Executing Elf:' lines" ($elfExec -eq 0) "count: $elfExec"
Add-Check "exactly 1 EE reboot (initial fast boot)" ($reboots -eq 1) "count: $reboots"
Add-Check "1 in-process switch apply (PAL->480p)" ($applied -eq 1) "count: $applied"
Add-Check "1 in-process revert apply (production timer)" ($revertAppl -eq 1) "count: $revertAppl"
Add-Check "1 durable fallback prewrite" ($prewrites -eq 1) "count: $prewrites"
Add-Check "ask dialog opened once" ($askOpens -eq 1) "count: $askOpens"
Add-Check "production timeout fired once" ($askTimeout -eq 1) "count: $askTimeout"
Add-Check "zero dialog keeps (harness never touched it)" ($askKept -eq 0) "count: $askKept"
$deltaOk = ($deltaMatch.Count -eq 1) -and ([int]$deltaMatch[0].Matches[0].Groups[1].Value -gt 400)
Add-Check "timeout measured ~10s of real frames" $deltaOk ("delta: " + $(if ($deltaMatch.Count) { $deltaMatch[0].Line } else { "<none>" }))

$expCrtc = @("PAL\s+640x512", "720x480", "PAL\s+640x512")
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
Add-Check "CRTC order PAL->480p->PAL(revert)" $crtcOk ("crtc: " + ($seen -join " | "))

$finalOk = ($finalLine -and $finalLine.Matches[0].Groups[1].Value -eq "PASS")
Add-Check "harness FINAL: PASS" $finalOk ("final: " + $(if ($finalLine) { $finalLine.Line } else { "<none>" }))
$passLines = ($testLines | Select-String "PASS").Count
$failLines = ($testLines | Select-String -CaseSensitive "FAIL").Count
Add-Check "zero [TEST] FAIL lines" ($failLines -eq 0) "pass lines: $passLines, fail lines: $failLines"
$menuUsable = (@($testLines | Select-String "menu-check: context closed through production back path").Count -ge 1)
Add-Check "menu usable post-revert (production path)" $menuUsable ""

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
