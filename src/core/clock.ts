// clock.ts
//
// The one place that asks for the current time, so a test can set it and
// nobody has to guess which of the browser's ways a file used. For a calendar
// date (hours, time zone, text) take new Date(nowMs()).
//
// This is the player's clock. The game's own time, server_now_ts, is another
// one and may differ from it.

/** Milliseconds since 1970. */
export function nowMs(): number {
    return Date.now();
}
