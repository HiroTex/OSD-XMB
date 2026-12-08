# AthenaEnv native patch (in-process video mode switching build)

This directory documents the exact native (C) modifications made to
[AthenaEnv](https://github.com/DanielSant0s/AthenaEnv) for the OSD-XMB
release build in `bin/OSDXMB.ELF`.

## Base and provenance

- Upstream base: `DanielSant0s/AthenaEnv` commit
  `359485433f63c3b2f606a535f13aae1fdbfdb956`
  ("Merge pull request #149 from LuanAlcolea/free_batch_and_node_fix", 2026-08-01).
- Patch file: `athenaenv-native-inproc-modesw.patch` — full diff of the
  build tree against the upstream base above.
- `bin/OSDXMB.ELF` of this release was built from an AthenaEnv tree at that
  base commit with this patch applied
  (`ps2dev` MIPS64R5900EE toolchain). The released ELF is verified by SHA-256:

  ```
  a4745e66107ef078afbefd1822e1e5a6d7d942bdc312d1413618c0cfb1f6e077  bin/OSDXMB.ELF
  ```

## Attribution

AthenaEnv is Copyright (c) 2025 Daniel Santos and distributed under the
MIT License (see the upstream `LICENSE` file). The modifications in this
patch are by the OSD-XMB maintainers and are distributed here under the
terms of that MIT license; OSD-XMB itself remains GPL-3.0.

## What the patch changes

Functional fixes (`src/graphics.c`):

1. `page_clear()` — the clear-page packet count now counts the actual
   64x32 tiles emitted, including partial edge tiles. The old
   `Width * Height / 2048` formula under-counted on resolutions that are
   not a multiple of the tile size.
2. `setVideoMode()` — `init_screen()` masks every GS interrupt
   (`GsPutIMR 0x7F00`), but the VSync unmask is only registered once by
   `init_graphics()` at startup. After a runtime mode switch the next
   `flipScreen()` blocked forever in `WaitSema` (the VBLANK INTC handler
   never fires while VSync is masked). The patch re-unmasks VSync
   (`GsPutIMR(GsGetIMR() & ~0x0800)`) after every `init_screen()` inside
   `setVideoMode()`. This is what makes in-process video mode switching
   possible at all.

Diagnostic instrumentation (`src/graphics.c`, `src/quickjs/quickjs-libc.c`):

- `hd_mark()` / `hd_next()` / `hd_status()` trace the first five frames
  through the flip path (GIF/VIF1 waits, FINISH fence, VSync) and the
  QuickJS render loop into `hd-native.txt` / `hd-fence.txt`. This is the
  frame-fence diagnostic used to prove that the GS FINISH interrupt
  actually lands on hardware. It is inert after the first frames and
  only writes the two files on the boot device root.

Other:

- `build-exports.sh` — executable bit only.

## Applying

```sh
git clone https://github.com/DanielSant0s/AthenaEnv.git
cd AthenaEnv
git checkout 359485433f63c3b2f606a535f13aae1fdbfdb956
git apply /path/to/athenaenv-native-inproc-modesw.patch
# then build as usual and repackage the OSD-XMB app tree
```

The patch applies cleanly with `git apply` (verified against a pristine
checkout of the base commit).
