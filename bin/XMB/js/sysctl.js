const sysctlErlPath = `${PATHS.XMB}modules/sysctl.erl`;
const SysCtlErl = { handle: undefined, scmd: 0, console_id: 0, mechacon_ver: 0, poweroff: 0, reboot: 0 };
const SYSCTL = { ID: "", MV: "" };

function SysCtlInit() {
    if (SysCtlErl.handle !== undefined) { return true; }
    if (!std.exists(sysctlErlPath)) { dlog("SYSCTL: sysctl.erl not found"); return false; }
    const erl = System.loadReloc(sysctlErlPath);
    if (erl === undefined) { dlog("SYSCTL: loadReloc failed"); return false; }
    const names = ["sysctl_scmd", "sysctl_console_id", "sysctl_mechacon_ver", "sysctl_poweroff", "sysctl_reboot"];
    for (let i = 0; i < names.length; i++) {
        const sym = System.findRelocObject(names[i]);
        if (sym === undefined) {
            System.unloadReloc(erl);
            dlog(`SYSCTL: ${names[i]} symbol not found`);
            return false;
        }
        SysCtlErl[names[i].replace("sysctl_", "")] = sym;
    }
    SysCtlErl.handle = erl;
    dlog("SYSCTL: module loaded");
    return true;
}

const SysCtl = {
    Scmd: function(cmd, inBytes) {
        if (!SysCtlInit()) { return null; }
        const inBuff = new ArrayBuffer(16);
        const inLen = inBytes ? inBytes.length : 0;
        if (inLen > 0) { new Uint8Array(inBuff).set(inBytes); }
        const outBuff = new ArrayBuffer(16);
        System.nativeCall(SysCtlErl.scmd, [
            { type: System.T_INT, value: cmd },
            { type: System.JS_BUFFER, value: inBuff },
            { type: System.T_INT, value: inLen },
            { type: System.JS_BUFFER, value: outBuff }
        ], System.T_INT);
        const out = new Uint8Array(outBuff);
        dlog(`SYSCTL: scmd 0x${cmd.toString(16)} len=${inLen} st=0x${out[0].toString(16)}`);
        return out;
    },
    FanSpeed: function(level) {
        if (level < 1 || level > 3) { return; }
        if (SYSCTL.FAN !== true) { dlog("SYSCTL: fan unsupported on this mechacon, ignored"); return; }
        SysCtl.Scmd(0x28, [level - 1]);
    },
    FanSupported: function() { return SYSCTL.FAN === true; },
    ConsoleID: function() {
        if (!SysCtlInit()) { return ""; }
        const buff = new ArrayBuffer(8);
        const r = System.nativeCall(SysCtlErl.console_id, [{ type: System.JS_BUFFER, value: buff }], System.T_INT);
        let hex = "";
        const u8 = new Uint8Array(buff);
        for (let i = 0; i < 8; i++) { hex += ("0" + u8[i].toString(16)).slice(-2); }
        dlog(`SYSCTL: id=${hex} r=${r}`);
        return hex.toUpperCase();
    },
    MechaconVersion: function() {
        if (!SysCtlInit()) { return ""; }
        const buff = new ArrayBuffer(4);
        const r = System.nativeCall(SysCtlErl.mechacon_ver, [{ type: System.JS_BUFFER, value: buff }], System.T_INT);
        const u8 = new Uint8Array(buff);
        SysCtlErl.mvRaw = [u8[0], u8[1], u8[2]];
        let hex = "";
        for (let i = 0; i < 4; i++) { hex += ("0" + u8[i].toString(16)).slice(-2); }
        dlog(`SYSCTL: mv=${hex} r=${r}`);
        return hex.toUpperCase();
    },
    PowerOff: function() {
        if (!SysCtlInit()) { return; }
        System.nativeCall(SysCtlErl.poweroff, [], System.T_INT);
    },
    Reboot: function() {
        if (!SysCtlInit()) { dlog("SYSCTL: reboot unavailable"); return; }
        System.nativeCall(SysCtlErl.reboot, [], System.T_INT);
        dlog("SYSCTL: reboot returned unexpectedly");
    }
};

Tasks.Push(function() {
    if (!SysCtlInit()) { return; }
    SYSCTL.ID = SysCtl.ConsoleID();
    SYSCTL.MV = SysCtl.MechaconVersion();
    const mv = SysCtlErl.mvRaw || [0, 0, 0];
    const ver = (mv[0] << 16) | (mv[1] << 8) | mv[2];
    SYSCTL.FAN = ver >= 0x050400;
    dlog(`SYSCTL: mechacon=0x${ver.toString(16)} fan_control=${SYSCTL.FAN}`);
    if (UserConfig.FanSpeed > 0 && !SYSCTL.FAN) {
        // A fan level saved before the version gate existed would crash
        // the EE on old mechacons (SCMD 0x28 unsupported). Heal the cfg.
        UserConfig.FanSpeed = 0;
        CfgMan.PropertySet("main.cfg", "fan", "0");
        dlog("SYSCTL: fan unsupported, cfg fan reset to 0");
    }
    if (UserConfig.FanSpeed > 0) { SysCtl.FanSpeed(UserConfig.FanSpeed); }
});
