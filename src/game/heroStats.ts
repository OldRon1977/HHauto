// heroStats.ts
//
// The hero's three stats in the game: reading them, the request that buys
// points and writing a confirmed purchase into the game's hero.
//
// Used by: features/heroStats
import { getHHAjax } from "./ajax";
import { getHHVars } from "./gameVars";
import type { KKHero } from "./types/KKHero";

/** The fields of the answer to a purchase the script reads. */
export interface StatPurchaseAnswer {
    success?: boolean;
    currency?: { soft_currency?: number | string };
}

/** Stat 1, 2 or 3. */
export function readHeroStat(stat: number): number {
    return Number(getHHVars('Hero.infos.carac' + stat));
}

export function sendStatPurchase(stat: number, points: number, onAnswer: (answer: StatPurchaseAnswer | undefined) => void): void {
    getHHAjax()!({ carac: "carac" + stat, action: "hero_update_stats", nb: points }, onAnswer);
}

/**
 * Brings the game's hero up to a confirmed purchase. The game answers
 * hero_update_stats but does not move shared.Hero.infos.caracN in the running
 * document -- measured on /waifu.html: the value changed only after a reload.
 * A confirmed buy therefore advances the local value itself, the way the money
 * is deducted locally.
 */
export function applyStatPurchase(hero: KKHero, stat: number, points: number, price: number, answer: StatPurchaseAnswer): void {
    const infos = hero.infos as unknown as Record<string, number>;
    infos['carac' + stat] = Number(infos['carac' + stat]) + points;
    // The answer carries the new balance. Hero.update(..., true) left
    // currencies.soft_currency where it was (measured), so the next round
    // bought with money that was already spent.
    const balance = Number(answer.currency?.soft_currency);
    if (Number.isFinite(balance)) {
        hero.currencies.soft_currency = balance;
        hero.update("soft_currency", balance, false);
    } else {
        hero.currencies.soft_currency = Number(hero.currencies.soft_currency) - price;
    }
}

/** The path of the current page, for the log. */
export function readPagePath(): string {
    return window.location.pathname;
}
