// Labyrinth.ts -- the labyrinth's timer row, the reset time and the stored
// count of draws.
//
// The fights are in LabyrinthAuto.ts; the team editor and the choice on the
// board and of the relic are in features/labyrinth.
//
// Used by: Module/LabyrinthAuto.ts, Service/InfoService.ts, Service/Pipeline.config.ts
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getStoredJSON, setStoredValue } from "../core/storage/storage";
import { convertTimeToInt } from "../game/timerText";
import { getTimeLeft } from "../mechanics/timeLeft";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { getSecondsLeft } from "../core/timers/timers";
import { pInfoRow } from "../core/pInfoRow";
import { logHHAuto } from "../core/log/log";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";
import { LabyDrawState, parseLabyDrawState } from "../features/labyrinth/draws";

export class Labyrinth {
    static isEnabled(){
        return ConfigHelper.getHHScriptVars("isEnabledLabyrinth",false); // more than 14 girls
    }

    static getPinfo() {
        const title = getTextForUI("autoLabyrinthTitle", "elementText");
        const timeLeft = getTimeLeft('nextLabyrinthTime');
        if (!Labyrinth.isPausedForDraws()) return pInfoRow(title, timeLeft);
        // Yellow, not the red of the blockers: the rest of the script carries on.
        return pInfoRow(title, `${timeLeft} (${getTextForUI("autoLabyrinthDrawPause", "elementText")})`,
            { style: 'color:yellow!important;' });
    }

    /** Draws in a row against one opponent and the pause they caused (#1904, LabyrinthAuto). */
    static readDrawState(): LabyDrawState {
        return parseLabyDrawState(getStoredJSON<unknown>(HHStoredVarPrefixKey + TK.labyrinthDraws, null));
    }

    static saveDrawState(state: LabyDrawState): void {
        setStoredValue(HHStoredVarPrefixKey + TK.labyrinthDraws, JSON.stringify(state));
    }

    /** True while the labyrinth timer runs out a pause that draws caused. */
    static isPausedForDraws(): boolean {
        return Labyrinth.readDrawState().pausedUntil > nowMs() && getSecondsLeft('nextLabyrinthTime') > 0;
    }

    static getResetTime() {
        const timerRequest = `.cleared-labyrinth-container:visible .labyrinth-timer span[rel=expires]`;

        if ($(timerRequest).length > 0) {
            const labyrinthTimer = Number(convertTimeToInt($(timerRequest).text()));
            return labyrinthTimer;
        }
        logHHAuto('ERROR: can\'t get labyrinth reset time, default to maxCollectionDelay');
        return ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
    }
}