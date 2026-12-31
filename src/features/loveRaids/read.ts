// read.ts -- the raids with something left to win, from the raid page.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import type { LoveRaid } from "../../game/LoveRaid";
import { readPageRaids, readSkinShards } from "../../game/loveRaidsPage";
import type { KKLoveRaid } from "../../game/types/KKLoveRaid";

const SKIN_SHARDS_TO_WIN = 33;

/** Undefined for a kind of raid the script does not know. Throws on incomplete data. */
function readRaid(pageRaid: KKLoveRaid, raidIndex: number): LoveRaid | undefined {
    const girl = pageRaid.girl_data;
    // The stars belong to the girl, not to the rarity (measured: legendary
    // girls with 3, commons with 1, 3 or 5); 6 only occurs on mythics.
    const stars = Number(girl?.nb_grades) || 0;
    const isMythic = girl?.rarity === "mythic" || stars >= 6;
    const raid: LoveRaid = {
        id_girl: Number(pageRaid.id_girl),
        girl_shards: Number(girl?.shards),
        girl_to_win: girl?.shards < 100,
        girlGrade: stars || (isMythic ? 6 : 0),
        girlAwakenings: Number(girl?.graded) || 0,
        isMythic,
        event_name: `${girl?.name || pageRaid.event_name || pageRaid.id_girl} ${stars}★`,
        raid_module_type: pageRaid.raid_module_type,
        seconds_until_event_end: Number(pageRaid.seconds_until_event_end),
        seconds_until_event_start: Number(pageRaid.seconds_until_event_start),
        event_duration_seconds: Number(pageRaid.event_duration_seconds),
        start_datetime: pageRaid.start_datetime,
        end_datetime: pageRaid.end_datetime,
        shards_left: Number(pageRaid.tranche_data.shards_left),
    };

    const source = girl?.source;
    if (pageRaid.status === "ongoing" && (source?.anchor_source?.disabled || source?.anchor_win_from?.disabled)) {
        logHHAuto(`Raid source display disabled, still parsing raid (${source.sentence})`);
    }

    const skinShards = readSkinShards(raidIndex);
    if (skinShards !== undefined) {
        raid.skin_to_win = skinShards < SKIN_SHARDS_TO_WIN;
        raid.girl_skin_shards = skinShards;
    }

    switch (pageRaid.raid_module_type) {
        case "troll":
            raid.trollId = Number(pageRaid.raid_module_pk);
            return raid;
        case "champion":
            raid.championId = Number(pageRaid.raid_module_pk);
            return raid;
        case "season":
            return raid;
        default:
            if (debugEnabled.read()) logHHAuto("Unknown raid type, ignoring raid");
            return undefined;
    }
}

/** In the order of the page. A raid that cannot be read is left out. */
export function readRaids(status: "ongoing" | "upcoming"): LoveRaid[] {
    const raids: LoveRaid[] = [];
    readPageRaids().forEach((pageRaid, raidIndex) => {
        try {
            if (pageRaid.status !== status) return;
            if (debugEnabled.read()) logHHAuto(`parsing raid ${pageRaid.status} ${pageRaid.event_name} module ${pageRaid.raid_module_type}`);
            // eslint-disable-next-line eqeqeq -- game field may be a truthy non-boolean; loose == true is intentional
            if (pageRaid.all_is_owned == true) {
                if (debugEnabled.read()) logHHAuto("nothing to win, ignoring raid");
                return;
            }
            const raid = readRaid(pageRaid, raidIndex);
            if (raid) raids.push(raid);
        } catch (error) {
            logHHAuto("Error parsing raid", pageRaid, error);
        }
    });
    return raids;
}
