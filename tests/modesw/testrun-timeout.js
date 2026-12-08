//////////////////////////////////////////////////////////////////////////
///*			  INPROC MODESW TIMEOUT TEST HARNESS	  			  *///
///  Loaded by main.js only when modesw-test.flag exists in CWD.       ///
///  Single boot: one production menu request, then the ask dialog is  ///
///  left untouched so the production 10s timer reverts in-process.    ///
//////////////////////////////////////////////////////////////////////////

const TSTATE_PATH = `${CWD}CFG/inproc-test-state.cfg`;
const TRESULTS_PATH = `${CWD}XMB/test-results.txt`;
const TMODE_NAMES = ["NTSC", "PAL", "DTV 480p", "DTV 720p", "DTV 1080i"];

const T = {
    step: -1, reqIdx: -1, reqPrev: -1,
    phase: "init", stage: 0, frame: 0, wait: 0,
    halted: false, failures: 0, switches: 0,
    subClosed: false, subClose3: false,
    openFrame: 0, closeFrame: 0
};

function tLog(line) {
    console.log(`[TEST] ${line}`);
    ftxtWrite(TRESULTS_PATH, `[TEST] ${line}\n`, "a");
}
function tPass(step, line) { tLog(`step ${step} PASS ${line}`); }
function tFail(step, line) {
    T.failures++;
    tLog(`step ${step} FAIL ${line}`);
}
function tFinal(ok, line) {
    tLog(`FINAL: ${ok ? "PASS" : "FAIL"} ${line} failures=${T.failures}`);
}
function writeTState(step) {
    ftxtWrite(TSTATE_PATH, `step=${step}\nreqIdx=${T.reqIdx}\nreqPrev=${T.reqPrev}\nswitches=${T.switches}\n`);
}

function uiReady() {
    return (DashUI.BootState >= 8) &&
        (DashUI.State.Next === DashUI.State.Current) &&
        (DashUI.AnimationQueue.length === 0) &&
        (DashUI.Dialog.Level < 0) &&
        (DashUI.Context.Level < 0) &&
        (DashUI.SubMenu.Level < 0);
}

function dumpUI(tag) {
    tLog(`dump ${tag}: state=${DashUI.State.Current}/${DashUI.State.Next} prev=${DashUI.State.Previous} q=${DashUI.AnimationQueue.length} dlg=${DashUI.Dialog.Level} ctx=${DashUI.Context.Level} sub=${DashUI.SubMenu.Level} boot=${DashUI.BootState} frame=${T.frame}`);
}

function mainCfg() { return ReadCFG(`${CWD}CFG/main.cfg`); }

function findPluginItem(name0) {
    for (let c = 0; c < DashCatItems.length; c++) {
        const arr = (DashCatItems[c] && DashCatItems[c].Items) || [];
        for (let i = 0; i < arr.length; i++) {
            const it = arr[i];
            if (it && Array.isArray(it.Name) && it.Name[0] === name0) { return it; }
        }
    }
    return null;
}

function verifyMode(step, idx, tag) {
    const scrOk = (ScrCanvas.mode === vmodes[idx]);
    const gs = Screen.getMode();
    const gsOk = (gs.mode === vmodes[idx]);
    if (scrOk && gsOk) {
        tPass(step, `${tag} applied=${ScrCanvas.mode} (${TMODE_NAMES[idx]}) w=${ScrCanvas.width} h=${ScrCanvas.height} il=${ScrCanvas.interlace} gsMode=${gs.mode}`);
        return true;
    }
    tFail(step, `${tag} expected ${vmodes[idx]} (${TMODE_NAMES[idx]}) got ScrCanvas.mode=${ScrCanvas.mode} gsMode=${gs.mode}`);
    return false;
}

function verifyCfg(step, expect, tag) {
    const cfg = mainCfg();
    const vals = `vmode=${cfg.vmode} vmodeAsk=${cfg.vmodeAsk}`;
    for (const key in expect) {
        if (String(cfg[key]) !== String(expect[key])) {
            tFail(step, `${tag} cfg mismatch: want ${key}=${expect[key]} got ${vals}`);
            return false;
        }
    }
    tPass(step, `${tag} cfg ok: ${vals}`);
    return true;
}

