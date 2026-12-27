// trolls.ts
//
// Which trolls the player can fight. The troll fight, the settings menu, the
// raid list and the battle page ask here.
//
// Main trolls open with the worlds of the main adventure. Side trolls belong
// to a side adventure (sideAdventureWorlds, sideTrollIdMapping), but once the
// game has opened one it can be fought from any adventure: Stheno was fought
// by hand from the main adventure on an account that had never played hers.
//
// Hero.infos.questing only describes the current adventure. It does not say
// whether a side troll outside the reached ones is open, nor what the last
// main troll is while the player is on a side adventure. The game's pre-battle
// page answers both (game/trollPage.ts). The answers are kept per troll, for
// main trolls as well.
//
// Declares the switch of the troll battles, the answers and the stored main
// world. config/HHStoredVars.ts loads this file, so that they are registered
// whoever else imports it.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { booleanType, isRecord, jsonType, numberType } from "../core/state/stateTypes";
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { fetchTrollOpen } from "../game/trollPage";

/** The quest asks too: with the troll battles off it fights its own battle. */
export const trollBattleEnabled = defineState({
    key: "Setting_autoTrollBattle", kind: "setting", type: booleanType, default: false, menu: {},
});

/** By troll id: whether it was open, and when that was asked (ms). */
type TrollAnswers = Record<string, { open: boolean, at: number }>;

const trollAnswers = defineState({
    key: "Temp_sideTrollsOpen",
    kind: "cache",
    type: jsonType((value): value is TrollAnswers => isRecord(value)
        && Object.values(value).every((answer) => isRecord(answer)
            && typeof answer.open === "boolean" && typeof answer.at === "number")),
});

/**
 * The world the player was in the last time the script ran on the main
 * adventure, 0 without one. The key was renamed when the side adventures of
 * Pornstar, Gay and Trans Pornstar Harem were listed: before, the script took
 * them for the main adventure and stored their world as the main one (#1964).
 */
export const mainWorld = defineState({ key: "Temp_MainWorld", kind: "persistent", type: numberType, default: 0 });

/** The same for the side adventures. Only written; it shows in the debug log. */
const sideWorld = defineState({ key: "Temp_SideAdventureWorldID", kind: "persistent", type: numberType, default: 0 });

/** A "no" is asked again after this time, since playing the side adventure opens the troll. */
const RECHECK_MS = 3600 * 1000;
/** A question that got no answer is asked again after this time. */
const RETRY_MS = 60 * 1000;

let isAsking = false;

function readWorld(): number {
    return Number(getHHVars("Hero.infos.questing.id_world"));
}

/** The worlds of the side adventure that holds this world, or undefined. */
function findSideAdventure(world: number): number[] | undefined {
    const adventures: number[][] = ConfigHelper.getHHScriptVars("sideAdventureWorlds", false) || [];
    return adventures.find((worlds) => worlds.includes(world));
}

/**
 * `choices_adventure` alone does not say it: "Monster Dames & Castles"
 * (world 25 on hentaiheroes) has no choices and reports 0 like the main
 * adventure. Its worlds are listed in sideAdventureWorlds.
 */
export function isMainAdventure(): boolean {
    if (Number(getHHVars("Hero.infos.questing.choices_adventure")) !== 0) return false;
    return findSideAdventure(readWorld()) === undefined;
}

/** Once per page load, before the menu asks for the trolls. */
export function rememberWorld(): void {
    (isMainAdventure() ? mainWorld : sideWorld).write(readWorld());
}

/**
 * A side troll the game has not opened answers "Troll not available yet!" on a
 * page the script does not even initialise on, so a target it keeps choosing
 * turns into an endless home -> pre-battle -> home loop (issue #1875).
 * sideTrollzList is empty on every site except hentaiheroes.
 */
export function isSideTroll(trollId: number): boolean {
    return Object.hasOwn(ConfigHelper.getHHScriptVars("sideTrollzList"), trollId);
}

export function getTrollName(trollId: number): string {
    return ConfigHelper.getHHScriptVars("trollzList")[trollId]
        || ConfigHelper.getHHScriptVars("sideTrollzList")[trollId];
}

/**
 * The side trolls the current side adventure has reached: those of its worlds
 * up to the current one. On the main adventure the list is empty.
 */
export function readReachedSideTrolls(): number[] {
    if (isMainAdventure()) return [];
    const world = readWorld();
    const mapping = ConfigHelper.getHHScriptVars("sideTrollIdMapping");
    const worlds = findSideAdventure(world) ?? [world];
    return worlds
        .filter((w) => w <= world && Object.hasOwn(mapping, w))
        .map((w) => Number(mapping[w]));
}

/** What the pre-battle page said about this troll, or undefined while it is to be asked. */
export function readTrollAnswer(trollId: number): boolean | undefined {
    const answer = trollAnswers.read()?.[trollId];
    if (!answer) return undefined;
    // The clock was set back since: no telling how old the answer is.
    if (answer.at > nowMs()) return false;
    if (!answer.open && nowMs() - answer.at > RECHECK_MS) return undefined;
    return answer.open;
}

