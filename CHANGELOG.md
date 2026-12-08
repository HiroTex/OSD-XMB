# Changelog

All notable changes to OSD-XMB are documented in this file. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
dates are used as release identifiers.

## [2026-12-08] — In-process video mode switching

### Changed

- **Video mode and aspect changes now apply in-process.** The GS switch
  happens at the top of the next frame (`VmodeFrameApply`), so the whole
  frame renders into the new mode's freshly allocated buffers. No ELF
  restart, no IOP reset, no reboot — this replaces the previous approach
  of rebooting the dashboard to apply a mode change. Aspect changes are
  applied live the same way.
- The mode selection dialog now behaves entirely in production paths:
  **Keep** applies the new mode, **No** reverts in-process, and ignoring
  the dialog for 10 seconds also reverts in-process. The context menu
  closes through the production back path and stays usable after a
  switch.
- The previous mode is pre-written durably to `CFG/main.cfg` before the
  risky GS switch, so a crash or power loss in the middle of a switch
  boots back into the previous mode. Keeping a mode persists it the same
  way; No and the 10-second timeout revert in-process to the mode that is
  already persisted.
- The UI re-fits itself after a mode switch: clock/progress/menu anchors
  re-layout (`DashUIVmodeRelayout`), dialog animations are reworked into
  reusable hooks, and cached background images are re-fitted to the new
  canvas size (`BgRelayout`).

### Fixed

- The dashboard can restart itself without an IOP reset again: the
  self-restart path re-executes `OSDXMB.ELF` through the no-reset ELF
  loader, which keeps the IOP, the boot device (mass:/host: on both
  hardware and the emulator) and file I/O alive. The previous
  `std.reload` path asserted in `JS_FreeRuntime` and the recreated VM
  could not perform file I/O after an IOP reset.
- The frame callback traps per-frame exceptions and logs the first boot
  frames, so a crash inside `main()` is recorded instead of silently
  killing the render loop.
- The background task worker prefers the `Thread` constructor and resets
  its running state if a worker fails to start, instead of wedging the
  task queue.

### Added

- The dashboard now locates its own assets by the `modesw.flag` marker
  file, so the app folder may carry any unique name and sit at any depth
  on the device. The legacy detection (a folder that contains `XMB`) is
  kept as a fallback. `bin/modesw.flag` ships with the runtime.
- `native/athenaenv/` documents the exact native patch applied to
  [AthenaEnv](https://github.com/DanielSant0s/AthenaEnv) for this build:
  the VSync GS interrupt unmask is restored after every runtime mode
  switch (without it the next flip blocked forever in `WaitSema` — this
  is what made in-process switching possible at all), `page_clear()`
  counts partial edge tiles correctly, and a first-frames GS FINISH fence
  diagnostic was used to verify the interrupt path on hardware.
  Attribution and apply instructions are in `native/athenaenv/README.md`.
- `bin/OSDXMB.ELF` was rebuilt against the patched AthenaEnv
  (SHA-256 `a4745e66107ef078afbefd1822e1e5a6d7d942bdc312d1413618c0cfb1f6e077`).
- Disc bay theme icons for the *Air Paint* and *PSX* themes
  (`THM/<theme>/icons/ic_disc_bay.png`); other themes already carried
  the icon since the disc bay item was introduced.
- `tests/modesw/`: a portable emulator test suite for the new switching
  behaviour — in-app QuickJS harnesses (`testrun.js`,
  `testrun-timeout.js`) plus Windows/PCSX2 launchers that boot the repo
  runtime, drive all five video modes through the production menu
  (Keep / No / 10-second timeout paths), and verify the emulog evidence.
  All five modes were validated this way and the results were confirmed
  on real hardware. See `tests/modesw/README.md`.
