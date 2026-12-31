// boosterStatus.ts -- whether anything the player has switched on depends on
// the equipped boosters. They are only read from the market page then.

import { boosters } from "../features/boosters/feature";
import { league } from "../features/league/feature";
import { pantheon } from "../features/pantheon/feature";
import { pentaDrill } from "../features/pentaDrill/feature";
import { season } from "../features/season/feature";
import { isSandalwoodWanted } from "../mechanics/sandalwood";

export function isBoosterStatusNeeded(): boolean {
    return [league, season, pantheon, pentaDrill, boosters].some((feature) => feature.isBoosterStatusNeeded())
        || isSandalwoodWanted();
}