function storeTrollAnswer(trollId: number, open: boolean, at: number): void {
    trollAnswers.write({ ...trollAnswers.read(), [trollId]: { open, at } });
}

/** Asks for one troll at a time; the answer is there on a later tick. */
async function askForTroll(trollId: number): Promise<void> {
    if (isAsking || typeof fetch !== "function") return;
    isAsking = true;
    try {
        const troll = `${trollId} (${getTrollName(trollId)})`;
        logHHAuto(`Asking the game whether troll ${troll} can be fought.`);
        const open = await fetchTrollOpen(trollId);
        if (open === undefined) {
            // No answer: "no" for now, asked again after the retry delay.
            storeTrollAnswer(trollId, false, nowMs() - RECHECK_MS + RETRY_MS);
            return;
        }
        logHHAuto(`Troll ${troll} ${open ? "can" : "cannot"} be fought.`);
        storeTrollAnswer(trollId, open, nowMs());
    } finally {
        isAsking = false;
    }
}

/**
 * The main trolls do not follow the adventure the player is on: troll 22
 * stayed "Troll not available yet!" for a world-5 account inside "Monster
 * Dames & Castles". On a side adventure the bound is therefore
 * findMainTrollOnSideAdventure(), otherwise lastTroll. A side troll is open
 * when its adventure has reached it, or when its pre-battle page says so;
 * while that is unknown the page is asked and the answer is "no".
 */
export function isTrollAvailable(trollId: number, lastTroll = findLastTroll()): boolean {
    if (trollId <= 0) return false;
    if (isSideTroll(trollId)) {
        if (readReachedSideTrolls().includes(trollId)) return true;
        const answer = readTrollAnswer(trollId);
        if (answer === undefined) void askForTroll(trollId);
        return answer === true;
    }
    if (!isMainAdventure()) return trollId <= findMainTrollOnSideAdventure();
    return trollId <= lastTroll;
}

/**
 * The last main troll the player has opened, while on a side adventure. The
 * stored main world says it. Without one the game is asked: main trolls open
 * in order (measured on the test account: 1 to 4 open, 5 to 7 not), so a
 * binary search over their pre-battle pages finds the last open one, one page
 * per call. Until it has, the answer is the highest troll known to be open, 0
 * at first, which fights nothing rather than a troll the game refuses.
 */
function findMainTrollOnSideAdventure(): number {
    const world = mainWorld.read();
    if (world > 0) return getMainTrollOfWorld(world);
    const names = ConfigHelper.getHHScriptVars("trollzList");
    const mainTrolls: number[] = [];
    for (let trollId = 1; trollId < names.length; trollId++) {
        // Empty or 'EMPTY': a slot without a troll (side trolls on hentaiheroes, 10 and 16 on Pornstar Harem).
        if (names[trollId] && names[trollId] !== "EMPTY" && !isSideTroll(trollId)) mainTrolls.push(trollId);
    }
    let open = -1;
    let closed = mainTrolls.length;
    while (closed - open > 1) {
        const middle = (open + closed) >> 1;
        const answer = readTrollAnswer(mainTrolls[middle]);
        if (answer === undefined) {
            void askForTroll(mainTrolls[middle]);
            break;
        }
        if (answer) open = middle;
        else closed = middle;
    }
    return open >= 0 ? mainTrolls[open] : 0;
}

/** The last main troll a main-adventure world unlocks. */
export function getMainTrollOfWorld(world: number, logging = false): number {
    const mapping = ConfigHelper.getHHScriptVars("trollIdMapping");
    // On Pornstar Harem the parallel adventures shift every world past 10, so
    // there a missing entry is worth a log line, not a found one.
    const isShifted = ConfigHelper.isPshEnvironnement() && world > 10;
    if (Object.hasOwn(mapping, world)) {
        if (logging && !isShifted) logHHAuto(`Troll ID mapping (${mapping[world]}) found for world ${world}`);
        return mapping[world];
    }
    if (logging && isShifted) logHHAuto(`Error Troll ID mapping need to be updated with world ${world}`);
    return world - 1;
}

/** The last troll of the current adventure the player has opened, 0 in world 1. */
export function findLastTroll(logging = false): number {
    const world = readWorld();
    if (isMainAdventure()) return getMainTrollOfWorld(world, logging);

    if (logging) logHHAuto(`Side adventure detected with world ${world}`);
    const mapping = ConfigHelper.getHHScriptVars("sideTrollIdMapping");
    if (Object.hasOwn(mapping, world)) {
        if (logging) logHHAuto(`Troll ID mapping (${mapping[world]}) found for world ${world}`);
        return mapping[world];
    }
    // A world of a side adventure without a troll of its own: world 20 on
    // hentaiheroes, every side world on Pornstar, Gay and Trans Pornstar
    // Harem. world - 1 named a troll of another world there, on Gay Pornstar
    // Harem one that does not exist, and the fallback fought troll 1.
    const mainTroll = findMainTrollOnSideAdventure();
    if (logging) logHHAuto(`No troll in side world ${world}, last main troll: ${mainTroll}`);
    return mainTroll;
}
