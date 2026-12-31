// sandalwood.ts -- the Sandalwood perfume for the troll fights: whether one is
// needed for the girl at a troll, and putting it on.
//
// Each kind of girl has a switch of its own, which is about winning her. For
// the skins of a girl already won there is one more, off by default, because a
// perfume is a mythic booster (#1843).
//
// It stands here and not in features/troll because features/boosters keeps a
// slot free for the perfume. app/stateSetup.ts loads this file, so that
// the settings are registered whoever else imports it.
import { logHHAuto } from "../core/log/log";
import type { State } from "../core/state/defineState";
import { defineState } from "../core/state/defineState";
import { booleanType, numberType } from "../core/state/stateTypes";
import { findBoosterItem, isBoosterInventoryKnown, isBoosterOwned, SANDALWOOD } from "./boosterInventory";
import { equipBooster, isEquipOnCooldown, sandalwoodFailures, startEquipCooldown } from "./equipBooster";
import { distrustEquippedBoosters, isBoosterEquipped, readEquippedBoosters, storeEquippedBoosters } from "./equippedBoosters";
import { girlSkinsEnabled, mythicEventEnabled, plusEventEnabled, readEventGirl, readMythicEventGirl } from "./eventGirls";
import { chooseRaid, chooseStarRaid, isAnyLoveRaidEnabled, isLoveRaidEnabled } from "./loveRaids";

const MAX_FAILURES = 3;

const perfumeForEvent = defineState({
    key: "Setting_plusEventSandalWood", kind: "setting", type: booleanType, default: false, menu: {},
});
const perfumeForMythic = defineState({
    key: "Setting_plusEventMythicSandalWood", kind: "setting", type: booleanType, default: false, menu: {},
});
const perfumeForRaid = defineState({
    key: "Setting_plusEventLoveRaidSandalWood", kind: "setting", type: booleanType, default: false, menu: {},
});
/** Whether to put one on while only a skin is left to win. */
const perfumeForSkins = defineState({
    key: "Setting_plusSkinSandalWood", kind: "setting", type: booleanType, default: false, menu: {},
});
/** With this many shards missing or fewer, a girl gets no perfume any more. */
const minMissingShards = defineState({
    key: "Setting_sandalwoodMinShardsThreshold", kind: "setting", type: numberType, default: 0,
    menu: { pattern: "(100|[1-9][0-9]|[0-9])" },
});
/** The doses the last perfume had when it was put on. */
export const freshPerfumeDoses = defineState({
    key: "Temp_sandalwoodMaxUsages", kind: "session", type: numberType, default: 11,
});

interface Girl {
    trollId: number;
    shards: number;
}
interface GirlKind {
    perfumeEnabled: State<boolean>;
    isFoughtFor(): boolean;
    /** The girls to fight for now; raids can have two, at different trolls. */
    readGirls(): Girl[];
}

/** In the order in which a perfume counts as put on for them. */
const GIRL_KINDS: GirlKind[] = [
    {
        perfumeEnabled: perfumeForMythic,
        isFoughtFor: () => mythicEventEnabled.read(),
        readGirls: () => {
            const girl = readMythicEventGirl();
            return girl.is_mythic ? [{ trollId: Number(girl.troll_id), shards: Number(girl.shards) }] : [];
        },
    },
    {
        perfumeEnabled: perfumeForEvent,
        isFoughtFor: () => plusEventEnabled.read(),
        readGirls: () => {
            const girl = readEventGirl();
            return girl.girl_id && !girl.is_mythic ? [{ trollId: Number(girl.troll_id), shards: Number(girl.shards) }] : [];
        },
    },
    {
        perfumeEnabled: perfumeForRaid,
        isFoughtFor: isAnyLoveRaidEnabled,
        readGirls: () => [chooseStarRaid(), isLoveRaidEnabled() ? chooseRaid() : undefined]
            .filter((raid) => raid !== undefined)
            // A raid chosen with its girl won is one for her skin.
            .filter((raid) => raid.girl_to_win || perfumeForSkins.read())
            .map((raid) => ({ trollId: raid.trollId, shards: raid.girl_shards })),
    },
];

