// mythicEventPage.ts -- the shard panel on the tab of a mythic event (event.html).
import { convertTimeToInt } from "./timerText";

const SHARDS_INFO = '#events .nc-panel .nc-panel-body .nc-event-reward-container .nc-events-prize-locations-container .shards-info';

export interface MythicWave {
    /** Shards left to win in this wave. */
    shardsLeft: number;
    /** Undefined when the panel shows no countdown: no wave follows. */
    secondsToNextWave: number | undefined;
}

/** The wave the open tab shows, undefined without the panel. */
export function readMythicWave(): MythicWave | undefined {
    const shards = $(`${SHARDS_INFO} span.number`);
    if (shards.length === 0) return undefined;
    const countdown = $(`${SHARDS_INFO} span.timer`);
    return {
        shardsLeft: Number(shards[0].innerText),
        secondsToNextWave: countdown.length > 0 ? convertTimeToInt(countdown[0].innerText) : undefined,
    };
}
