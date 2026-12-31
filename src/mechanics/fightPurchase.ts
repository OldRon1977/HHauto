// fightPurchase.ts -- buying fights at a troll for kobans, for a girl of an
// event or of a love raid.
//
// Fights are only bought once the energy is used up (#1565), so whoever gets a
// purchase from here has no energy left.
//
// It stands here and not in a feature because the paranoia rest and the
// pipeline ask as well whether fights can be bought. app/stateSetup.ts
// loads this file, because the menu needs its settings.
//
// None of the functions asks whether kobans may be spent: core/storage reads
// every switch that spends them as off while Setting_spendKobans0 is.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import type { StateType } from "../core/state/stateTypes";
import { booleanType, nullableType, numberType } from "../core/state/stateTypes";
import { getSecondsLeft } from "../core/timers/timers";
import { rechargeEnergy } from "../game/energyRecharge";
import type { StoredEventGirl } from "../game/EventGirl";
import { getHero, HeroHelper, readEnergy } from "../game/HeroHelper";
import type { LoveRaid } from "../game/LoveRaid";
import { readPrices } from "../game/pageData";
import { mythicEventEnabled, plusEventEnabled } from "./eventGirls";
import { canPayAboveReserve, kobanReserve } from "./kobanReserve";
import { isAnyLoveRaidEnabled } from "./loveRaids";

const DEFAULT_AMOUNT = 20;
/** The most fights the game lets a player have. */
const MAX_AMOUNT = 200;
const X50_AMOUNT = 50;

// The menu stores what is in the input at that moment. An emptied field counts
// as 0 here, and as the default for an amount.
const emptyIsZero: StateType<number> = { ...numberType, parse: Number };
const amountType: StateType<number> = {
    ...numberType,
    parse: (text) => Math.min(Number(text) || DEFAULT_AMOUNT, MAX_AMOUNT),
};

const hoursField = { pattern: "[0-9]+" };
const amountField = { pattern: "200|1[0-9][0-9]|[1-9]?[0-9]" };

const eventPurchaseEnabled = defineState({
    key: "Setting_buyCombat", kind: "setting", type: booleanType, default: false, isSpending: true, menu: {},
});
/** Buy only in the last hours of the event, 0 for the whole event. */
const eventPurchaseHours = defineState({
    key: "Setting_buyCombTimer", kind: "setting", type: emptyIsZero, default: 16, menu: hoursField,
});
const eventPurchaseAmount = defineState({
    key: "Setting_autoBuyTrollNumber", kind: "setting", type: amountType, default: DEFAULT_AMOUNT, menu: amountField,
});

const mythicPurchaseEnabled = defineState({
    key: "Setting_buyMythicCombat", kind: "setting", type: booleanType, default: false, isSpending: true, menu: {},
});
const mythicPurchaseHours = defineState({
    key: "Setting_buyMythicCombTimer", kind: "setting", type: emptyIsZero, default: 16, menu: hoursField,
});
const mythicPurchaseAmount = defineState({
    key: "Setting_autoBuyMythicTrollNumber", kind: "setting", type: amountType, default: DEFAULT_AMOUNT, menu: amountField,
});

const raidPurchaseEnabled = defineState({
    key: "Setting_buyLoveRaidCombat", kind: "setting", type: booleanType, default: false, isSpending: true, menu: {},
});
const raidPurchaseAmount = defineState({
    key: "Setting_autoBuyLoveRaidTrollNumber", kind: "setting", type: amountType, default: DEFAULT_AMOUNT, menu: amountField,
});

export const x50Enabled = defineState({
    key: "Setting_useX50Fights", kind: "setting", type: booleanType, default: false, isSpending: true, menu: {},
});
/** Whether x50 is also for the girls of regular events and raids, not only for mythic ones. */
export const x50ForRegularEvents = defineState({
    key: "Setting_useX50FightsAllowNormalEvent", kind: "setting", type: booleanType, default: false, menu: {},
});
/** How many shards have to be missing for x50; null while the field is empty, which the fight takes as "never". */
export const x50MinShards = defineState<number | null>({
    key: "Setting_minShardsX50", kind: "setting", type: nullableType(emptyIsZero), default: 50,
    menu: { pattern: "(100|[1-9][0-9]|[0-9])" },
});