function beginRequestMode(step, idx) {
    const sub = findPluginItem("Display Settings");
    if (!sub || sub.Type !== "SUBMENU") { tFail(step, "menu: Display Settings item not found"); return false; }
    const opt = (sub.Value && Array.isArray(sub.Value.Items)) ? sub.Value.Items[0] : null;
    if (!opt || opt.Type !== "CONTEXT" || !Array.isArray(opt.Name) || opt.Name[0] !== "Video Output Mode") {
        tFail(step, "menu: Video Output Mode context option not found");
        return false;
    }
    T.req = { sub, opt, idx, step };
    T.stage = 0;
    T.phase = "menu-nav";
    return true;
}

function menuNavTick() {
    const { sub, opt, idx, step } = T.req;
    switch (T.stage) {
        case 0:
            T.wait++;
            if (uiReady()) {
                ExecuteItem(sub);
                T.stage = 1;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, "menu: UI never became ready");
                dumpUI("menu-nav-0-timeout");
                T.halted = true;
            }
            break;
        case 1:
            T.wait++;
            if ((DashUI.SubMenu.Level > -1) && (DashUI.State.Current === 2) &&
                (DashUI.AnimationQueue.length === 0)) {
                DashUI.SubMenu.Items.Current = 0;
                DashUI.SubMenu.Items.Next = 0;
                ExecuteItem(DashUI.SubMenu.ItemCollection[DashUI.SubMenu.Level].Items[0]);
                T.stage = 2;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, `menu: submenu never opened (state=${DashUI.State.Current} sub=${DashUI.SubMenu.Level})`);
                T.halted = true;
            }
            break;
        case 2:
            T.wait++;
            if ((DashUI.Context.Level > -1) && (DashUI.State.Current === 3) &&
                (DashUI.AnimationQueue.length === 0)) {
                DashUI.Context.Items.Current = idx;
                DashUI.Context.Items.Next = idx;
                DashUISelectContextItem();
                const cur = vmodes.findIndex((mode) => mode === ScrCanvas.mode);
                tPass(step, `menu confirm executed: vmode request idx=${idx} prev=${cur} (production XML Confirm path)`);
                T.reqIdx = idx;
                T.reqPrev = cur;
                writeTState(step + 1);
                T.phase = "armed";
                T.stage = 0;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, `menu: context never opened (state=${DashUI.State.Current} ctx=${DashUI.Context.Level})`);
                T.halted = true;
            }
            break;
    }
}

function armedTick() {
    const step = T.step;
    switch (T.stage) {
        case 0:
            T.wait++;
            if (gVmodeAskTimer !== 0) {
                if (!verifyMode(step, T.reqIdx, "armed after in-process apply")) { T.halted = true; return; }
                T.switches++;
                T.openFrame = T.frame;
                tLog(`step ${step} NOTE dialog open, harness will not touch it - production 10s timer must revert`);
                T.stage = 1;
                T.wait = 0;
            } else if (T.wait > 3600) {
                tFail(step, "armed: ask dialog never opened");
                T.halted = true;
            }
            break;
        case 1:
            // Production inactivity timeout: no harness input at all.
            T.wait++;
            if ((gVmodeAskTimer === 0) && (DashUI.Dialog.Level < 0) && (ScrCanvas.mode === vmodes[T.reqPrev])) {
                T.closeFrame = T.frame;
                const delta = T.closeFrame - T.openFrame;
                tPass(step, `production timeout reverted: dialog open->resolved delta=${delta} frames (${(delta / 50).toFixed(1)}s @50Hz PAL)`);
                if (!verifyMode(step, T.reqPrev, "timeout revert")) { T.halted = true; return; }
                if (!verifyCfg(step, { vmode: T.reqPrev, vmodeAsk: 0 }, "timeout revert flush")) { T.halted = true; return; }
                tPass(step, `revert to ${TMODE_NAMES[T.reqPrev]} applied in-process by production timer (no reboot, dialog untouched by harness)`);
                T.step = step + 1;
                writeTState(T.step);
                T.phase = "menu-check";
                T.stage = 0;
                T.wait = 0;
                T.subClosed = false;
                T.subClose3 = false;
            } else if (T.wait > 5400) {
                tFail(step, `timeout: dialog never reverted (timer=${gVmodeAskTimer} dialog=${DashUI.Dialog.Level} mode=${ScrCanvas.mode})`);
                T.halted = true;
            }
            break;
    }
}

