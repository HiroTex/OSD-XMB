//////////////////////////////////////////////////////////////////////////
///*				   			  DATE								  *///
/// 				   		  										   ///
///		         This handles the time and date system.		           ///
/// 				   		  										   ///
//////////////////////////////////////////////////////////////////////////

class DateExtractor {
    constructor(startYear = 1970, endYear = 2099) {
        this.startYear = startYear;
        this.endYear = endYear;
        this.msPerDay = 86400000;
        this.yearTable = [];     // días acumulados por año desde startYear
        this.monthTables = {};   // días acumulados por mes en cada año

        this._buildTables();
    }

    // Año bisiesto (máscara rápida)
    _isLeapYear(year) {
        return (year & 3) === 0 && (year % 100 !== 0 || year % 400 === 0);
    }

    _buildTables() {
        let totalDays = 0;

        for (let y = this.startYear; y <= this.endYear; y++) {
            this.yearTable.push({ year: y, startDay: totalDays });

            const isLeap = this._isLeapYear(y);
            const dim = isLeap
                ? [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
                : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

            const acc = [];
            let days = 0;
            for (let i = 0; i < 12; i++) {
                acc.push(days);
                days += dim[i];
            }
            this.monthTables[y] = acc;
            totalDays += isLeap ? 366 : 365;
        }
    }

    extract(timezoneOffset, extraMs = 0) {
        const timestamp = Date.now() - 43200000 + extraMs; // Ajuste de 12 horas para Athena
        const totalDays = ~~(timestamp / this.msPerDay);
        const msOfDay = timestamp % this.msPerDay;

        // Hora, minuto, segundo, milisegundo
        let hour = ~~(msOfDay / 3600000);
        let minute = ~~(msOfDay / 60000) % 60;
        let second = ~~(msOfDay / 1000) % 60;
        let millisecond = msOfDay % 1000;

        // Buscar año usando tabla
        let year = this.startYear;
        for (let i = 0; i < this.yearTable.length; i++) {
            if (totalDays < this.yearTable[i].startDay) break;
            year = this.yearTable[i].year;
        }

        // Día del año
        const startOfYear = this.yearTable[year - this.startYear].startDay;
        let dayOfYear = totalDays - startOfYear;

        // Buscar mes usando tabla del año
        const monthTable = this.monthTables[year];
        let month = 0;
        while (month < 11 && dayOfYear >= monthTable[month + 1]) {
            month++;
        }

        let day = dayOfYear - monthTable[month] + 1;

        if (timezoneOffset !== 0) {
            minute += timezoneOffset;
            if (minute >= 60) {
                hour += ~~(minute / 60);
                minute %= 60;
            } else if (minute < 0) {
                hour += ~~(minute / 60) - 1;
                minute = (minute % 60 + 60) % 60;
            }
            if (hour >= 24) {
                day += ~~(hour / 24);
                hour %= 24;
            } else if (hour < 0) {
                day += ~~(hour / 24) - 1;
                hour = (hour % 24 + 24) % 24;
            }
            if (day > 31) {
                // Ajustar el día del mes
                const daysInMonth = monthTable[month + 1] - monthTable[month];
                if (day > daysInMonth) {
                    day -= daysInMonth;
                    month++;
                    if (month > 11) {
                        month = 0;
                        year++;
                        if (year > this.endYear) {
                            year = this.startYear; // Reiniciar al inicio
                        }
                    }
                }
            } else if (day < 1) {
                // Ajustar el día del mes hacia atrás
                month--;
                if (month < 0) {
                    month = 11;
                    year--;
                    if (year < this.startYear) {
                        year = this.endYear; // Reiniciar al final
                    }
                }
                const daysInPrevMonth = monthTable[month + 1] - monthTable[month];
                day += daysInPrevMonth;
            }
        }

        return {
            year,
            month: month + 1, // 1-based
            day,
            hour,
            minute,
            second,
            millisecond
        };
    }
}
function getTimezoneMinutes() {
    let gmtOffset = GetOsdConfig("Timezone");
    if ((gmtOffset & 0x400) !== 0) {
        gmtOffset ^= 0x7ff; // Flip bits
        gmtOffset += 1; 	// Add one
        gmtOffset *= -1; 	// Make it negative
        gmtOffset /= 60;	// Get Hours
    }

    if (gTimezone !== 0) { return gTimezone * 60; }
    else if (gmtOffset !== 0) { return gmtOffset * 60; }

    return 0;
}

function getLocalTime() {
    // Apply Timezone if necessary.
    const mOffset = getTimezoneMinutes();

    // Athena has a bug where the current time is shifted 12 hours ahead.
    gTime = gDateExtractor.extract(mOffset, gTimeOffset * 1000);
}

//////////////////////////////////////////////////////////////////////////
///*				   			  RTC  							  *///
/// 				   		  										   ///
///	  Handles reading and writing the console's hardware clock.	   	   ///
/// 				   		  										   ///
//////////////////////////////////////////////////////////////////////////

/*	Info:

    The hardware clock (RTC) is accessed through the CDVD
    S-Commands (sceCdReadClock / sceCdWriteClock), which are linked
    into the Athena binary, so their addresses can be resolved with
    System.findRelocObject and called with System.nativeCall.

    The RTC stores the wall time in BCD and keeps it in JST
    (UTC+9). The year field holds the years since 2000.

    sceCdCLOCK layout (8 bytes):
        0: Status   (read only)
        1: Second   (BCD)
        2: Minute   (BCD)
        3: Hour     (BCD)
        4: Padding
        5: Day      (BCD)
        6: Month    (BCD)
        7: Year     (BCD, years since 2000)

    Both functions return 1 on success and 0 on failure.

*/

function toBCD(value) {
    return ((((value / 10) | 0) << 4) | (value % 10));
}
function fromBCD(value) {
    return ((value >> 4) * 10) + (value & 0x0F);
}

const gRTCWritePtr = (typeof System.findRelocObject === "function") ? (System.findRelocObject("sceCdWriteClock") || 0) : 0;
const gRTCReadPtr  = (typeof System.findRelocObject === "function") ? (System.findRelocObject("sceCdReadClock") || 0) : 0;

function ReadRTCClock() {
    if (!gRTCReadPtr) { return false; }

    let clock = false;
    const buffer = new ArrayBuffer(8);
    const view = new Uint8Array(buffer);

    try {
        const result = System.nativeCall(gRTCReadPtr, [{ type: System.JS_BUFFER, value: buffer }], System.T_INT);
        if (result !== 1) { return false; }
        clock = {
            year: 2000 + fromBCD(view[7]),
            month: fromBCD(view[6]),
            day: fromBCD(view[5]),
            hour: fromBCD(view[3]),
            minute: fromBCD(view[2]),
            second: fromBCD(view[1])
        };
    } catch (e) {
        xlog(e);
        return false;
    }

    return clock;
}
function WriteRTCClock(year, month, day, hour, minute, second) {
    if (!gRTCWritePtr) { return false; }

    const buffer = new ArrayBuffer(8);
    const view = new Uint8Array(buffer);
    view[0] = 0; // Status
    view[1] = toBCD(second);
    view[2] = toBCD(minute);
    view[3] = toBCD(hour);
    view[4] = 0; // Padding
    view[5] = toBCD(day);
    view[6] = toBCD(month);
    view[7] = toBCD(year - 2000);

    try {
        const result = System.nativeCall(gRTCWritePtr, [{ type: System.JS_BUFFER, value: buffer }], System.T_INT);
        return (result === 1);
    } catch (e) {
        xlog(e);
        return false;
    }
}

//////////////////////////////////////////////////////////////////////////
///*				   		Set Date and Time				  *///
//////////////////////////////////////////////////////////////////////////

/*	Info:

    Sets the console clock to the given local date and time.

    The time is applied immediately through gTimeOffset, so the
    dashboard clock updates without a reboot. The offset is what
    the extractor pipeline needs to reach the requested moment and
    it keeps working after a reboot (it advances in real time
    together with the raw clock), which covers consoles with a dead
    RTC battery.

    When the RTC battery is working, the hardware clock is also
    written (it stores wall time in JST). In that case the offset
    is not persisted, so it won't be applied twice on the next boot.

*/

function SetDateAndTime(year, month, day, hour, minute) {
    const tzMinutes = getTimezoneMinutes();

    // The pipeline adds the timezone on top of the raw timestamp, so
    // the raw target is the requested local moment minus the timezone.
    const targetRawMs = Date.UTC(year, month - 1, day, hour, minute, 0) - (tzMinutes * 60000);

    const rawNowMs = Date.now() - 43200000; // Same 12 hours adjustment the extractor applies.
    gTimeOffset = Math.round((targetRawMs - rawNowMs) / 1000);
    getLocalTime();

    // A console with a dead battery resets the clock around the year
    // 2000 on every boot, making a hardware write pointless.
    let rtcOk = false;
    const nowClock = ReadRTCClock();
    const batteryOk = (nowClock !== false) && (Date.UTC(nowClock.year, nowClock.month - 1, nowClock.day) >= Date.UTC(2001, 0, 1));

    if (batteryOk) {
        const rtcWall = gDateExtractor.extract(0, (targetRawMs + 32400000) - rawNowMs); // RTC keeps wall time in JST (UTC+9)
        rtcOk = WriteRTCClock(rtcWall.year, rtcWall.month, rtcWall.day, rtcWall.hour, rtcWall.minute, 0);
    }

    if (!rtcOk) {
        // Persist the offset so the correction survives reboots. Not
        // persisted when the RTC write succeeded, to avoid applying
        // the same correction twice on the next boot.
        CfgMan.PropertySet("main.cfg", "timeOffset", gTimeOffset.toString());
    }
}

const gDateExtractor = new DateExtractor();
let gTimezone = parseFloat(GetCfgUserSetting("gTimezone"));
if (isNaN(gTimezone)) { gTimezone = 0; }
let gTimeOffset = parseInt(GetCfgUserSetting("timeOffset"));
if (isNaN(gTimeOffset)) { gTimeOffset = 0; }
let gTime = {};
getLocalTime();

console.log("INIT LIB: DATE COMPLETE");
