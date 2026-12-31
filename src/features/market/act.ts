// act.ts -- buys from the offer the market page last showed, from whatever page
// the script is on. One purchase per pass; the next one follows on its own.

import { logHHAuto } from "../../core/log/log";
import { afterRandomPause } from "../../core/randomPause";
import { randomInterval } from "../../core/random";
import { getSecondsLeft, setTimer } from "../../core/timers/timers";
import { getHero, HeroHelper } from "../../game/HeroHelper";
import { buyMarketItem, buyWholeShelf } from "../../game/market";
import type { MarketItem, MarketShelf } from "../../game/market";
import type { KKHero } from "../../game/types/KKHero";
import { ownedCounts, shopOffer } from "../../mechanics/boosterInventory";
import type { ShopOffer } from "../../mechanics/boosterInventory";
import { kobanReserve } from "../../mechanics/kobanReserve";
import { parseBuyList } from "./buyList";
import type { BuyListEntry } from "./buyList";
import { chooseBooster, chooseShelfPurchase, costsMoney, limitOf } from "./decide";
import {
    bookBuyingEnabled, bookMoneyReserve, boosterBuyingEnabled, boosterBuyList, giftBuyingEnabled, giftMoneyReserve,
    levelAtVisit, maxAffection, maxExperience, ownedAffection, ownedExperience,
} from "./state";

const REFUSAL_PAUSE_MINUTES = 30;

/**
 * A refusal means the stored offer is out of date, so nothing more is bought
 * from it. The next visit is not made at once: if the game refuses again after
 * it, the script would go back and forth between the market and the purchase.
 */
function dropOffer(): void {
    logHHAuto("The purchase did not take place, buying nothing until the next visit of the market.");
    shopOffer.write([[], [], [], []]);
    if (getSecondsLeft('nextShopTime') > REFUSAL_PAUSE_MINUTES * 60) {
        setTimer('nextShopTime', randomInterval(REFUSAL_PAUSE_MINUTES * 60, (REFUSAL_PAUSE_MINUTES + 5) * 60));
    }
}

/**
 * An unreadable list buys nothing. A default in its place would spend kobans on
 * something the player did not ask for; the menu paints the field red (#1844).
 */
function readBuyList(): BuyListEntry[] {
    const text = boosterBuyList.read();
    const buyList = parseBuyList(text);
    if (buyList.valid) return buyList.entries;
    logHHAuto(`Boosters to buy: '${text}' is not a valid list (`
        + (buyList.reason === "duplicate" ? "listed twice: " + buyList.detail : "syntax")
        + "), buying no boosters until it is corrected.");
    return [];
}

/** Buys one booster; false when there is none to buy. */
function buyBooster(hero: KKHero, offer: ShopOffer): boolean {
    const buyList = readBuyList();
    if (!boosterBuyingEnabled.read() || buyList.length === 0) return false;
    const shelf = offer[1];
    const owned = ownedCounts.read() ?? {};
    const position = chooseBooster(shelf, buyList, owned, HeroHelper.getKoban() - kobanReserve.read());
    if (position === -1) return false;

    const booster = shelf[position];
    const identifier = booster.item.identifier!;
    const ownedBefore = Number(owned[identifier] ?? 0);
    logHHAuto({ log: 'Buying : ', object: booster, owning: ownedBefore });
    buyMarketItem("booster", booster, (changes) => {
        hero.updates(changes, false);
        ownedCounts.write({ ...owned, [identifier]: ownedBefore + 1 });
    }, dropOffer);
    shelf.splice(position, 1);
    shopOffer.write(offer);
    return true;
}

interface MoneyShelf {
    type: MarketShelf;
    /** For the log. */
    name: string;
    items: MarketItem[];
    /** The money that stays back. */
    reserve: number;
}

/** The money spent on the whole shelf, or "one" after a single purchase. */
function buyFromShelf(hero: KKHero, offer: ShopOffer, { type, name, items, reserve }: MoneyShelf, money: number): number | "one" {
    const purchase = chooseShelfPurchase(items, money, reserve);
    if (!purchase) return 0;
    if (purchase.kind === "one") {
        const item = items[purchase.position];
        logHHAuto({ log: 'Buying : ', Object: item });
        buyMarketItem(type, item, (changes) => hero.updates(changes, false), dropOffer);
        items.splice(purchase.position, 1);
        shopOffer.write(offer);
        return "one";
    }
    logHHAuto(`Buy all ${name} for price:${purchase.price}`);
    const left = items.filter((item) => !costsMoney(item));
    buyWholeShelf(type, (changes) => {
        hero.updates(changes, false);
        // Only now: a refused purchase has to wait for the next visit.
        if (left.length === 0) levelAtVisit.write(0);
    }, dropOffer);
    items.splice(0, items.length, ...left);
    shopOffer.write(offer);
    return purchase.price;
}

/** True after a single purchase: there may be more to buy. */
function buyOnce(hero: KKHero, offer: ShopOffer, affection: number, experience: number): boolean {
    let money = HeroHelper.getMoney();
    if (buyBooster(hero, offer)) return true;

    if (giftBuyingEnabled.read() && affection < limitOf(maxAffection.read())) {
        const shelf: MoneyShelf = { type: "gift", name: "gifts", items: offer[2], reserve: giftMoneyReserve.read() };
        const spent = buyFromShelf(hero, offer, shelf, money);
        if (spent === "one") return true;
        money -= spent;
    }
    if (bookBuyingEnabled.read() && experience < limitOf(maxExperience.read())) {
        const shelf: MoneyShelf = { type: "potion", name: "books", items: offer[3], reserve: bookMoneyReserve.read() };
        if (buyFromShelf(hero, offer, shelf, money) === "one") return true;
    }
    return false;
}

export function buyFromOffer(): void {
    try {
        const hero = getHero();
        const offer = shopOffer.read();
        const affection = ownedAffection.read();
        const experience = ownedExperience.read();
        if (offer === undefined || affection === undefined || experience === undefined) {
            // Normal until the market has been visited once, so nothing is logged.
            levelAtVisit.write(0);
            return;
        }
        if (buyOnce(hero, offer, affection, experience)) afterRandomPause(buyFromOffer, 600, 1200);
    } catch (error) {
        logHHAuto("Catched error : Could not buy : " + error);
        levelAtVisit.write(0);
    }
}
