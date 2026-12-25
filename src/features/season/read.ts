// read.ts -- what collecting and showing the season rewards depend on.

import { SEASON_PASS } from "../../game/seasonPage";
import { ownsPass } from "../../mechanics/rewardTrack";

export function isPassOwned(): boolean {
    return ownsPass(SEASON_PASS);
}
