// ConfigHelper.ts
//
// Which game the page belongs to, and the value a game variable has there:
// the one of the variant if it sets one, else the global one. A feature flag
// can be switched off for the game of the page.
//
// Used by: nearly every module, for page IDs, selectors and feature flags

import { logHHAuto } from "../core/log/log";
import { GameVariables, SiteVariables } from "./gameVariableTypes";
import { HHEnvVariables, HHKnownEnvironnements } from "./HHEnvVariables";

let onUnknownHost: (hostname: string) => void = () => {};

/** What to do on every lookup from a host that is no known game; src/index.ts shows a popup. */
export function setOnUnknownHost(callback: (hostname: string) => void): void {
    onUnknownHost = callback;
}

/** Switches a feature flag of the running game off, until the page is loaded again. */
export function disableFeatureFlag(id: `isEnabled${string}`): void {
    HHEnvVariables[String(ConfigHelper.getHHScriptVars("HHGameName"))][id] = false;
}

/** The value a variable has in one entry, also for a name that no entry declares. */
function readVariable(environnement: string, id: string): unknown {
    const variables: Record<string, unknown> | undefined = HHEnvVariables[environnement];
    return variables?.[id];
}

export class ConfigHelper {

    static getEnvironnement()
    {
        let environnement = "global";
        if (HHKnownEnvironnements[window.location.hostname] !== undefined)
        {
            environnement= HHKnownEnvironnements[window.location.hostname].name;
        }
        else
        {
            onUnknownHost(window.location.hostname);
        }
        return environnement;
    }

    static isPshEnvironnement()
    {
        return ["PH_prod","NPH_prod"].includes(ConfigHelper.getEnvironnement());
    }

    /** A name that no entry declares has the type unknown; its value is null. */
    static getHHScriptVars<K extends keyof GameVariables>(id: K, logNotFound?: boolean): GameVariables[K];
    static getHHScriptVars<K extends keyof SiteVariables>(id: K, logNotFound?: boolean): SiteVariables[K] | null;
    static getHHScriptVars(id: string, logNotFound?: boolean): unknown;
    static getHHScriptVars(id: string, logNotFound = true): unknown
    {
        const environnement = ConfigHelper.getEnvironnement();
        const value = readVariable(environnement, id) ?? readVariable("global", id);
        if (value !== undefined)
        {
            return value;
        }
        if (logNotFound)
        {
            logHHAuto("not found var for "+environnement+"/"+id);
        }
        return null;
    }
}
