// trollRewards.ts -- what a troll fight for a girl brought: enters the shards
// with the event girls and the love raids, then goes where they matter.
//
// The game's answer to the fight tells the shards as well; fightShards.ts
// enters them from there.

import { logHHAuto } from "../core/log/log";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { ConfigHelper } from "../game/ConfigHelper";
import type { StoredEventGirl } from "../game/EventGirl";
import { gotoPage } from "../game/PageNavigationService";
import {
    findRewardPopup, hasShardReward, isRewardPopupOpen, onAttributeChange, readFoughtTrollId, readShardRewards,
    skipFightWhenOffered,
} from "../game/trollBattlePage";
import { readEventGirl, readEventTrollGirls, readMythicEventGirl, storeEventGirl, storeEventTrollGirls } from "./eventGirls";
import { isEventVisitDue } from "./eventKinds";
import { isEventActive } from "./eventRegistry";
import { visitEvent } from "./eventVisit";
import { readStoredRaids, storeRaids } from "./loveRaids";

const GIVE_UP_MS = 60_000;

type HomeTimer = ReturnType<typeof setTimeout>;

interface Girls {
    /** Every event girl at a troll. */
    listed: StoredEventGirl[];
    /** The two the fights aim at, the mythic one first. */
    aimedAt: StoredEventGirl[];
}

/** Waits for the reward popup, stores the shards and leaves the page; home when that takes a minute. */
export function takeTrollRewards(): void {
    const homeTimer = setTimeout(() => gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome")), GIVE_UP_MS);
    const popup = findRewardPopup();
    if (popup && isRewardPopupOpen(popup)) {
        storeAndLeave(homeTimer);
    } else if (popup) {
        autoLoopEnabled.write(false);
        logHHAuto("setting autoloop to false to wait for troll rewards");
        onAttributeChange(popup, () => storeAndLeave(homeTimer));
    }
    skipFightWhenOffered();
}

function storeAndLeave(homeTimer: HomeTimer): void {
    const girls: Girls = { listed: readEventTrollGirls(), aimedAt: [readMythicEventGirl(), readEventGirl()] };
    if (girls.listed.length === 0 && !hasRaidAt(readFoughtTrollId())) return;
    logUnexpectedTroll(girls);

    const isGirlInReward = hasShardReward();
    const won = isGirlInReward ? storeShards(girls) : undefined;
    clearTimeout(homeTimer);

    // Only the event page tells what is left to win once she is won.
    const eventId = won && (won.eventId
        || girls.aimedAt.find((girl) => girl.girl_id && isEventVisitDue(girl.event_id))?.event_id);
    if (eventId) {
        logHHAuto(`Need to check back event page: '${eventId}'`);
        void visitEvent(eventId);
    } else if (won?.isRaidGirlWon) {
        logHHAuto("Parse again love Raid.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDLoveRaid"));
    } else {
        logHHAuto(isGirlInReward ? "Go back to troll after troll fight." : "No girl in reward going back to Troll");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: readFoughtTrollId() });
    }
}

/** Returns the event of a girl won with this fight, "" without one, and whether a raid girl was won. */
function storeShards({ listed, aimedAt }: Girls): { eventId: string; isRaidGirlWon: boolean } {
    logHHAuto("Detected girl shard reward");
    const raids = readStoredRaids();
    let eventId = "";
    let isRaidChanged = false;
    let isRaidGirlWon = false;

    for (const { girlId, shards, won } of readShardRewards()) {
        const inList = listed.find((girl) => girl.girl_id === girlId);
        const target = aimedAt.find((girl) => girl.girl_id === girlId);
        if (inList) logHHAuto(`Won ${won} event shards for ${inList.name}`);
        for (const girl of [inList, target]) {
            if (!girl) continue;
            girl.shards = shards;
            if (shards === 100) eventId = girl.event_id;
        }

        const raid = target ? undefined : raids.find((candidate) => candidate.id_girl === girlId);
        if (!raid) continue;
        raid.girl_shards = shards;
        isRaidChanged = true;
        if (shards === 100) isRaidGirlWon = true;
    }

    if (isRaidChanged) storeRaids(raids);
    storeEventTrollGirls(listed);
    for (const girl of aimedAt) {
        if (girl.girl_id) storeEventGirl(girl);
    }
    return { eventId, isRaidGirlWon };
}

const hasRaidAt = (trollId: number): boolean => readStoredRaids().some((raid) => raid.trollId === trollId);

function logUnexpectedTroll({ aimedAt }: Girls): void {
    const fought = readFoughtTrollId();
    const isExpected = aimedAt.some((girl) => !girl.troll_id || Number(girl.troll_id) === fought)
        || hasRaidAt(fought);
    if (isExpected) return;
    const [mythicGirl, eventGirl] = aimedAt;
    logHHAuto(`Fought troll ${fought}, not that of the mythic event (${mythicGirl.troll_id}, event active: ${isEventActive(mythicGirl.event_id)}), of the event (${eventGirl.troll_id}, event active: ${isEventActive(eventGirl.event_id)}) or of a love raid.`);
}
