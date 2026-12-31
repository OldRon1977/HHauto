// fightShards.ts -- enters the shards the game's answer to a fight tells with
// the stored girls: those of the events and those of the love raids.
//
// The pages of the events and raids tell the shards as well, but the next visit
// can be hours away. Until then the script fought on for girls it had already
// won (#1843, #1889). Whether a girl who is won still has a skin to win stands
// on those pages alone, so they become due when the player wants skins.
import { logHHAuto } from "../core/log/log";
import { clearTimer } from "../core/timers/timers";
import { girlSkinsEnabled, girlsToFight } from "./eventGirls";
import { markEventStale } from "./eventRegistry";
import type { ShardDrop } from "./girlSkins.pure";
import { isSkinPhase, raidShardTotalAfterFight, shardTotalAfterFight } from "./girlSkins.pure";
import { readStoredRaids, storeRaids } from "./loveRaids";

/** A girl who is won is no longer fought for, unless the player wants skins. */
export function storeEventGirlShards(drops: readonly ShardDrop[]): void {
    for (const slot of girlsToFight) {
        const girl = slot.read();
        if (!girl?.girl_id) continue;
        const before = Number(girl.shards);
        const after = shardTotalAfterFight(drops, before);
        if (after === null) continue;
        if (after !== before) {
            girl.shards = after;
            slot.write(girl);
            logHHAuto(`Event girl ${girl.girl_id}: shards ${before} -> ${after}`);
        }
        if (after < 100) continue;

        if (isSkinPhase(after, girlSkinsEnabled.read())) {
            markEventStale(girl.event_id);
            logHHAuto(`Event girl ${girl.girl_id} is won, reading event ${girl.event_id} again for skins`);
        } else {
            slot.clear();
            logHHAuto(`Event girl ${girl.girl_id} is won, no more fights for her`);
        }
    }
}

/** A raid whose girl is won stays stored: whether to go on with it is for chooseRaid to say. */
export function storeRaidShards(drops: readonly ShardDrop[]): void {
    const raids = readStoredRaids();
    let isChanged = false;
    let isGirlWon = false;
    for (const raid of raids) {
        const before = Number(raid.girl_shards);
        const after = raidShardTotalAfterFight(drops, raid.id_girl);
        if (after === null || after === before) continue;
        raid.girl_shards = after;
        raid.girl_to_win = after < 100;
        isChanged = true;
        if (before < 100 && after >= 100) isGirlWon = true;
        logHHAuto(`Raid girl ${raid.id_girl}: shards ${before} -> ${after}`);
    }
    if (!isChanged) return;
    storeRaids(raids);
    if (isGirlWon && girlSkinsEnabled.read()) {
        clearTimer("nextLoveRaidTime");
        logHHAuto("Raid girl is won, reading the raid page again for skins");
    }
}
