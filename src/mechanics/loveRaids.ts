// loveRaids.ts -- the love raids found on the raid page, and which one to fight.
//
// Two settings pick a raid at a troll, independently of each other: the player
// chooses one girl (or "first"), or wants every girl with a number of stars.
//
// The raids stand here and not in a feature because the troll and season
// fights, the boosters and the menu depend on them as well. The raid page is
// read in features/loveRaids. app/stateSetup.ts loads this file, so that
// the values are registered whoever else imports it.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { booleanType, isRecord, jsonType, oneOfType, textType } from "../core/state/stateTypes";
import { clearTimer } from "../core/timers/timers";
import { ConfigHelper } from "../game/ConfigHelper";
import type { LoveRaid, TrollRaid } from "../game/LoveRaid";
import { girlSkinsEnabled } from "./eventGirls";

const NO_RAID = "0";
const FIRST_ENDING_RAID = "first";
const ORDERED_RAID = "ordered";

// Declared before raidChoice: the menu saves in the order of the declarations,
// and switching this one deletes the choice.
const loveRaidEnabled = defineState({
    key: "Setting_plusLoveRaid",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onNewValue: () => {
            clearTimer("nextLoveRaidTime");
            raidChoice.clear();
            storedRaids.clear();
        },
    },
});

/** NO_RAID, FIRST_ENDING_RAID, ORDERED_RAID, or "<troll id>_<girl id>". */
const raidChoice = defineState({
    key: "Setting_autoLoveRaidSelectedIndex",
    kind: "setting",
    type: textType,
    default: NO_RAID,
    isValid: /^(0|first|ordered|\d+_\d+)$/,
    menu: { elementId: "loveRaidSelector" },
});

/**
 * Exactly 3 stars, 3 and more, or exactly 5. The key is older than the choice.
 * Exported for app/settingsMigration.ts; everyone else asks readWantedStars.
 */
export const wantedStars = defineState({
    key: "Setting_autoLoveRaidMythicOnly",
    kind: "setting",
    type: oneOfType("off", "exact3", "min3", "exact5"),
    default: "off",
    menu: { elementId: "raidStarsSelector" },
});

/** The criterion of the "ordered" choice and of the raid list in the info panel. */
export type RaidOrder = "endsSoonest" | "fewestShards" | "mostStars" | "mostAwakenings";

export const raidOrder = defineState({
    key: "Setting_autoLoveRaidOrder",
    kind: "setting",
    type: oneOfType<RaidOrder>("endsSoonest", "fewestShards", "mostStars", "mostAwakenings"),
    default: "endsSoonest" as RaidOrder,
    menu: { elementId: "raidOrderSelector" },
});

/** The value to sort by, lowest first: the best raid is the first one. */
const SORT_KEYS: Record<RaidOrder, (raid: LoveRaid) => number> = {
    endsSoonest: (raid) => raid.seconds_until_event_end,
    fewestShards: (raid) => -raid.girl_shards,
    mostStars: (raid) => -raid.girlGrade,
    mostAwakenings: (raid) => -(raid.girlAwakenings ?? 0),
};

/** A copy in the given order; the stored list keeps the page order. */
export function sortRaids<T extends LoveRaid>(raids: T[], order: RaidOrder): T[] {
    const key = SORT_KEYS[order];
    return [...raids].sort((a, b) => key(a) - key(b));
}

const storedRaids = defineState({
    key: "Temp_loveRaids",
    kind: "cache",
    // Only the outer shape is checked. trollId is missing for a raid that is
    // not at a troll, championId for one that is not at a champion.
    type: jsonType((value): value is LoveRaid[] => Array.isArray(value) && value.every(isRecord)),
});

// No level condition: whether the game has one is not measured
// (docs/reference/adventure-quest-flow.md), so there is none in
// featureGate.ts either (ADR-012).
function hasLoveRaids(): boolean {
    return ConfigHelper.getHHScriptVars("isEnabledRaidOfLive", false) === true;
}

/** Whether the raid the player chose is fought. */
export function isLoveRaidEnabled(): boolean {
    return hasLoveRaids() && loveRaidEnabled.read();
}

/** Whether raids are fought at all, for the choice or for the stars. */
export function isAnyLoveRaidEnabled(): boolean {
    return isLoveRaidEnabled() || readWantedStars() !== "off";
}

