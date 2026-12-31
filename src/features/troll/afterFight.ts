// afterFight.ts -- reads the reward on the battle page and leads back to the troll.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { ConfigHelper } from "../../game/ConfigHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { readFoughtTrollId } from "../../game/trollBattlePage";
import { mythicEventEnabled, plusEventEnabled, readEventGirl, readMythicEventGirl } from "../../mechanics/eventGirls";
import { readTrollRaids } from "../../mechanics/loveRaids";
import { isQuestBattleWanted } from "../../mechanics/questNeeds";
import { takeTrollRewards } from "../../mechanics/trollRewards";
import { findLastTroll } from "../../mechanics/trolls";

/** Whichever troll was fought: the girl need not be at this one. */
function isEventGirlWanted(): boolean {
    const eventGirl = readEventGirl();
    const mythicGirl = readMythicEventGirl();
    return Boolean(plusEventEnabled.read() && eventGirl.girl_id && !eventGirl.is_mythic
        || mythicEventEnabled.read() && mythicGirl.girl_id && mythicGirl.is_mythic);
}

function takeRewards(): void {
    logHHAuto("Event ongoing search for girl rewards in popup.");
    takeTrollRewards();
}

export function leaveBattlePage(): void {
    const trollId = readFoughtTrollId();
    const lastTroll = findLastTroll();
    if (isQuestBattleWanted.read() && trollId === lastTroll) isQuestBattleWanted.write(false);

    if (isEventGirlWanted()) {
        // Leaves the page itself, once the reward is read.
        takeRewards();
        return;
    }

    // For a raid girl the way back below does not wait until the reward shows:
    // it is read only when it does so within the delay. The shards are stored
    // from the game's answer as well (mechanics/fightShards.ts).
    if (readTrollRaids().some((raid) => raid.trollId === trollId)) takeRewards();
    if (trollId > 0) {
        logHHAuto("Go back to Troll after Troll fight.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: trollId }, randomInterval(2000, 4000));
    } else {
        logHHAuto("Go to home after unknown troll fight.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"), {}, randomInterval(2000, 4000));
    }
}
