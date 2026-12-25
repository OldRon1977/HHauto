// ConfigHelper.ts
//
// Which game the page belongs to, and the value a game variable has there:
// the one of the variant if it sets one, else the global one. A feature flag
// can be switched off for the game of the page.
//
// Used by: nearly every module, for page IDs, selectors and feature flags

import { logHHAuto } from "../core/log/log";
import { HHEnvVariables, HHKnownEnvironnements } from "./HHEnvVariables";

let onUnknownHost: (hostname: string) => void = () => {};

/** What to do on every lookup from a host that is no known game; src/index.ts shows a popup. */
export function setOnUnknownHost(callback: (hostname: string) => void): void {
    onUnknownHost = callback;
}

/** Switches a feature flag of the running game off, until the page is loaded again. */
export function disableFeatureFlag(id: string): void {
    (HHEnvVariables as any)[ConfigHelper.getHHScriptVars("HHGameName")][id] = false;
}

export class ConfigHelper {

    static getEnvironnement()
    {
        let environnement = "global";
        if ((HHKnownEnvironnements as any)[window.location.hostname] !== undefined)
        {
            environnement= (HHKnownEnvironnements as any)[window.location.hostname].name;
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

    static getHHScriptVars(id:string, logNotFound = true): any
    {
        const environnement = ConfigHelper.getEnvironnement();
        if ((HHEnvVariables as any)[environnement] !== undefined && (HHEnvVariables as any)[environnement][id] !== undefined)
        {
            return (HHEnvVariables as any)[environnement][id];
        }
        else
        {
            if ((HHEnvVariables as any)["global"] !== undefined && (HHEnvVariables as any)["global"][id] !== undefined )
            {
                return (HHEnvVariables as any)["global"][id];
            }
            else
            {
                if (logNotFound)
                {
                    logHHAuto("not found var for "+environnement+"/"+id);
                }
                return null;
            }
        }
    }
}