export interface FightPurchase {
    amount: number;
    price: number;
}

/** The fights to buy now for the girl of an event. hasLog: say why the kobans are not enough. */
export function chooseEventFightPurchase(girl: StoredEventGirl, hasLog = true): FightPurchase | undefined {
    if (!isEventPurchaseWanted(girl)) return undefined;
    return choosePurchase({
        shards: girl.shards,
        amount: (girl.is_mythic ? mythicPurchaseAmount : eventPurchaseAmount).read(),
        isX50Allowed: girl.is_mythic || x50ForRegularEvents.read(),
        hasLog,
    });
}

/** The fights to buy now for the girl of a raid. */
export function chooseRaidFightPurchase(raid: LoveRaid | undefined, hasLog = true): FightPurchase | undefined {
    const isWanted = raidPurchaseEnabled.read() && isAnyLoveRaidEnabled()
        && raid && raid.id_girl && raid.seconds_until_event_end > 0;
    if (!isWanted) return undefined;
    return choosePurchase({ shards: raid.girl_shards, amount: raidPurchaseAmount.read(), isX50Allowed: true, hasLog });
}

export function buyFights({ amount, price }: FightPurchase): void {
    logHHAuto(`Recharging ${amount} fights for ${price} kobans.`);
    rechargeEnergy("fight", amount, price);
    logHHAuto(`Recharged ${amount} fights for ${price} kobans.`);
}

function isEventPurchaseWanted(girl: StoredEventGirl): boolean {
    if (girl.is_mythic) {
        return mythicEventEnabled.read() && mythicPurchaseEnabled.read()
            && isInLastHours("eventMythicGoing", mythicPurchaseHours.read());
    }
    return Boolean(girl.girl_id) && plusEventEnabled.read() && eventPurchaseEnabled.read()
        && isInLastHours("eventGoing", eventPurchaseHours.read());
}

/** False once the event is over. */
function isInLastHours(endTimer: string, hours: number): boolean {
    const secondsLeft = getSecondsLeft(endTimer);
    return secondsLeft !== 0 && (hours === 0 || secondsLeft <= hours * 3600);
}

interface PurchaseWish {
    /** Those of the girl the player already has, 100 once she is won. */
    shards: number;
    amount: number;
    isX50Allowed: boolean;
    hasLog: boolean;
}

/** Enough for an x50 fight where that is wanted and affordable, else the player's amount. */
function choosePurchase({ shards, amount, isX50Allowed, hasLog }: PurchaseWish): FightPurchase | undefined {
    if (!Number.isInteger(shards) || shards >= 100 || readEnergy("fight") !== 0) return undefined;

    const pricePerFight = readPricePerFight();
    const missingShards = 100 - shards;
    const minShards = x50MinShards.read() ?? 0;

    if (x50Enabled.read()) {
        const x50Amount = Math.max(X50_AMOUNT, amount);
        const price = pricePerFight * x50Amount;
        const isWorthIt = Number.isInteger(minShards) && missingShards >= minShards;
        if (isX50Allowed && isWorthIt && canPayAboveReserve(price)) return { amount: x50Amount, price };
        if (hasLog) {
            logHHAuto(`Unable to recharge up to ${x50Amount} for ${price} kobans : current energy : 0, remaining shards : ${missingShards}/${minShards}, kobans : ${HeroHelper.getKoban()}/${kobanReserve.read()}`);
        }
    }

    const price = pricePerFight * amount;
    if (canPayAboveReserve(price)) return { amount, price };
    if (hasLog) {
        logHHAuto(`Unable to recharge up to ${amount} for ${price} kobans : current energy : 0, kobans : ${HeroHelper.getKoban()}, Kobans Bank : ${kobanReserve.read()}`);
    }
    return undefined;
}

/** The game sells the time a fight takes to refill. */
function readPricePerFight(): number {
    return getHero().energies.fight.seconds_per_point * (readPrices()!.fight_cost_per_minute / 60);
}