function menuCheckTick() {
    const step = T.step;
    const cur = vmodes.findIndex((mode) => mode === ScrCanvas.mode);
    switch (T.stage) {
        case 0:
            T.wait++;
            if (uiReady()) {
                T.usability = findPluginItem("Display Settings");
                if (!T.usability || T.usability.Type !== "SUBMENU") { tFail(step, "menu-check: Display Settings not found"); T.halted = true; return; }
                tLog(`step ${step} NOTE menu usability: opening Display Settings after the timed revert`);
                ExecuteItem(T.usability);
                T.stage = 1;
                T.wait = 0;
            } else if ((DashUI.SubMenu.Level > -1) && (DashUI.State.Next === DashUI.State.Current) &&
                       (DashUI.AnimationQueue.length === 0) && (DashUI.Dialog.Level < 0) &&
                       (DashUI.Context.Level < 0) && !T.subClosed) {
                T.subClosed = true;
                DashUIBackFromSubMenu();
            } else if (T.wait > 1800) {
                tFail(step, "menu-check: UI never became ready");
                dumpUI("menu-check-0-timeout");
                T.halted = true;
            }
            break;
        case 1:
            T.wait++;
            if ((DashUI.SubMenu.Level > -1) && (DashUI.State.Current === 2) && (DashUI.AnimationQueue.length === 0)) {
                DashUI.SubMenu.Items.Current = 0;
                DashUI.SubMenu.Items.Next = 0;
                ExecuteItem(DashUI.SubMenu.ItemCollection[DashUI.SubMenu.Level].Items[0]);
                T.stage = 2;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, "menu-check: submenu never opened");
                T.halted = true;
            }
            break;
        case 2:
            T.wait++;
            if ((DashUI.Context.Level > -1) && (DashUI.State.Current === 3) && (DashUI.AnimationQueue.length === 0)) {
                DashUI.Context.Items.Current = cur;
                DashUI.Context.Items.Next = cur;
                tPass(step, `menu-check: Video Output Mode context opened post-revert, current=${TMODE_NAMES[cur]}`);
                DashUIBackFromContextMenu();
                T.stage = 3;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, "menu-check: context never opened");
                T.halted = true;
            }
            break;
        case 3:
            T.wait++;
            if ((DashUI.Context.Level < 0) && (DashUI.SubMenu.Level > -1) && !T.subClose3) {
                T.subClose3 = true;
                DashUIBackFromSubMenu();
            } else if ((DashUI.Context.Level < 0) && (DashUI.SubMenu.Level < 0) && uiReady()) {
                tPass(step, "menu-check: context closed through production back path, submenu closed, dashboard fully usable");
                tFinal(T.failures === 0, `single boot, 1 in-process switch to 480p, production 10s timeout reverted to PAL in-process, menu usable after, zero ELF reboots beyond startup`);
                writeTState(T.step + 1);
                T.phase = "shutdown";
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, "menu-check: menus never fully closed");
                dumpUI("menu-check-3-timeout");
                T.halted = true;
            }
            break;
    }
}

function InprocTestTick() {
    T.frame++;
    if (T.halted) { return; }
    try {
        switch (T.phase) {
            case "init": {
                tLog(`boot init: single-boot timeout run, mode=${ScrCanvas.mode} gs=${Screen.getMode().mode}`);
                T.step = 0;
                writeTState(0);
                T.phase = "baseline";
                T.wait = 0;
                break;
            }
            case "baseline": {
                T.wait++;
                if (!uiReady()) {
                    if (T.wait > 3600) { tFail(0, "baseline: UI never became ready"); T.halted = true; }
                    break;
                }
                if (!verifyMode(0, 1, "baseline")) { T.halted = true; return; }
                if (!verifyCfg(0, { vmode: 1, vmodeAsk: 0 }, "baseline")) { T.halted = true; return; }
                tPass(0, "baseline PAL ready, requesting 480p via menu");
                if (!beginRequestMode(0, 2)) { T.halted = true; }
                break;
            }
            case "menu-nav":
                menuNavTick();
                break;
            case "armed":
                armedTick();
                break;
            case "menu-check":
                menuCheckTick();
                break;
            case "shutdown":
                T.wait++;
                if (T.wait === 30) {
                    try {
                        SysCtl.PowerOff();
                        tLog("shutdown: SysCtl.PowerOff issued");
                    } catch (e) {
                        tLog(`shutdown: PowerOff unavailable (${e}); waiting for launcher`);
                    }
                }
                break;
        }
    } catch (e) {
        tFail(T.step, `tick ${T.phase}: ${e} ${e && e.stack || ""}`);
        T.halted = true;
    }
}

globalThis.InprocTestTick = InprocTestTick;
dlog("inproc: timeout test harness loaded");
