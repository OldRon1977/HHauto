// mousePause.ts
//
// Holds the automation while the player uses the page: every mouse move,
// scroll and click starts a pause of Setting_mousePauseTimeout.
//
// The flag in memory does not survive a page load, and the game navigates by
// full page loads. Without more, the first tick after the player opened a page
// comes before any new mouse event, and the script leaves the page the player
// just opened (#1774). So the time of the last activity is kept in
// sessionStorage, which survives a reload in the same tab, and nothing runs for
// a short time after every page load while the mouse pause is on.
//
// During the pause AutoLoop runs neither the block pipeline nor the change
// between paranoia burst and rest.
//
// Declares the two settings and the stored time. app/stateSetup.ts loads
// this file, so that they are registered whoever else imports it.
import { nowMs } from "../clock";
import { defineState } from "../state/defineState";
import { booleanType, numberType } from "../state/stateTypes";

// This file runs once per page load, so this is about when the page loaded.
const SCRIPT_STARTED_AT_MS = nowMs();

/** After a page load nothing runs for this long (#1774). */
const STARTUP_GRACE_MS = 2000;

/** mousemove fires very often; the time is stored at most this often. */
const ACTIVITY_WRITE_THROTTLE_MS = 500;

export const mousePauseEnabled = defineState({
    key: "Setting_mousePause",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

const mousePauseTimeoutMs = defineState({
    key: "Setting_mousePauseTimeout",
    kind: "setting",
    // An emptied input field means no pause, not the default.
    type: { ...numberType, parse: (text) => Number.isInteger(Number(text)) ? Number(text) : undefined },
    default: 5000,
    menu: { pattern: "[0-9]+" },
});

const lastActivityAtMs = defineState({
    key: "Temp_mouseLastActivity",
    kind: "session",
    type: numberType,
});

let isMouseBusy = false;
let mouseBusyTimeout: ReturnType<typeof setTimeout> | undefined;
let lastActivityWriteAtMs = 0;

function storeActivity(): void {
    const now = nowMs();
    if (now - lastActivityWriteAtMs < ACTIVITY_WRITE_THROTTLE_MS) return;
    lastActivityWriteAtMs = now;
    lastActivityAtMs.write(now);
}

function startMousePause(durationMs: number): void {
    clearTimeout(mouseBusyTimeout);
    isMouseBusy = true;
    mouseBusyTimeout = setTimeout(() => { isMouseBusy = false; }, durationMs);
    storeActivity();
}

/**
 * Whether the automation waits for the player: activity on this page, activity
 * just before the page was loaded, or a page that has only just loaded. Always
 * false while the mouse pause is off.
 */
export function isUserPauseActive(): boolean {
    if (!mousePauseEnabled.read()) return false;
    if (isMouseBusy) return true;

    const now = nowMs();
    const lastActivity = lastActivityAtMs.read() ?? 0;
    if (lastActivity > 0 && now - lastActivity < mousePauseTimeoutMs.read()) return true;
    return now - SCRIPT_STARTED_AT_MS < STARTUP_GRACE_MS;
}

/** Start a pause with every mouse event. A changed timeout counts from the next page on. */
export function bindMouseEvents(): void {
    const durationMs = mousePauseTimeoutMs.read();
    const onActivity = () => startMousePause(durationMs);
    document.onmousemove = onActivity;
    document.onscroll = onActivity;
    document.onmouseup = onActivity;
}
