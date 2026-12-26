// act.ts -- buys from the offer the market page last showed, from whatever page
// the script is on. One purchase per pass; the next one follows on its own.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { clearTimer } from "../../core/timers/timers";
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

/** Takes the answer over into the game's hero; a refusal means the offer is out of date. */
function takeAnswer(hero: KKHero, answer: { success?: boolean; changes: Record<string, unknown> }): boolean {
    hero.updates(answer.changes, false);
    if (answer.success !== false) return true;
    clearTimer('nextShopTime');
    return false;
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
    buyMarketItem("booster", booster, (answer) => {
        if (takeAnswer(hero, answer)) ownedCounts.write({ ...owned, [identifier]: ownedBefore + 1 });
    });
    shelf.splice(position, 1);
    shopOffer.write(offer);
    return true;
}

interface MoneyShelf {
    type: MarketShelf;
    /** For the log. */
    name: string;
    items: MarketItem[];
    reserve: { forAll: number; forOne: number };
}

/** The money spent on the whole shelf, or "one" after a single purchase. */
function buyFromShelf(hero: KKHero, offer: ShopOffer, { type, name, items, reserve }: MoneyShelf, money: number): number | "one" {
    const purchase = chooseShelfPurchase(items, money, reserve);
    if (!purchase) return 0;
    if (purchase.kind === "one") {
        const item = items[purchase.position];
        logHHAuto({ log: 'Buying : ', Object: item });
        buyMarketItem(type, item, (answer) => { takeAnswer(hero, answer); });
        items.splice(purchase.position, 1);
        shopOffer.write(offer);
        return "one";
    }
    logHHAuto(`Buy all ${name} for price:${purchase.price}`);
    buyWholeShelf(type, (answer) => { takeAnswer(hero, answer); });
    const left = items.filter((item) => !costsMoney(item));
    items.splice(0, items.length, ...left);
    shopOffer.write(offer);
    if (left.length === 0) levelAtVisit.write(0);
    return purchase.price;
}

/** True after a single purchase: there may be more to buy. */
function buyOnce(hero: KKHero, offer: ShopOffer, affection: number, experience: number): boolean {
    let money = HeroHelper.getMoney();
    if (buyBooster(hero, offer)) return true;

    if (giftBuyingEnabled.read() && affection < limitOf(maxAffection.read())) {
        // All gifts at once keep the reserve of the books, a single one its own.
        const reserve = { forAll: bookMoneyReserve.read(), forOne: giftMoneyReserve.read() };
        const spent = buyFromShelf(hero, offer, { type: "gift", name: "gifts", items: offer[2], reserve }, money);
        if (spent === "one") return true;
        money -= spent;
    }
    if (bookBuyingEnabled.read() && experience < limitOf(maxExperience.read())) {
        const reserve = { forAll: bookMoneyReserve.read(), forOne: bookMoneyReserve.read() };
        const spent = buyFromShelf(hero, offer, { type: "potion", name: "books", items: offer[3], reserve }, money);
        if (spent === "one") return true;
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
        if (buyOnce(hero, offer, affection, experience)) setTimeout(buyFromOffer, randomInterval(600, 1200));
    } catch (error) {
        logHHAuto("Catched error : Could not buy : " + error);
        levelAtVisit.write(0);
    }
}
