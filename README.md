![Logo](/Logo.png)

# OSD-XMB
This is a User Interface for the PS2 resembling the PS3/PSP XMB Style developed by HiroTex,
made on [Athena Env](https://github.com/DanielSant0s/AthenaEnv) by DanielSant0s, and inspired
by the [XtremeEliteBoot+](http://www.hwc.nat.cu/ps2-vault/hwc-projects/xebplus/)
dashboard by Howling Wolf & Chelsea.

## Features

- Plugin System where you can make your own plugins to show items on the dashboard, either on JSON format or more customized with the XML format.

- **Launch PS2 ISO games from several devices**:
    - The App will automatically populate a "Playstation 2" folder on the "Game" Category with all ISO format games that are on your "DVD/" or "CD/" folders at the root of your device (or inside a subfolder "PS2").
    - Supported devices are:
        - USB Drive (FAT32 and exFAT).
        - MX4SIO or MMCE.
        - Internal APA HDD or exFAT HDD (using [PSBBN's setup](https://github.com/CosmicScale/PSBBN-Definitive-English-Patch)).
        - UDPBD (follow [these instructions](https://github.com/HiroTex/OSD-XMB/discussions/60#discussioncomment-14269195)).
	- You can customize your preferred settings for your games if you open the "Option" menu while highlighting the game and select "Settings" (Remember to use	the confirmation button to save changes).
	- The "Show Logo", "Show Debug Colors", and "GSM" settings can be set globally for all games on the "Game Settings" Plugin at the "Settings" Category..

- **Launch PS2 games in HDL Format**:
    - Games installed with HD Loader will be automatically listed on the "Playstation 2" folder. 
    - You can set their Game IDs manually on the "neutrino.cfg" file, or by following the naming pattern "PP.Game-ID..GameName".


> [!IMPORTANT]  
> MX4SIO and MMCE are not compatible with each other, so you can only enable one of them.  
Read [MX4SIO is not available](#troubleshooting).

> [!IMPORTANT]  
> APA HDD and exFat HDD are not compatible with each other, so you can only enable one of them.  
Read [The App is not reading exfat HDD](#troubleshooting).

> [!IMPORTANT]  
> Make sure to have the necessary files on the `POPS` folder.  
Read [PS1 POPS Games are not being scanned](#troubleshooting).

- **Launch PS1 games from USB Drive or HDD**:
    - The app will automatically scan your POPS folder on the root of your USB Drive (and the "__.POPS" partition if present) to list all the .VCD files on the "Playstation 1" Plugin folder in the "Game" Category.
	- The name of the VCD will be the game's name.
	- If no ELF for the VCD is found, it will be automatically created when launching the game.
	- You can set several POPS special settings the same way the PS2 per-game settings are set, by using the Options Menu for each game.
	- More global options (Cheats) are set on the "Game Settings" Plugin in the	"Settings" Category.
    
> [!WARNING]  
> The next feature is disabled by default, if you enable it and the app crashes after the boot sequence, your PS2 has an uncompatible modchip and you must disable the feature manually.  
Read [The App freezes exactly after the Boot sequence](#troubleshooting).

- **Launch PS1 and PS2 games from Discs**:
    - The App will automatically recognize if there is a PS1 CD/CDDA or PS2 CD/CDDA/DVD
  	in the disctray	and highlight it automatically if you're idle on the "Game" category.
	- You can add "(Game-ID).cfg" files on the "CFG" folder with the Item "Title=Game Name"
	to display Customized Game Titles for this Item.
    - To enable this feature, go into "System Settings" and enable "Disc Tray Reading".

- **Execute ELFs**:
    - You can execute custom ELFs by the use of Plugins, or using the File Explorer. The File Explorer will launch any ELF without arguments, but you can make custom plugins to launch Elfs with custom arguments.

- **List SAS APPS**:
    - The App will automatically scan the Memory Cards for valid "SAS APPS" and list them on the "Apps" Plugin Folder on the "Game" Category.
      
- **File Explorer**:
  	- The "File Explorer" Plugin and "Memory Card Utility" Plugin let you Delete any files and/or folders from your devices.
  	  
- **Appearance Customization**:
  	- Besides the default PS3/PSP appearance and its related color settings, The Dashbaord is fully customizable by the use of "Themes" that can be completely user-made to change Icons and Background Images, as well as certain colors of some elements.
  	- There are 2 themes already included with OSD-XMB:
        - `Air Paint`, resembling one of the PS3's default Themes.
        - `PSX`, based on the appearance of the XMB Dashboard of the DESR PSX Console.
  	  
- **Live video mode and aspect switching**:
    - Video mode changes (NTSC, PAL, DTV 480p, DTV 720p, DTV 1080i) and the screen aspect (4:3/16:9) apply **in-process** — the dashboard switches the GS at the frame boundary, without rebooting.
    - After each video mode change the dashboard asks whether to keep it: choose **Yes** to keep the new mode, or **No** — or just leave the dialog alone for ~10 seconds — and the dashboard reverts to the previous mode by itself.
    - The previous mode is written durably to `CFG/main.cfg` before the risky switch, so even a crash or power loss in the middle of a switch boots back into the previous mode. Keeping a mode persists it the same way.
    - The whole UI (clock, progress bar, menus) re-fits itself to the new resolution live.
    - All five video modes were validated in PCSX2 with the bundled emulator tests and confirmed on real hardware.

- **Network Connection**:
    - OSD-XMB can connect to the Internet by using the "Network Settings" on the "Settings" category.
    - While you are connected to the net, OSD-XMB can fetch Game Artwork from [this database](https://github.com/HiroTex/OSD-XMB-ARTDB).
    - To automatically download game artwork, do not open the "Playstation" and/or "Playstation 2" game folders before initializing the Network. After you have initialized the Network, you can navigate your games and the App will automatically start downloading available artwork from the Database. If you have already opened the game folders then you have to manually update the game artwork through the "Update Game Resources" item on the "Network" category.
    - To manually download Game Artwork by using the "Update Game Resources" item on the "Network" category, your games must be already identified (their Game-ID must be displayed below the game's Name).

## Installation

1. Download the latest release ZIP from the [releases page](https://github.com/nSan11ty/OSD-XMB/releases/latest).
2. Extract it — you get an `OSDXMB` folder containing the dashboard (`OSDXMB.ELF`, `main.js`, `athena.ini`) together with all asset folders.
3. Copy the whole `OSDXMB` folder to your preferred device (USB drive, MMCE/MX4SIO card, the `__common` HDD partition or a Memory Card).
4. Launch `OSDXMB.ELF` — from FMCB, uLE/wLauncherELF or any ELF launcher.

## Instructions

- Launch `OSDXMB.ELF` from the app folder. It is suggested, but not necessary, to place the folder on a Memory Card and launch it from there, since the App can be set to auto-boot using FMCB.
- The App locates its own assets by the `modesw.flag` marker inside its folder, so the folder keeps its name at any supported location, and scans the following places:
  - Device root, or any folder one level deep, on `mass?:/` and `mmce?:/` devices (e.g. `mass0:/OSDXMB/`).
  - `hdd0:__common` (`pfs0:/` or `pfs0:/OSDXMB/`).
  - Memory Cards: `mc0:/`, `mc1:/` (root, or an `OSDXMB/` subfolder).
  - The path `OSDXMB.ELF` was launched from.

> [!IMPORTANT]  
> Keep the app folder intact: `main.js` finds the assets through the `modesw.flag` marker file, so do not delete or rename that file. The folder-based layout from the installation steps is the supported one.


## Troubleshooting
These are common expected issues, please follow the instructions below to fix them:

<details>
<summary>The App does not launch / Black Screen at boot</summary>

- If using wLauncherElf, please switch your wLE version for an older one or use uLE, current wLE versions have problems running Athena.
- If FMCB is available, consider using FMCB to launch the App directly from the Browser or by Auto-boot/hotkey.
- If using PS2BBL, try enabling the config `KEY_READ_WAIT_TIME = 2000`.
</details>
<details>
<summary>The App freezes exactly after the Boot sequence</summary>

- On your Assets folder, go to `CFG/main.js` (If the file is not there, create it as a text file), and add an entry `cdvd=false`.  
  If this fixes the issue, your PS2 has an uncompatible modchip and won't read CD/DVDs from the disc tray while on the App.

</details>
<details>
<summary>After creating a VMC the game does not start</summary>

- If you are trying to create a VMC on a MX4SIO or MMCE device and you have an USB plugged in, un-plug it from the console before booting OSD-XMB.
</details>
<details>
<summary>MX4SIO is not available</summary>

- In order to enable MX4SIO, MMCE must be disabled.  
To do this, open the `athena.ini` file as a text file, and swap `true` and `false` on the lines:
```
mmceman = true
mx4sio_bd = false
```

</details>
<details>
<summary>The App is not reading exfat HDD</summary>

- In order to enable exfat HDD support, PFS must be disabled.  
To do this, open the `athena.ini` file as a text file, and swap `true` and `false` on the lines:
```
ps2fs = true
ata_bd = false
```

</details>
<details>
<summary>PS1 POPS Games are not being scanned</summary>

- Make sure to have the necessary files inside the POPS Folder:
    - If using USB, make sure to have the files `POPSTARTER.ELF` and `POPS_IOX.PAK` on the POPS Folder.  
    - If using HDD, make sure to have the files `POPS.ELF`, `POPSTARTER.ELF` and `IOPRP252.IMG` on the POPS folder inside the `__common` partition.  
    
</details>
<details>
<summary>The UI keeps moving to the left</summary>

- If you are using an 8bitdo adapter, switch to digital mode by using the button combo `L1 + R1 + Select + DPad Up`. Digital mode is indicated by the LED on the adapter turning white.
</details>

## Установка (кратко)

1. Скачайте последний ZIP из раздела [Releases](https://github.com/nSan11ty/OSD-XMB/releases/latest) и распакуйте его — получится папка `OSDXMB` с дашбордом (`OSDXMB.ELF`, `main.js`, `athena.ini`) и всеми ресурсами.
2. Скопируйте папку `OSDXMB` целиком на выбранное устройство (USB-накопитель, карта MMCE/MX4SIO, раздел `__common` HDD или карту памяти).
3. Запустите `OSDXMB.ELF` — через FMCB, uLE/wLauncherELF или любой ELF-лаунчер.
4. Смена видеорежима (NTSC, PAL, 480p, 720p, 1080i) и формата экрана применяется без перезагрузки; после смены дашборд спрашивает, оставить ли режим, — «Нет» или ~10 секунд без ответа вернут предыдущий режим автоматически.

Полные инструкции — в английской части README выше.

## Credits and Special Thanks
Inspired by: XtremeEliteBoot by Howling Wolf & Chelsea.

Based on: AthenaEnv by DanielSant0s.

Code Contributors: [AKuHAK](https://github.com/AKuHAK)

<ins>Localization contributors</ins>:
- nuno6573 (Portuguese)
- PannaSalmone and Okeanos (Italian).
- LOWbster (German).

<ins>Special thanks to</ins>:
- krHACKen for his [POPStarter](https://bitbucket.org/ShaolinAssassin/popstarter-documentation-stuff/wiki/Home) project.
- rickgaiser for his [neutrino](https://github.com/rickgaiser/neutrino) app.
- sync-on-luma for his original [Neutrino Plugin](https://github.com/sync-on-luma/xebplus-neutrino-loader-plugin) for XtremeEliteBoot and general feedback.
- VizoR for testing and general feedback.
- Okeanos for testing and general feedback.
- xGamereqPL for testing and general feedback.
- BlackNinja for testing and general feedback.
- Pmp174 for the Boot sequence feedback.
- You! Thanks for using the app.
