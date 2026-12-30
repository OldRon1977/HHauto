// timerText.ts
//
// Reads the game's timer texts back into seconds. The game writes them with
// the unit letters of the page's language ("2d 5h", in French "2j 5h"), see
// timeUnitLabels.ts.
import { randomInterval } from "../core/random";
import { logHHAuto } from "../core/log/log";
import { timeUnitLabels } from "./timeUnitLabels";

/**
 * Seconds of a timer text. A text that cannot be read gives 15 to 17 minutes,
 * so that the caller looks again soon, or -1 without failSafe.
 */
export function convertTimeToInt(remainingTimer: string, failSafe=true): number {
    let newTimer = 0;
    if (remainingTimer && remainingTimer.length > 0) {
        try{
            const splittedTime = remainingTimer.trim().split(' ');
            for (let i = 0; i < splittedTime.length; i++) {
                const timerSymbol = splittedTime[i].match(/[^0-9]+/)![0];
                switch (timerSymbol) {
                    case timeUnitLabels.days:
                        newTimer += parseInt(splittedTime[i])*86400;
                        break;
                    case timeUnitLabels.hours:
                        newTimer += parseInt(splittedTime[i])*3600;
                        break;
                    case timeUnitLabels.minutes:
                        newTimer += parseInt(splittedTime[i])*60;
                        break;
                    case timeUnitLabels.seconds:
                        newTimer += parseInt(splittedTime[i]);
                        break;
                    default:
                        logHHAuto('Timer symbol not recognized: ' + timerSymbol);
                }
            }
        } catch (error) {
            const { errName, message } = error as { errName?: unknown; message?: unknown };
            if (failSafe) {
                logHHAuto(`ERROR: occured, reset to 15min: ${errName}, ${message}`);
                newTimer = randomInterval(15 * 60, 17 * 60);
            } else {
                logHHAuto(`ERROR: occured, return -1: ${errName}, ${message}`);
                newTimer = -1;
            }
        }
    } else {
        if (failSafe) {
            logHHAuto('No valid timer definitions, reset to 15min');
            newTimer = randomInterval(15 * 60, 17 * 60);
        } else {
            logHHAuto('No valid timer definitions, return -1');
            newTimer = -1;
        }
    }
    return newTimer;
}
