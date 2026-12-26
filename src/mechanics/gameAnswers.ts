// gameAnswers.ts -- keeps what the script has stored current from the game's
// answers, whoever sent the request: the player, the game's page or the script.
//
// From the answer to an equip comes the new booster. Any other granted action
// can burn uses of the mythic boosters, and fights bring shards. What is stored
// about them would otherwise be right only after a visit to the market, the
// event page or the raid page.
//
// The first version of this was written by Tom208 (OCD script).
import { logHHAuto } from "../core/log/log";
import { onAjaxResponse } from "../game/ajax";
import { ConfigHelper } from "../game/ConfigHelper";
import { gotoPage } from "../game/PageNavigationService";
import { reportBattleAnswer } from "./battleAnswer";
import { SANDALWOOD } from "./boosterInventory";
import type { GameAction } from "./boosterUses.pure";
import { countSpentDoses, countSpentUses } from "./boosterUses.pure";
import type { MythicBooster, NormalBooster } from "./equippedBoosters";
import { readEquippedBoosters, storeConfirmedBoosters, storeEquippedBoosters } from "./equippedBoosters";
import { storeEventGirlShards, storeRaidShards } from "./fightShards";
import type { ShardDrop } from "./girlSkins.pure";
import { freshPerfumeDoses, hasSandalwoodGirl } from "./sandalwood";

const FIRST_MYTHIC_ITEM_ID = 632;

type EquippedBooster = MythicBooster & Omit<NormalBooster, "endAt"> & {
    /** Of a normal booster: the server time it ends at, in seconds. */
    lifetime: number;
};
interface Answer {
    equipped_booster?: EquippedBooster;
    rewards?: { data?: { shards?: ShardDrop[] } };
}

/** Call once per page load, before the first request. */
export function listenToGameAnswers(): void {
    onAjaxResponse(/(action|class)/, (answer: Answer, { data }: { data: string }) => {
        try {
            workIn(answer, new URLSearchParams(data));
        } catch (error) {
            // Thrown on, it would keep the answer from the other listeners.
            logHHAuto(`The game's answer could not be worked in: ${error}`);
        }
    });
}

function workIn(answer: Answer, request: URLSearchParams): void {
    const action: GameAction = {
        action: request.get("action"),
        className: request.get("class"),
        battles: parseInt(request.get("number_of_battles") ?? ""),
        teamBattles: parseInt(request.get("battles_amount") ?? ""),
    };
    if (action.action === "market_equip_booster" && request.get("type") === "booster") {
        if (answer.equipped_booster) storeNewBooster(answer.equipped_booster, parseInt(request.get("id_item") ?? ""));
        return;
    }

    const isTrollFight = action.action === "do_battles_trolls";
    const drops = answer.rewards?.data?.shards;
    if (Array.isArray(drops) && drops.length > 0) {
        if (isTrollFight) storeEventGirlShards(drops);
        // That a season fight tells the shards in the same place is assumed:
        // no season raid ran when this was written (#1926).
        if (isTrollFight || action.action === "do_battles_seasons") storeRaidShards(drops);
    }

    const isPerfumeSpent = storeSpentUses(action, isTrollFight ? drops : undefined);
    if (isPerfumeSpent && action.battles > 1 && hasSandalwoodGirl()) {
        logHHAuto("Sandalwood: spent, going to the market for a new one");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
    }
    if (isTrollFight) reportBattleAnswer();
}

/** The answer holds the same data as the slot on the market page, so it confirms the list. */
function storeNewBooster(booster: EquippedBooster, itemId: number): void {
    const boosters = readEquippedBoosters();
    if (itemId >= FIRST_MYTHIC_ITEM_ID) {
        boosters.mythic.push(booster);
        if (booster.item?.identifier === SANDALWOOD && booster.usages_remaining != null) {
            freshPerfumeDoses.write(booster.usages_remaining);
            logHHAuto(`Sandalwood: equipped with ${booster.usages_remaining} doses`);
        }
    } else {
        boosters.normal.push({ ...booster, endAt: booster.lifetime });
    }
    storeConfirmedBoosters(boosters);
}

/**
 * Takes the uses the action burned and drops every booster without any left.
 * Returns whether that was the last dose of the perfume.
 */
function storeSpentUses(action: GameAction, trollDrops: readonly ShardDrop[] | undefined): boolean {
    const boosters = readEquippedBoosters();
    let isPerfumeSpent = false;

    const perfume = boosters.mythic.find((booster) => booster.item?.identifier === SANDALWOOD);
    if (perfume && trollDrops) {
        const before = Number(perfume.usages_remaining);
        perfume.usages_remaining = before - countSpentDoses(trollDrops, action.battles, before);
        isPerfumeSpent = perfume.usages_remaining <= 0;
        logHHAuto(`Sandalwood: doses ${before} -> ${perfume.usages_remaining}`);
    }

    for (const booster of boosters.mythic) {
        const identifier = booster.item?.identifier ?? "";
        const spent = countSpentUses(identifier, action);
        if (typeof booster.usages_remaining !== "number" || spent === 0) continue;
        booster.usages_remaining -= spent;
        logHHAuto(`${identifier}: ${spent} uses spent, ${booster.usages_remaining} left`);
    }

    boosters.mythic = boosters.mythic.filter(({ usages_remaining }) => (usages_remaining ?? 0) > 0);
    storeEquippedBoosters(boosters);
    return isPerfumeSpent;
}
