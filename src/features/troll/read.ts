// read.ts -- how many girls are left to win at each troll.

import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readListedGirls, readWaifuPageGirls } from "../../game/girlLists";
import type { GirlsById } from "../../game/girlLists";
import { readStoredHaremSize } from "../../mechanics/haremSize";
import { isMainAdventure } from "../../mechanics/trolls";

/** The girls of one troll by reward tier; 0 fills a tier without girls. */
type GirlTiers = (string | number)[][];

/**
 * The girls left by troll, troll 1 first; [] when the page cannot tell.
 *
 * Only the full harem can answer this. Every girl that is not in the list
 * counts as still to be won, so a partial list reports the maximum for every
 * troll -- the same answer as for a player who owns nothing. The home page has
 * handed over such a list, and its counts replaced the right ones for months,
 * because the harem page is visited rarely and the home page constantly
 * (#1864). A list shorter than the known harem is therefore no answer. While
 * the size is unknown any list is accepted.
 *
 * The waifu page's own list is not checked: the stored size is counted from it.
 * The other list was shorter there once, 22 girls instead of 24, and the script
 * reloaded the page every four seconds; where the 22 came from is not known.
 */
export function countGirlsLeft(): number[] {
    const waifuPageGirls = readWaifuPageGirls();
    const girls = waifuPageGirls ?? readListedGirls();
    if (!girls || girls.size === 0) return [];

    const haremSize = readStoredHaremSize();
    if (!waifuPageGirls && girls.size < haremSize) {
        logHHAuto(`Girl list holds ${girls.size} of ${haremSize} known girls, so it is not the harem. Keeping the stored troll snapshot.`);
        return [];
    }

    const girlsByTroll: GirlTiers[] = ConfigHelper.getHHScriptVars("trollGirlsID");
    const counts = girlsByTroll.map((tiers) => countLeft(tiers, girls));
    // The slots of the side trolls are empty in that list. On the main
    // adventure they stay 0: it cannot open these trolls (#1875).
    if (!isMainAdventure()) {
        const girlsBySideTroll: Record<string, GirlTiers> = ConfigHelper.getHHScriptVars("sideTrollGirlsID");
        for (const [trollId, tiers] of Object.entries(girlsBySideTroll)) {
            counts[Number(trollId) - 1] = countLeft(tiers, girls);
        }
    }
    return counts;
}

function countLeft(tiers: GirlTiers, girls: GirlsById): number {
    return tiers.flat().filter((id) => Number(id) !== 0 && isLeft(String(id), girls)).length;
}

/** A listed girl without a number of shards is one the player owns. */
function isLeft(id: string, girls: GirlsById): boolean {
    const girl = girls.get(id);
    return girl === undefined || Number(girl.shards) < 100;
}