export function readWantedStars(): ReturnType<typeof wantedStars.read> {
    return hasLoveRaids() ? wantedStars.read() : "off";
}

/** Every running raid with something left to win. */
export function readStoredRaids(): LoveRaid[] {
    return storedRaids.read() ?? [];
}

export function storeRaids(raids: LoveRaid[]): void {
    storedRaids.write(raids);
}

/** The stored raids in the order the player chose, for the info panel. */
export function readRaidsInOrder(): LoveRaid[] {
    return sortRaids(readStoredRaids(), raidOrder.read());
}

export function readTrollRaids(): TrollRaid[] {
    return readStoredRaids().filter((raid): raid is TrollRaid => raid.trollId !== undefined);
}

export function readSeasonRaids(): LoveRaid[] {
    return readStoredRaids().filter((raid) => raid.raid_module_type === "season");
}

/** The raids at trolls whose girl has the wanted number of stars. */
function readStarRaids(): TrollRaid[] {
    switch (readWantedStars()) {
        case "exact3": return readTrollRaids().filter((raid) => raid.girlGrade === 3);
        case "min3": return readTrollRaids().filter((raid) => raid.girlGrade >= 3);
        case "exact5": return readTrollRaids().filter((raid) => raid.girlGrade === 5);
        default: return [];
    }
}

export function forgetRaidChoice(): void {
    raidChoice.write(NO_RAID);
}

/** A girl still to be won comes before a skin of one already won. */
function findFirstToWin(raids: TrollRaid[]): TrollRaid | undefined {
    return raids.find((raid) => raid.girl_shards < 100)
        ?? (girlSkinsEnabled.read() ? raids.find((raid) => raid.skin_to_win) : undefined);
}

/** The raid to fight for the wanted stars. */
export function chooseStarRaid(logging = false): TrollRaid | undefined {
    const raid = findFirstToWin(readStarRaids());
    if (logging && raid) {
        logHHAuto(`+Raid Stars picked troll ${raid.trollId} with girl ${raid.id_girl} (grade ${raid.girlGrade})`);
    }
    return raid;
}

/** The raid to fight by the player's choice. Forgets the choice once nothing is left to win there. */
export function chooseRaid(logging = false): TrollRaid | undefined {
    const raids = readTrollRaids();
    const choice = raidChoice.read() || NO_RAID;
    logHHAuto(`Love raid selector="${choice}", raids=${raids.length}, raidIds=[${raids.map(toChoice).join(",")}]`);

    if (choice === NO_RAID) {
        if (logging) logHHAuto('Raid selector is "Choose a girl" — no automatic raid fight');
        return undefined;
    }
    if (choice === FIRST_ENDING_RAID) {
        const first = findFirstToWin(raids);
        if (logging && first) logHHAuto(`LoveRaid first ending raid: troll ${first.trollId} with girl ${first.id_girl}`);
        return first;
    }
    if (choice === ORDERED_RAID) {
        // Picked anew at every fight, so the next raid follows once a girl is won.
        const ordered = findFirstToWin(sortRaids(raids, raidOrder.read()));
        if (logging && ordered) logHHAuto(`LoveRaid ordered by ${raidOrder.read()}: troll ${ordered.trollId} with girl ${ordered.id_girl}`);
        return ordered;
    }

    const raid = raids.find((candidate) => toChoice(candidate) === choice);
    if (!raid) {
        // The choice stays stored: the raid can be back after the next reading.
        if (logging) logHHAuto("Saved raid is malformed or no longer valid, no raid fight");
        return undefined;
    }
    if (raid.girl_shards >= 100 && !(girlSkinsEnabled.read() && raid.skin_to_win)) {
        if (logging) logHHAuto(`Raid girl ${raid.id_girl} completed (shards: ${raid.girl_shards}, skin left: ${Boolean(raid.skin_to_win)}), resetting selector`);
        forgetRaidChoice();
        return undefined;
    }
    if (logging) logHHAuto(`LoveRaid troll fight: ${raid.trollId} selected with girl ${raid.id_girl} to win`);
    return raid;
}

const toChoice = (raid: TrollRaid): string => `${raid.trollId}_${raid.id_girl}`;
