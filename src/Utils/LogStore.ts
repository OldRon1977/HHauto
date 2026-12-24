/**
 * Ring buffer for the debug log.
 *
 * The point of the chunk ring is that the cost of writing a line does not grow
 * with the size of the log: a single JSON blob under one key has to be parsed,
 * pruned, serialised and written back for every line, which caps the log at
 * half an hour before it becomes the most expensive thing the script does
 * (#1815). Here a line costs one append.
 *
 * The store writes plain text into a ring of chunks:
 *
 *   - a line is pushed into an in-memory array (no storage access at all),
 *   - the array is flushed after 4 KB or one second, whichever comes first,
 *   - a flush appends to the CURRENT chunk only, so one write moves at most
 *     CHUNK_BYTES, not the whole log,
 *   - when a chunk is full the next one is taken and cleared, so the oldest
 *     content falls out of the ring in chunk-sized steps.
 *
 * The ring is generous and a quota error drops the oldest chunk and retries,
 * so the log grows to whatever the browser allows -- roughly 4-8 MB, which is
 * several hours of a busy session.
 *
 * The same line repeated straight after itself -- same caller, same text --
 * is not stored again. It is counted, and when a different line comes, the
 * page goes or the log is read, one line says how often and until when:
 * "(same line N more times)", stamped with the last repeat. "Mouse pause
 * active, holding automation." alone wrote one line every two seconds.
 *
 * On disk a line is `<epoch-ms base36> TAB <caller> TAB <text>`, newlines in
 * the text escaped: about 60 bytes per line. The export rebuilds the shape the
 * debug log readers expect (`"<date>.<ms>:<caller>": text`).
 *
 * Storage access here is deliberately direct rather than through
 * getStoredValue/setStoredValue: those route through the registry and the
 * quota-retry path, and the quota-retry path clears the log -- which is this
 * module. Keeping it out of that cycle is the point.
 */

import { HHStoredVarPrefixKey, TK } from "../config/StorageKeys";
import { nowMs } from "../core/clock";

/** Chunks in the ring. The ring shrinks by itself when the browser refuses. */
const MAX_CHUNKS = 64;
/** Bytes per chunk. One flush rewrites at most this much. */
const CHUNK_BYTES = 128_000;
/** Flush thresholds: whichever is reached first. */
const FLUSH_BYTES = 4_000;
const FLUSH_MS = 1_000;
/**
 * Chunks the quota-recovery path sacrifices before it resorts to clearLog().
 * Two are 256 KB, orders of magnitude more than the write that failed -- and
 * the log a bug report is written from survives.
 */
const RECOVERY_DROP_CHUNKS = 2;

// Both computed at call time, never at module scope: a top-level read of
// the prefix crashes on a circular import.
const idxKey = () => HHStoredVarPrefixKey + "Temp_LogIdx";
const chunkKey = (i: number) => HHStoredVarPrefixKey + "Temp_Log" + i;

interface RingIndex {
    /** Chunk currently being appended to. */
    cur: number;
    /** Chunks in use, oldest first. */
    used: number[];
}

/**
 * Local instead of Utils.safeJsonParse: that module reaches StorageHelper,
 * and the logger must not depend on the thing whose quota errors it recovers
 * from (it would also add an import cycle).
 */
function parseOr<T>(raw: string | null, fallback: T): T {
    if (!raw) return fallback;
    try { return JSON.parse(raw) as T; } catch { return fallback; }
}

let pending: string[] = [];
/** The last line taken, and how often it came again since (see header). */
let lastCaller = "";
let lastText: string | null = null;
let repeats = 0;
let lastRepeatMs = 0;
let pendingBytes = 0;
let hooked = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function readIndex(): RingIndex {
    const raw = sessionStorage.getItem(idxKey());
    const idx = parseOr<RingIndex>(raw, { cur: 0, used: [0] });
    if (!idx || typeof idx.cur !== "number" || !Array.isArray(idx.used) || idx.used.length === 0) {
        return { cur: 0, used: [0] };
    }
    return idx;
}

function writeIndex(idx: RingIndex): void {
    sessionStorage.setItem(idxKey(), JSON.stringify(idx));
}

/** Drop the oldest chunk. Returns false when only the current one is left. */
function dropOldest(idx: RingIndex): boolean {
    if (idx.used.length <= 1) return false;
    const oldest = idx.used.shift() as number;
    sessionStorage.removeItem(chunkKey(oldest));
    return true;
}

