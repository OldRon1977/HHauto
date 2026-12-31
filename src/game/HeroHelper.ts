// HeroHelper.ts
//
// Reads the player's hero: id, class, level, money, kobans. The data lives on
// the game's global `window.shared.Hero`. Stat buys are in
// features/heroStats, booster equips in mechanics/equipBooster.ts.
//
// Used by: the fight and shop modules, FeatureGate, features/heroStats, features/team
import { defineState } from "../core/state/defineState";
import { textType } from "../core/state/stateTypes";
import { getHHVars } from "./gameVars";
import type { PlayerClass } from "./types/FighterTypes";
import { KKHero } from "./types/KKHero";

// `<hero id>:<level>`, see getLevel. localStorage, not sessionStorage: the
// highest level seen has to survive a new tab. Stored with the hero id, so it
// only counts for that account; for one account it only grows.
const heroMaxLevel = defineState({ key: "Temp_heroMaxLevel", kind: "persistent", type: textType });

let onMissingHero: () => void = () => {};

/** What to do when a page has no hero data yet; src/index.ts restarts the loop. */
export function setOnMissingHero(callback: () => void): void {
    onMissingHero = callback;
}

/** The hero, or undefined while the page has none. Unlike getHero() it does
 *  not report the missing hero. */
export function readLoadedHero(): KKHero | undefined {
    return unsafeWindow.shared?.Hero;
}

export function getHero():KKHero
{
    if(unsafeWindow.shared?.Hero === undefined)
    {
        onMissingHero();
    }
    // Historic contract: callers treat a missing Hero as "page not ready"
    // and bail out via the autoLoop retry above, so the declared return
    // type stays non-optional (WART-001).
    return unsafeWindow.shared?.Hero as KKHero;
}

export type EnergyName = keyof KKHero["energies"];

/** The points of an energy the player has. 0 when the page does not say. */
export function readEnergy(energy: EnergyName): number {
    return Number(getHHVars('Hero.energies.' + energy + '.amount'));
}

/** Seconds until an energy gets its next point, 0 while it is full; null when the page does not say. */
export function readSecondsToNextEnergy(energy: EnergyName): number | null {
    return getHHVars('Hero.energies.' + energy + '.next_refresh_ts') as number | null;
}

/** How long an energy takes to refill by one point. 0 when the page does not say. */
export function readSecondsPerEnergyPoint(energy: EnergyName): number {
    return Number(getHHVars('Hero.energies.' + energy + '.seconds_per_point'));
}

/** Up to where an energy refills by itself; a monthly card raises it. 0 when the page does not say. */
export function readEnergyCap(energy: EnergyName): number {
    return Number(getHHVars('Hero.energies.' + energy + '.max_regen_amount'));
}

/** The hero's class; null when the page does not say. */
export function readPlayerClass(): PlayerClass | null {
    const heroClass = Number(getHHVars('Hero.infos.class'));
    return heroClass === 1 || heroClass === 2 || heroClass === 3 ? heroClass : null;
}

export class HeroHelper {

    static getPlayerId():number {
        return getHHVars('Hero.infos.id') as number;
    }

    static getClass():number {
        return getHHVars('Hero.infos.class') as number;
    }

    /**
     * The hero's level, never below the highest one this browser has seen.
     *
     * The game does not serve a consistent snapshot: measured 2026-09-09,
     * two page loads six seconds apart carried `Hero.infos.level` 36 and 17,
     * with `Xp` and `caracs` differing to match while `questing` was current
     * on both. A page that loads the low value keeps it for its whole
     * lifetime, and every `getLevel() >= LEVEL_MIN_*` gate reads it: at a
     * true level of 36 a stale 17 silently switches off Path of Valor, Path
     * of Glory and League -- no error, no log, just three modules that do
     * nothing.
     *
     * A level never decreases, so remembering the maximum is safe. The raw
     * global stays available for callers that want exactly what this page
     * was served -- `features/market` reads it directly for its shop-refresh
     * comparison, where a stale-low value only delays a check.
     *
     * The maximum is stored as `<hero id>:<level>` and only counts for that
     * hero. The key lives in localStorage, one per browser and game site,
     * and a second account in the same browser otherwise inherits the first
     * one's level: stat buying then aims at the other account's cap and the
     * game answers "over your maximum" on every page load. A value without
     * a matching id -- another account, or a page without hero data -- is
     * not used.
     */
    static getLevel():number {
        const live = Number(getHHVars('Hero.infos.level'));
        const id = String(getHHVars('Hero.infos.id', false) ?? '');
        if (id === '' || id === 'undefined' || id === 'null') return live;

        const [seenId, seenLevel] = String(heroMaxLevel.read() ?? '').split(':');
        const seen = seenId === id ? Number(seenLevel) || 0 : 0;
        if (Number.isFinite(live) && live > seen) {
            heroMaxLevel.write(id + ':' + live);
            return live;
        }
        return seen > 0 ? seen : live;
    }

    static getMoney():number {
        return getHHVars('Hero.currencies.soft_currency') as number;
    }

    static getKoban():number {
        return getHHVars('Hero.currencies.hard_currency') as number;
    }
}
