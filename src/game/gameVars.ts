// gameVars.ts
//
// Reads and writes the game's page globals by their dotted name. A name that
// the game variables (HHEnvVariables.ts) know is replaced by its value there,
// and "Hero.x" finds "shared.Hero.x" where the game has moved it.
//
// Used by: nearly every module that reads game data

import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "./ConfigHelper";

function prefixIfNeeded(infoSearched:string){
    if (!!unsafeWindow.shared && infoSearched.indexOf('Hero.') === 0) {
        infoSearched = 'shared.' + infoSearched;
    }
    return infoSearched;
}

export function getHHVars(infoSearched:string, logging = true): any
{
    let returnValue:any = unsafeWindow;
    if (ConfigHelper.getHHScriptVars(infoSearched,false) !== null)
    {
        infoSearched = ConfigHelper.getHHScriptVars(infoSearched);
    }
    infoSearched = prefixIfNeeded(infoSearched);

    const splittedInfoSearched = infoSearched.split(".");

    for (let i=0;i<splittedInfoSearched.length;i++)
    {
        if (returnValue[splittedInfoSearched[i]] === undefined)
        {
            if (logging)
            {
                logHHAuto("HH var not found : "+infoSearched+" ("+splittedInfoSearched[i]+" not defined).");
            }
            return null;
        }
        else
        {
            returnValue = returnValue[splittedInfoSearched[i]];
        }
    }
    return returnValue;
}

export function setHHVars(infoSearched: any, newValue: any): any
{
    let returnValue:any = unsafeWindow;
    if (ConfigHelper.getHHScriptVars(infoSearched,false) !== null)
    {
        infoSearched = ConfigHelper.getHHScriptVars(infoSearched);
    }
    infoSearched = prefixIfNeeded(infoSearched);

    const splittedInfoSearched = infoSearched.split(".");

    for (let i=0;i<splittedInfoSearched.length;i++)
    {
        if (returnValue[splittedInfoSearched[i]] === undefined)
        {
            logHHAuto("HH var not found : "+infoSearched+" ("+splittedInfoSearched[i]+" not defined).");
            return -1;
        }
        else if ( i === splittedInfoSearched.length - 1)
        {
            returnValue[splittedInfoSearched[i]] = newValue;
            return 0;
        }
        else
        {
            returnValue = returnValue[splittedInfoSearched[i]];
        }
    }
}
