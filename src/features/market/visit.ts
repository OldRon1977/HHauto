// visit.ts -- when the script goes to the market and what it stores there.

import type { FeatureBlock } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHHVars } from "../../game/gameVars";
import { HeroHelper } from "../../game/HeroHelper";
import { readMerchantShelves, readOwnedBoosters, readOwnedValue, readSecondsToNextOffer } from "../../game/marketPage";
import { getPage } from "../../game/PageHelper";
import { gotoPage, isOpenedByScript } from "../../game/PageNavigationService";
import { afterPageDrawn } from "../../mechanics/afterPageDrawn";
import { isBoosterInventoryKnown, ownedCounts, ownedItems, shopOffer } from "../../mechanics/boosterInventory";
import { hasBuyableBoosters } from "./buyList";
import {
    boosterBuyingEnabled, boosterBuyList, levelAtVisit, marketUpdateEnabled, ownedAffection, ownedExperience,
} from "./state";

// Three reasons to go: the two readers (the market switch and the booster
// status) and the buying of boosters, which needs the stored offer. An empty or
// unreadable buy list buys nothing, so it is not worth the way (#1844).
function isVisitWanted(isBoosterStatusNeeded: () => boolean): boolean {
    return marketUpdateEnabled.read()
        || isBoosterStatusNeeded()
        || (boosterBuyingEnabled.read() && hasBuyableBoosters(boosterBuyList.read()));
}

/** A new offer in the shop, or a level-up since the last visit. */
function isVisitDue(): boolean {
    return checkTimer("nextShopTime") || (levelAtVisit.read() ?? 0) < Number(getHHVars("Hero.infos.level"));
}

/** True while on the way to the market. */
export function visitMarket(): boolean {
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDShop")) {
        logHHAuto("Navigating to Market window.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
        return true;
    }
    logHHAuto("Detected Market Screen. Fetching Assortment");

    const offer = readMerchantShelves();
    const affection = readOwnedValue("gift");
    const experience = readOwnedValue("potion");
    const counts: Record<string, number> = {};
    const items: Record<string, { id_item: string; identifier: string; name: string; rarity: string }> = {};
    for (const { quantity, item: { identifier, id_item, name, rarity } } of readOwnedBoosters()) {
        counts[identifier] = quantity;
        if (id_item) items[identifier] = { id_item: String(id_item), identifier, name, rarity };
    }

    ownedAffection.write(affection);
    ownedExperience.write(experience);
    ownedCounts.write(counts);
    ownedItems.write(items);

    logHHAuto('counted ' + affection + ' Aff, ' + experience + ' Exp, Booster: ' + JSON.stringify(counts));
    for (const [identifier, data] of Object.entries(items)) {
        logHHAuto(`  Booster inventory: ${data.name} [${identifier}] id_item=${data.id_item} rarity=${data.rarity} qty=${counts[identifier] || 0}`);
    }

    shopOffer.write(offer);
    levelAtVisit.write(HeroHelper.getLevel());

    const seconds = readSecondsToNextOffer();
    setTimer('nextShopTime', (seconds > 0 ? seconds + 1 : 60) + randomInterval(60, 180));
    if (isOpenedByScript()) {
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        logHHAuto("Go to Home after Shopping");
    }
    return false;
}

export function createBlock(isBoosterStatusNeeded: () => boolean): FeatureBlock {
    return {
        id: "handleShop",
        name: "Time to check shop.",
        action: "shop",
        minIntervalMs: 5_000,
        // Whether the visit is due belongs here, not into execute: every run
        // is logged and the block would start an empty one every 5 s.
        isReady: () => ConfigHelper.getHHScriptVars("isEnabledShop", false) === true
            && isVisitWanted(isBoosterStatusNeeded)
            && isVisitDue(),
        execute: visitMarket,
    };
}

/** Reads the market the player stands on while nothing is known about the boosters. */
export function readUnknownMarket(): void {
    if (!isBoosterInventoryKnown()) afterPageDrawn(visitMarket, 300);
}
