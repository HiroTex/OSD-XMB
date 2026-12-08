# In-process video mode switch emulator tests

These tests validate the in-process video mode / aspect switching of the
dashboard (`bin/OSDXMB.ELF` at the repo root, which locates the app tree by
the `bin/modesw.flag` marker). They were run against PCSX2 and the results
were confirmed on real hardware.

## What runs where

| File | Runs | Purpose |
| --- | --- | --- |
| `testrun.js` | inside the dashboard (QuickJS) | Full sweep: PAL -> 720p -> 480p -> 1080i -> NTSC, each confirmed with **Keep**, then a 1080i request answered **No** which must revert in-process. Results are appended to `XMB/test-results.txt`. |
| `testrun-timeout.js` | inside the dashboard (QuickJS) | Single PAL -> 480p request whose ask dialog is left untouched so the production 10-second inactivity timer reverts in-process. |
| `run-inproc-tests.ps1` | Windows host (PowerShell) | Builds an isolated instance from the repo `bin/` runtime, boots it in PCSX2 `-nogui`, then verifies the emulog evidence (single boot, zero ELF reboots, in-process applies/reverts, CRTC order, FINAL: PASS). |
| `run-timeout-test.ps1` | Windows host (PowerShell) | Same for the timeout scenario (dialog untouched, ~10 s of real frames, timer revert). |

The in-app harnesses (`testrun*.js`) are only mounted when a
`modesw-test.flag` file exists next to `OSDXMB.ELF` — a normal deployment
never ships that file, so the harness is inert outside test instances.

## Requirements

- Windows with PowerShell 5.1+ (the launchers automate the PCSX2 GUI exe).
- [PCSX2](https://pcsx2.net/) (Qt build). Pass its path with
  `-Pcsx2Exe` or set the `PCSX2_EXE` environment variable.
- **Your own legally dumped PS2 BIOS image**, passed with `-BiosPath`
  (any file name — the launcher copies it into the disposable profile and
  points the profile at it). No BIOS is ever shipped with this repository.

## Running

```powershell
cd tests\modesw

.\run-inproc-tests.ps1  -BiosPath C:\bios\SCPH30004.bin -Pcsx2Exe C:\tools\pcsx2\pcsx2-qt.exe
.\run-timeout-test.ps1  -BiosPath C:\bios\SCPH30004.bin -Pcsx2Exe C:\tools\pcsx2\pcsx2-qt.exe
```

Each run rebuilds `instance\` / `instance-timeout\` from the repo `bin/`
runtime (plus the injected `modesw-test.flag` and harness script), creates a
disposable PCSX2 profile in `instance-profile\` / `instance-timeout-profile\`,
writes logs to `logs\<scenario>-<timestamp>\`, and prints per-check
PASS/FAIL lines with a final `VERDICT`. All generated directories are
git-ignored.

## Validated behaviour

- 5 video modes (NTSC, PAL, DTV 480p, DTV 720p, DTV 1080i) switch
  in-process at the frame boundary — no ELF restart, no IOP reset, no
  reboot.
- The pending mode is pre-written durably to `CFG/main.cfg` before the GS
  switch, so a crash mid-switch still boots into the requested mode.
- Ask dialog: **Keep** applies the mode; **No** reverts in-process;
  ignoring it for 10 seconds reverts in-process.
- The context menu stays usable after a switch (closed through the
  production back path).
- Aspect changes apply in-process like a video mode switch.
