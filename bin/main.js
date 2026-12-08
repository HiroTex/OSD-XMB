//////////////////////////////////////////////////////////////////////////
///*				   		Initialize Modules						  *///
//////////////////////////////////////////////////////////////////////////

os.sleep(1000); // Wait for modules to load.

// Deployment marker: this build locates itself by modesw.flag, so the
// folder may carry any unique name and may sit at any depth on the device.
const MODESW_MARKER = "modesw.flag";

function hasModeswMarker(dir) {
    if (!dir) { return false; }
    const d = (dir.endsWith('/')) ? dir : (dir + "/");
    if (!std.exists(d)) { return false; }
    const listing = os.readdir(d)[0];
    return (Array.isArray(listing) && listing.includes(MODESW_MARKER));
}

function InitCWD() {

    // Try OS Current Working Directory (boot ELF folder, e.g. host: root).
    const oscwd = os.getcwd()[0];
    if (hasModeswMarker(oscwd)) {
        return ((oscwd.endsWith('/')) ? oscwd : (oscwd + "/"));
    }

    const devices = System.devices();

    for (let i = 0; i < devices.length; i++) {
        const device = devices[i];
        switch (device.name) {
            case "mass":
                for (let j = 0; j < 10; j++) {
                    const root = `mass${j.toString()}:`;
                    const bdm = System.getBDMInfo(root);
                    if (!bdm) { break; }
                    // Marker at the device root or one level down (any folder name).
                    if (hasModeswMarker(root)) { return root; }
                    const subs = os.readdir(root)[0];
                    if (Array.isArray(subs)) {
                        for (let s = 0; s < subs.length; s++) {
                            if ((subs[s] === ".") || (subs[s] === "..")) { continue; }
                            const sub = `${root}${subs[s]}/`;
                            if (hasModeswMarker(sub)) { return sub; }
                        }
                    }
                }
                break;
            case "mmce":
                for (let j = 0; j < 2; j++) {
                    const root = `mmce${j.toString()}:/`;
                    if (hasModeswMarker(root)) { return root; }
                    const subs = os.readdir(root)[0];
                    if (Array.isArray(subs)) {
                        for (let s = 0; s < subs.length; s++) {
                            if ((subs[s] === ".") || (subs[s] === "..")) { continue; }
                            const sub = `${root}${subs[s]}/`;
                            if (hasModeswMarker(sub)) { return sub; }
                        }
                    }
                }
                break;
            case "hdd":
                System.mount("pfs0:", "hdd0:__common");
                if (hasModeswMarker("pfs0:/")) { return "pfs0:/"; }
                if (hasModeswMarker("pfs0:/OSDXMB/")) { return "pfs0:/OSDXMB/"; }
                System.umount("pfs0:");
                break;
        }
    }

	// Lastly, try MC directories as last resource.
    if (hasModeswMarker("mc0:/")) { return "mc0:/"; }
    if (hasModeswMarker("mc0:/OSDXMB/")) { return "mc0:/OSDXMB/"; }
    if (hasModeswMarker("mc1:/")) { return "mc1:/"; }
    if (hasModeswMarker("mc1:/OSDXMB/")) { return "mc1:/OSDXMB/"; }

    // Legacy fallback: unmarked folder that still looks like OSDXMB.
    const legacy = ((oscwd && (os.readdir(oscwd)[0] || []).includes("XMB"))) ? oscwd : null;
    if (legacy) {
        return ((legacy.endsWith('/')) ? legacy : (legacy + "/"));
    }

	throw new Error("System Assets not Found.");
	return "./";
}

globalThis.CWD = InitCWD();
globalThis.PATHS = {
	XMB: `${CWD}XMB/`,
	Plugins: `${CWD}PLG/`,
	Theme: `${CWD}THM/`,
	Config: `${CWD}CFG/`,
    VMC: `${CWD}VMC/`,
    Art: `${CWD}ART/`,
	Neutrino: `${CWD}APPS/neutrino/`
};

const jsList = [
	`sce`,		// Kernel Functions.
    `cdvd`,		// CDVD Functions.
    `lang`,		// Language and Localization Strings.
	`xml`,		// XML Parser.
	`cfg`,		// Custom User Configurations.
    `system`,	// Main Constants and Generic Utilities.
    `thread`,   // Threads Handler.
    `sysctl`,   // System Control (SCMD, Console ID, MECHACON, Power, Reboot).
    `net`,      // Network Handler.
    `date`,     // Date and Time Utilities.
	`audio`,	// Sound Handler.
	`pads`,		// Pad Action Manager.
	`bg`,		// Background Graphics.
	`wave`,		// Background Wave Object.
	`font`, 	// FONT Rendering System.
	`ui`		// Main XMB User Interface Module.
];

jsList.forEach((js, index) => {
    const trace = index > jsList.indexOf("system");
    if (trace) dlog(`boot: loading ${js}`);
    try {
        std.loadScript(`${PATHS.XMB}js/${js}.js`);
    } catch (err) {
        if (trace) dlog(`boot: ${js}: ${err} ${err && err.stack || ""}`);
        throw err;
    }
});

// Optional validation harness: only mounts when the test marker file is
// present. A delivered deployment never ships modesw-test.flag, so this
// is inert outside the lab test instance.
if (std.exists(`${CWD}modesw-test.flag`)) {
    dlog("modesw: test harness requested");
    std.loadScript(`${PATHS.XMB}js/testrun.js`);
}

//////////////////////////////////////////////////////////////////////////
///*				   			Execute App							  *///
//////////////////////////////////////////////////////////////////////////

function main() {

    // In-process video mode switch point: applies any armed mode change
    // at the top of the frame, before this frame draws anything, so the
    // whole frame renders into the new mode's freshly allocated buffers.
    VmodeFrameApply();

    // Update Global Variables.
    getLocalTime();

    MainMutex.lock();

	// Display UI
	BgHandler();
    UIHandler();
    DbgHandler();

    // IOP Work
    PadsHandler();
    SoundHandler();

    MainMutex.unlock();

	// Threaded Operations
    ImageCache.Process();
    Tasks.Process();
    CfgMan.Process();
    VmodeAskTick();

    if (gExit.To) {
        // Self-reload must not reset the IOP: on mass:/host: the reset
        // tears down the boot device before the restart can re-read the
        // dashboard. std.reload is not an alternative either: it asserts
        // in JS_FreeRuntime on the live XMB objects and the recreated VM
        // hangs before main.js runs again. The no-reset ExecPS2 loader
        // (same mechanism as the ExecuteELF self-restart) keeps the IOP,
        // the boot device and file I/O alive and re-executes the ELF.
        Screen.clear();
        Screen.flip();
        dlog("self-reload via no-reset ELF restart");
        System.loadELF(`${CWD}OSDXMB.ELF`, [], false);
    }
}

Screen.setParam(Screen.DEPTH_TEST_ENABLE, false);
if (gDebug) Screen.setFrameCounter(true);
Screen.setVSync(true);
dlog("boot: entering display");
let bootFrames = 0;
Screen.display(() => {
    if (bootFrames === 0) dlog("boot: first frame entered");
    if (bootFrames === 1) dlog("boot: second frame entered");
    try {
        main();
    } catch (err) {
        dlog(`frame: ${err} ${err && err.stack || ""}`);
        throw err;
    }
    if (globalThis.InprocTestTick) {
        try {
            InprocTestTick();
        } catch (err) {
            dlog(`inproc-test: tick: ${err} ${err && err.stack || ""}`);
        }
    }
    if (bootFrames === 0) dlog("boot: first callback completed");
    if (bootFrames < 2) bootFrames++;
});
