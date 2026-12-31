/**
 * The script's log call.
 *
 * logHHAuto prints a line to the console and writes it into the log ring
 * (logStore.ts), which is in sessionStorage so that the history survives the
 * constant page reloads. The file a player attaches to a bug report is made
 * outside core/, in ui/debugLogFile.ts.
 */

import { nowMs } from "../clock";
import { appendLog } from "./logStore";

// Called before every line is written. The pipeline logger uses it to write
// out the lines it holds back for a run in progress (flushHeld in pipeLogger.ts), so
// they stay in front of the line that follows. A setter, because pipeLogger
// imports this module and not the other way round.
let beforeLogHook: (() => void) | null = null;
export function setBeforeLogHook(hook: (() => void) | null): void { beforeLogHook = hook; }

/**
 * Write a timestamped log entry to both the browser console and persistent
 * storage. Automatically detects the calling function name from the stack
 * trace and uses it as part of the log key.
 *
 * Accepts any number of arguments: a single string is stored as-is;
 * objects are JSON-serialized with circular-reference protection.
 *
 * The line goes to logStore.ts, which batches writes into a ring of text
 * chunks and drops the oldest chunk when the browser runs out of room.
 * Duplicate keys within the same millisecond get a numeric suffix when the
 * export is rebuilt.
 */
export function logHHAuto(...args: unknown[])
{
    if (beforeLogHook !== null) beforeLogHook();

    const stackTrace = (new Error()).stack || '';
    let match: string[] | null | undefined
    // Chrome: the first named frame above logHHAuto. Then Firefox.
    const regExps = [/\n\s+at (?!(?:Object\.)?logHHAuto )(?:Object\.)?([\w_.]+) \((\S+)\)/, /\n([\w_.]+)@(\S+)/];
    regExps.forEach(element => {
        if(!(match && match.length >= 2)) match = stackTrace.match(element);
    });
    if(!(match && match.length >= 2)) match = ['Unknown','Unknown'];

    const callerName = match[1];

    const currDate = new Date(nowMs());
    // The console keeps the readable stamp; storage gets the compact one.
    const prefix = currDate.toLocaleString()+"."+String(currDate.getMilliseconds()).padStart(3, "0")+":"+callerName;
    var text: string;

    // JSON.stringify replacer that tracks seen objects to avoid
    // "Converting circular structure to JSON" errors.
    const getCircularReplacer = () => {
        const seen = new WeakSet();
        return (key: string, value: unknown) => {
            if (typeof value === 'object' && value !== null) {
                if (seen.has(value)) {
                    return;
                }
                seen.add(value);
            }
            return value;
        };
    };
    if (args.length === 1)
    {
        if (typeof args[0] === 'string' || args[0] instanceof String)
        {
            text = args[0] as string;
        }
        else
        {
            text = JSON.stringify(args[0], getCircularReplacer(), 2);
        }
    }
    else
    {
        text = JSON.stringify(args, getCircularReplacer(), 2);
    }
    console.log(prefix + ":" + text);
    appendLog(currDate.getTime(), callerName, text);

}
