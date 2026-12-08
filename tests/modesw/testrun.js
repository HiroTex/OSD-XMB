//////////////////////////////////////////////////////////////////////////
///*				 	INPROC MODESW TEST HARNESS		  				  *///
///  Loaded by main.js only when modesw-test.flag exists in CWD.       ///
///  Single boot, every mode change goes through the production menu   ///
///  confirm path and applies in-process (no ELF restart, no reboot).  ///
///  Results: XMB/test-results.txt (append), state: CFG/               ///
///          inproc-test-state.cfg (crash forensics only).             ///
//////////////////////////////////////////////////////////////////////////

const TSTATE_PATH = `${CWD}CFG/inproc-test-state.cfg`;
const TRESULTS_PATH = `${CWD}XMB/test-results.txt`;
const TMODE_NAMES = ["NTSC", "PAL", "DTV 480p", "DTV 720p", "DTV 1080i"];

// Forward requests driven through the production menu path. Every step
// resolves the ask dialog with Keep (Selected=0) except the last one,
// which answers No (Selected=1) and must revert in-process.
const TSCRIPT = [
    { idx: 3, sel: 0 }, // PAL -> 720p, keep
    { idx: 2, sel: 0 }, // 720p -> 480p, keep
    { idx: 4, sel: 0 }, // 480p -> 1080i, keep
    { idx: 0, sel: 0 }, // 1080i -> NTSC, keep
    { idx: 4, sel: 1 }  // NTSC -> 1080i, answer No -> in-process revert
];

const T = {
    step: -1, reqIdx: -1, reqPrev: -1, dialogSel: 0,
    phase: "init", stage: 0, frame: 0, wait: 0,
    halted: false, failures: 0, switches: 0,
    subClosed: false, subClose3: false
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
            } else if ((DashUI.SubMenu.Level > -1) &&
                       (DashUI.State.Next === DashUI.State.Current) &&
                       (DashUI.AnimationQueue.length === 0) &&
                       (DashUI.Dialog.Level < 0) && (DashUI.Context.Level < 0)) {
                // Post-dialog baseline: in-process flow has no reboot, so
                // the Display Settings submenu stays open underneath the
                // ask dialog. Continue from the already-open submenu.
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
                T.dialogSel = TSCRIPT[T.step].sel;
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

function resolveAskDialog(step, sel, tag) {
    const data = DashUI.Dialog.Data[DashUI.Dialog.Level];
    if (!data || typeof data.Confirm !== "function") {
        tFail(step, `${tag}: ask dialog missing Confirm`);
        T.halted = true;
        return;
    }
    data.Selected = sel;
    tPass(step, `${tag} resolving dialog Selected=${sel} (${sel === 0 ? "keep" : "revert"})`);
    data.Confirm();
}

function armedTick() {
    const step = T.step;
    const expectIdx = (T.dialogSel === 0) ? T.reqIdx : T.reqPrev;
    switch (T.stage) {
        case 0:
            // The ask dialog only opens after the in-process apply, so
            // seeing the timer armed means the switch already happened.
            T.wait++;
            if (gVmodeAskTimer !== 0) {
                if (!verifyMode(step, T.reqIdx, "armed after in-process apply")) { T.halted = true; return; }
                T.switches++;
                T.stage = 1;
                T.wait = 0;
            } else if (T.wait > 3600) {
                tFail(step, `armed: ask dialog never opened (bootState=${DashUI.BootState} state=${DashUI.State.Current})`);
                T.halted = true;
            }
            break;
        case 1:
            T.wait++;
            if ((DashUI.AnimationQueue.length === 0) && (DashUI.Dialog.Level > -1)) {
                if (!verifyCfg(step, { vmode: T.reqPrev, vmodeAsk: 0 }, "armed prewrite")) { T.halted = true; return; }
                resolveAskDialog(step, T.dialogSel, "armed");
                T.stage = 2;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, "armed: dialog fade-in never settled");
                T.halted = true;
            }
            break;
        case 2:
            T.wait++;
            if ((DashUI.Dialog.Level < 0) && (DashUI.AnimationQueue.length === 0)) {
                T.stage = 3;
                T.wait = 0;
            } else if (T.wait > 1800) {
                tFail(step, "armed: dialog never closed after resolve");
                T.halted = true;
            }
            break;
        case 3:
            T.wait++;
            const settled = (ScrCanvas.mode === vmodes[expectIdx]) && (Screen.getMode().mode === vmodes[expectIdx]);
            if (settled && (T.wait > 15)) {
                if (!verifyMode(step, expectIdx, T.dialogSel === 0 ? "kept" : "reverted")) { T.halted = true; return; }
                if (!verifyCfg(step, { vmode: expectIdx, vmodeAsk: 0 }, T.dialogSel === 0 ? "keep flush" : "revert flush")) { T.halted = true; return; }
                if (gVmodeAskTimer !== 0) { tFail(step, "ask timer still armed after resolve"); T.halted = true; return; }
                if (T.dialogSel === 0) {
                    tPass(step, `mode ${TMODE_NAMES[T.reqIdx]} kept durably after in-process switch (no reboot)`);
                } else {
                    tPass(step, `revert to ${TMODE_NAMES[T.reqPrev]} applied in-process after dialog No (no reboot)`);
                }
                T.step = step + 1;
                writeTState(T.step);
                if (T.step < TSCRIPT.length) {
                    if (!beginRequestMode(T.step, TSCRIPT[T.step].idx)) { T.halted = true; }
                } else {
                    T.phase = "menu-check";
                    T.stage = 0;
                    T.wait = 0;
                    T.subClosed = false;
                    T.subClose3 = false;
                }
            } else if (T.wait > 1800) {
                tFail(step, `armed: mode never settled to ${TMODE_NAMES[expectIdx]} (ScrCanvas=${ScrCanvas.mode} gs=${Screen.getMode().mode})`);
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
                tLog(`step ${step} NOTE menu usability: opening Display Settings after ${T.switches} in-process switches`);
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
                tPass(step, `menu-check: Video Output Mode context opened post-switch, current=${TMODE_NAMES[cur]}`);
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
                tFinal(T.failures === 0, `single boot, ${T.switches} in-process switches (PAL->720p->480p->1080i->NTSC keeps + 1080i No-revert), menu usable after every step, zero ELF reboots beyond startup`);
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
                tLog(`boot init: single-boot in-process run, mode=${ScrCanvas.mode} gs=${Screen.getMode().mode}`);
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
                tPass(0, "baseline PAL ready, requesting 720p via menu");
                if (!beginRequestMode(0, TSCRIPT[0].idx)) { T.halted = true; }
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
dlog("inproc: test harness loaded");
