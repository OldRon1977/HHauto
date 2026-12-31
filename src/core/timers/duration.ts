// duration.ts
//
// Seconds as text for the player and for the log. Pure conversion: no clock,
// no storage, no translated texts.

/** "01:18:00:20" for days, hours, minutes, seconds. Leading zero parts are left out. */
export function toHHMMSS(secs: number | string): string {
    var sec_num = parseInt(secs as string, 10);
    var days = Math.floor(sec_num / 86400);
    var hours = Math.floor(sec_num / 3600) % 24;
    var minutes = Math.floor(sec_num / 60) % 60;
    var seconds = sec_num % 60;
    var n=0;
    return [days,hours,minutes,seconds]
        .map(v => v < 10 ? "0" + v : v)
        .filter((v,_i) => {if (v !== "00"){n++; return true;} return n > 0})
        .join(":");
}

/** The same parts as JSON text, for log lines. */
export function debugDate(sec_num: number): string {
    const days = Math.floor(sec_num / 86400);
    const hours = Math.floor(sec_num / 3600) % 24;
    const minutes = Math.floor(sec_num / 60) % 60;
    const seconds = sec_num % 60;
    return JSON.stringify({days:days,hours:hours,minutes:minutes,seconds:seconds});
}