/**
 * Write `text` into the current chunk, making room by dropping older chunks
 * when the browser refuses. Returns false only when even an empty ring cannot
 * take the write -- then the log gives up rather than fighting the page for
 * storage.
 */
function writeChunk(idx: RingIndex, text: string): boolean {
    for (;;) {
        try {
            sessionStorage.setItem(chunkKey(idx.cur), text);
            return true;
        } catch {
            if (!dropOldest(idx)) {
                // Nothing left to sacrifice: keep the newest lines, lose the rest.
                try {
                    sessionStorage.setItem(chunkKey(idx.cur), text.slice(-FLUSH_BYTES));
                    return true;
                } catch {
                    return false;
                }
            }
            writeIndex(idx);
        }
    }
}

/** Move to the next chunk of the ring and clear it. */
function advance(idx: RingIndex): void {
    idx.cur = (idx.cur + 1) % MAX_CHUNKS;
    sessionStorage.removeItem(chunkKey(idx.cur));
    // A chunk that comes round again is the newest one, so it has to leave its
    // old place in the age order first.
    idx.used = idx.used.filter(i => i !== idx.cur);
    idx.used.push(idx.cur);
    if (idx.used.length > MAX_CHUNKS) dropOldest(idx);
}

/** Push everything pending into storage. Called on a timer, and on page exit. */
export function flushLog(): void {
    if (flushTimer !== null) { clearTimeout(flushTimer); flushTimer = null; }
    if (pending.length === 0) return;
    const text = pending.join("");
    pending = [];
    pendingBytes = 0;

    const idx = readIndex();
    const current = sessionStorage.getItem(chunkKey(idx.cur)) ?? "";
    if (current.length + text.length > CHUNK_BYTES && current.length > 0) {
        advance(idx);
        writeChunk(idx, text);
    } else {
        writeChunk(idx, current + text);
    }
    writeIndex(idx);
}

/**
 * The page is about to go away -- and it goes away constantly, because the
 * script navigates. Without this the last second of lines would be lost on
 * every single page change, which is precisely where the interesting ones are.
 */
function installExitHook(): void {
    if (hooked || typeof window === "undefined" || !window.addEventListener) return;
    hooked = true;
    const flushAll = () => { writeRepeats(); flushLog(); };
    window.addEventListener("pagehide", flushAll);
    window.addEventListener("beforeunload", flushAll);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") flushAll();
    });
}

/**
 * Append one line. This is the hot path: no storage access, no serialising.
 *
 * The one-second deadline is a real timer, not a check on the next call. A
 * context that logs a line and then goes quiet -- the game's own iframes do
 * exactly that -- would otherwise sit on it until it was unloaded, and the
 * line would land in the ring long after the ones around it, by up to the best
 * part of an hour.
 */
export function appendLog(epochMs: number, caller: string, text: string): void {
    installExitHook();
    const value = String(text);
    if (lastText !== null && value === lastText && caller === lastCaller) {
        repeats++;
        lastRepeatMs = epochMs;
        return;
    }
    writeRepeats();
    lastCaller = caller;
    lastText = value;
    pushLine(epochMs, caller, value);
}

/** Queue one line for the next flush. */
function pushLine(epochMs: number, caller: string, text: string): void {
    const line = epochMs.toString(36) + "\t" + caller + "\t"
        + text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n") + "\n";
    pending.push(line);
    pendingBytes += line.length;
    if (pendingBytes >= FLUSH_BYTES) { flushLog(); return; }
    if (flushTimer === null && typeof setTimeout === "function") {
        flushTimer = setTimeout(flushLog, FLUSH_MS);
    }
}

/**
 * Write the count of repeats of the last line, if any, as a line of its own.
 * The next identical line after this starts a new count.
 */
function writeRepeats(): void {
    if (repeats === 0) return;
    const n = repeats;
    repeats = 0;
    lastText = null;
    pushLine(lastRepeatMs, lastCaller, `(same line ${n} more time${n === 1 ? "" : "s"})`);
}

/** The whole ring as raw text, oldest line first. */
export function readLogText(): string {
    writeRepeats();
    flushLog();
    const idx = readIndex();
    return idx.used.map(i => sessionStorage.getItem(chunkKey(i)) ?? "").join("");
}

