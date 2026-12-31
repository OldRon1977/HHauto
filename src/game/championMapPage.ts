// championMapPage.ts -- the map of the champions (champions-map.html).

import { safeJsonParse } from "../core/json";
import { convertTimeToInt } from "./timerText";

/** What a stage gives, from its tooltip; only the fields the script reads. */
export type LockedStageRewards = {
    stage?: { girl_shards?: Array<{ id_girl: number }> };
} | null;

export interface MapChampion {
    /** 1 to 6, as in the address of the battle page. */
    id: number;
    /** What is done of the current stage, digits only: "0" for one nobody has started. */
    impression: string;
    /** Seconds until the champion or the team has rested, null without a countdown. */
    restSeconds: number | null;
}

/** The champions in the order of the map, which is that of their ids. */
export function readMapChampions(): MapChampion[] {
    // The first lair on the page belongs to none of the bars.
    const names = $("a.champion-lair div.champion-lair-name");
    return $("span.stage-bar-tier").toArray().map((bar, index) => {
        const rest = $(names[index + 1]).find("span[rel=expires]").text();
        return {
            id: index + 1,
            impression: (bar.getAttribute("hh_title") || "").split("/")[0].replace(/[^0-9]/gi, ""),
            restSeconds: rest.length > 0 ? Number(convertTimeToInt(rest)) : null,
        };
    });
}

/** The rewards of the first stage the player has not reached, null when there is none or it cannot be read. */
export function readLockedStage(championId: number): LockedStageRewards {
    const stage = $(`a.champion-lair[href*=${championId}] .stage-icon.locked`);
    if (stage.length === 0) return null;
    return safeJsonParse<LockedStageRewards>(stage[0].getAttribute("champion-rewards-tooltip"), null);
}