const readActiveKinds = (): GirlKind[] => GIRL_KINDS.filter((kind) => kind.isFoughtFor() && kind.perfumeEnabled.read());

/** Whether the player wants the perfume for any girl, fought for or not. */
export function isSandalwoodWanted(): boolean {
    return GIRL_KINDS.some((kind) => kind.perfumeEnabled.read());
}

/** Whether the script puts the perfume on by itself, now or for a later girl. */
export function isSandalwoodAutomationActive(): boolean {
    return readActiveKinds().length > 0;
}

/** Whether there is a girl now for whom the perfume is wanted. */
export function hasSandalwoodGirl(): boolean {
    return readActiveKinds().some((kind) => kind.readGirls().length > 0);
}

/** Whether to go to the market before the fight: to put a perfume on, or to find out whether there is one. */
export function isSandalwoodNeeded(trollId: number): boolean {
    if (!isSandalwoodAutomationActive()) return false;
    if (isEquipOnCooldown()) {
        logHHAuto("Sandalwood: equip on cooldown, fighting without");
        return false;
    }
    if (!isBoosterInventoryKnown()) {
        logHHAuto("Sandalwood: the inventory is unknown, a visit to the market is needed");
        return true;
    }
    if (!findKindAt(trollId)) return false;
    dropSpentPerfume();
    return isPerfumeAtHand();
}

/**
 * Puts a perfume on for the girl at this troll; true when it is on now.
 *
 * After a failure only the cooldown holds back the next try. Storing the
 * perfume as equipped did so as well, but then nothing asked for it again and
 * the failures never reached three (#1874).
 */
export async function equipSandalwoodIfNeeded(trollId: number): Promise<boolean> {
    const kind = findKindAt(trollId);
    if (!kind || !isPerfumeAtHand() || isEquipOnCooldown()) return false;
    const perfume = findBoosterItem(SANDALWOOD);
    if (!perfume) return false;

    try {
        if (await equipBooster(perfume)) {
            sandalwoodFailures.write(0);
            return true;
        }
    } catch (error) {
        logHHAuto(`Sandalwood: equip failed with ${error}`);
        return false;
    }
    const failures = sandalwoodFailures.read();
    if (failures >= MAX_FAILURES) {
        logHHAuto(`Sandalwood: failure ${failures}, switching ${kind.perfumeEnabled.key} off`);
        kind.perfumeEnabled.write(false);
        // The next kind, or this one switched on again, has three tries of its own.
        sandalwoodFailures.write(0);
    } else {
        logHHAuto(`Sandalwood: failure ${failures}`);
        startEquipCooldown();
    }
    return false;
}

function findKindAt(trollId: number): GirlKind | undefined {
    return readActiveKinds().find((kind) =>
        kind.readGirls().some((girl) => girl.trollId === trollId && isWorthPerfume(girl.shards)));
}

function isWorthPerfume(shards: number): boolean {
    // The minimum counts missing shards, and a girl already won misses none (#1894).
    if (shards >= 100) return girlSkinsEnabled.read() && perfumeForSkins.read();
    const missing = 100 - shards;
    if (missing <= minMissingShards.read()) {
        logHHAuto(`Sandalwood: only ${missing} shards missing (minimum: ${minMissingShards.read()}), none needed`);
        return false;
    }
    return true;
}

function isPerfumeAtHand(): boolean {
    return isBoosterOwned(SANDALWOOD) && !isBoosterEquipped(SANDALWOOD);
}

/**
 * Forgets an equipped perfume without doses left. One that does not say how
 * many it has is an entry of the inventory taken for an equipped one, and
 * would keep the perfume off for good (#1874).
 */
function dropSpentPerfume(): void {
    const boosters = readEquippedBoosters();
    const perfume = boosters.mythic.find((booster) => booster.item?.identifier === SANDALWOOD);
    if (!perfume || Number(perfume.usages_remaining) > 0) return;
    logHHAuto(`Sandalwood: the equipped one has no doses left (${perfume.usages_remaining}), forgetting it`);
    storeEquippedBoosters({ ...boosters, mythic: boosters.mythic.filter((booster) => booster.item?.identifier !== SANDALWOOD) });
    distrustEquippedBoosters();
}