/**
 * The log in the shape the debug export has always had:
 * `{ "<locale date>.<ms>:<caller>": text }`, duplicates within one
 * millisecond suffixed `-1`, `-2`, ... Existing readers of a debug log --
 * including the ones in the issue threads -- keep working unchanged.
 * The milliseconds have three digits (".005", not ".5", which read as half a
 * second); the export names the time zone the dates are in once, in its head
 * (saveHHDebugLog).
 */
export function readLogAsObject(): Record<string, string> {
    const out: Record<string, string> = {};
    // Sorted by time, not by position in the ring: a frame that flushes late
    // would otherwise drop an old line in the middle of newer ones and make
    // the log look like it jumped backwards.
    const decoded: Array<[number, string, string]> = [];
    for (const line of readLogText().split("\n")) {
        if (!line) continue;
        const first = line.indexOf("\t");
        const second = line.indexOf("\t", first + 1);
        if (first < 0 || second < 0) continue;
        const ms = parseInt(line.slice(0, first), 36);
        if (!Number.isFinite(ms)) continue;
        const caller = line.slice(first + 1, second);
        // One pass, so an escaped backslash is not re-read as an escape.
        const text = line.slice(second + 1).replace(/\\(.)/g, (_m, c) => (c === "n" ? "\n" : c));
        decoded.push([ms, caller, text]);
    }
    decoded.sort((a, b) => a[0] - b[0]);
    for (const [ms, caller, text] of decoded) {
        const d = new Date(ms);
        const base = d.toLocaleString() + "." + String(d.getMilliseconds()).padStart(3, "0") + ":" + caller;
        let key = base;
        for (let n = 1; Object.prototype.hasOwnProperty.call(out, key) && n < 10; n++) key = base + "-" + n;
        out[key] = text;
    }
    return out;
}

/**
 * Free room for somebody else's write by dropping the oldest chunks.
 *
 * The ring already gives ground when its *own* write is refused (writeChunk ->
 * dropOldest). A quota error from another writer used to take the whole log
 * instead, which is the one thing a bug report needs -- measured on a real
 * session: a single quota error on an unrelated key at 09:34 left a log that
 * began at 09:34, five hours short of the run it was meant to document.
 *
 * Returns how many chunks were actually dropped; 0 means the ring holds only
 * the chunk being written to and the caller has to fall back to clearLog().
 */
export function dropOldestChunks(count: number = RECOVERY_DROP_CHUNKS): number {
    const idx = readIndex();
    let dropped = 0;
    for (let i = 0; i < count; i++) {
        if (!dropOldest(idx)) break;
        dropped++;
    }
    if (dropped > 0) writeIndex(idx);
    return dropped;
}

/** Drop the whole log. Used by the quota-recovery path, which must not write. */
export function clearLog(): void {
    pending = [];
    pendingBytes = 0;
    lastText = null;
    repeats = 0;
    const idx = readIndex();
    for (const i of idx.used) sessionStorage.removeItem(chunkKey(i));
    sessionStorage.removeItem(idxKey());
    sessionStorage.removeItem(HHStoredVarPrefixKey + TK.Logging);
}

/**
 * Carry a log written into the single-key buffer (8.10.46 and older) into the
 * ring, once. That buffer lives in the same tab, so on the reload that brings
 * the new version in it still holds the running session; throwing it away
 * would lose exactly the history the user was collecting.
 */
export function importLegacyLog(): void {
    const legacyKey = HHStoredVarPrefixKey + TK.Logging;
    const raw = sessionStorage.getItem(legacyKey);
    if (!raw || !raw.startsWith("{")) return;
    const old = parseOr<Record<string, string>>(raw, {});
    sessionStorage.removeItem(legacyKey);
    if (!old) return;
    // Key shape: "<locale date>.<ms>:<caller>". The date is not worth
    // re-parsing across locales -- the order is what matters, so the imported
    // lines get synthetic stamps that keep their order and stay distinct,
    // ending just before now.
    const entries = Object.entries(old);
    const base = nowMs() - entries.length;
    entries.forEach(([key, text], i) => {
        const caller = key.slice(key.lastIndexOf(":") + 1);
        appendLog(base + i, caller || "imported", String(text));
    });
    flushLog();
}
