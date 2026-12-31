// getTextForUI.ts -- The texts the script shows, in the language of the page.
//
// A translation that is missing, or older than the English entry, gives way to
// the English text: a new or changed text shows at once, before the
// translators catch up.
//
// core, game, mechanics and features do not import this file. They get the
// function from their caller (GetText in core/feature/GetText.ts).
import { logHHAuto } from "../../core/log/log";
import { getLanguageCode } from "../../game/language";
import { HHAuto_ToolTips } from "./empty";
// Side-effect imports: they fill HHAuto_ToolTips.
import "./en";
import "./fr";
import "./de";
import "./es";

/**
 * Compares two version strings numerically.
 *
 * @returns `0` equal, `1` a is greater than b, `-1` b is greater than a
 */
function cmpVersions(a: string, b: string)
{
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) ;
}

export function getTextForUI(id: string, type: string)
{
    const HHAuto_Lang = getLanguageCode();
    let defaultLanguageText = null;
    let defaultLanguageVersion = "0";

    if (HHAuto_ToolTips['en'] !== undefined && HHAuto_ToolTips['en'][id] !== undefined && HHAuto_ToolTips['en'][id][type] !== undefined)
    {
        defaultLanguageText = HHAuto_ToolTips['en'][id][type];
        defaultLanguageVersion = HHAuto_ToolTips['en'][id].version;
    }

    if (HHAuto_ToolTips[HHAuto_Lang] !== undefined && HHAuto_ToolTips[HHAuto_Lang][id] !== undefined && HHAuto_ToolTips[HHAuto_Lang][id][type] !== undefined && cmpVersions(HHAuto_ToolTips[HHAuto_Lang][id].version , defaultLanguageVersion) >= 0)
    {
        return HHAuto_ToolTips[HHAuto_Lang][id][type];
    }
    else
    {
        if (defaultLanguageText !== null)
        {
            return defaultLanguageText;
        }
        else
        {
            logHHAuto("not found text for "+HHAuto_Lang+"/"+id+"/"+type);
            return HHAuto_Lang+"/"+id+"/"+type+" not found.";
        }
    }
}
