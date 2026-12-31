// gameVars.ts
//
// Reads and writes the game's page globals by their dotted name. A name that
// the game variables (HHEnvVariables.ts) know is replaced by its value there,
// and "Hero.x" finds "shared.Hero.x" where the game has moved it.
//
// Used by: nearly every module that reads game data

import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "./ConfigHelper";

type GameObject = Record<string, unknown>;

/** The names on the way from the window to the value. */
function resolvePath(infoSearched: string): string[] {
    let path = String(ConfigHelper.getHHScriptVars(infoSearched, false) ?? infoSearched);
    if (!!unsafeWindow.shared && path.startsWith("Hero.")) path = "shared." + path;
    return path.split(".");
}

function logNotFound(path: string[], name: string): void {
    logHHAuto("HH var not found : "+path.join(".")+" ("+name+" not defined).");
}

/** Null when a name on the way is not defined; a value of the game's is returned as it is. */
export function getHHVars(infoSearched: string, logging = true): unknown
{
    const path = resolvePath(infoSearched);
    let value: unknown = unsafeWindow;
    for (const name of path)
    {
        value = (value as GameObject)[name];
        if (value === undefined)
        {
            if (logging) logNotFound(path, name);
            return null;
        }
    }
    return value;
}

/** The time of the game's server when the page was loaded, in seconds. Where the page does not say it is null, which counts as 0. */
export function readServerNow(): number
{
    return getHHVars("server_now_ts") as number;
}

/** Overwrites a value the game has defined; one it has not is only logged. */
export function setHHVars(infoSearched: string, newValue: unknown): void
{
    const path = resolvePath(infoSearched);
    let owner = unsafeWindow as unknown as GameObject;
    for (const [i, name] of path.entries())
    {
        if (owner[name] === undefined) return logNotFound(path, name);
        if (i === path.length - 1) owner[name] = newValue;
        else owner = owner[name] as GameObject;
    }
}
