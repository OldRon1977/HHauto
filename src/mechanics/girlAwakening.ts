// girlAwakening.ts -- the run that awakens the girls of a team on their pages, and
// what came of the attempts.
//
// The feature that wants the awakenings starts the run (startAwakeningRun), the
// page of each girl goes on with it (features/girlPage/awakeningRun.ts) and leads
// back to the page the feature has named. The loop is off on the pages of the run
// (app/pageStart.ts) and nowhere else, so a run that is cut off holds up nothing.
//
// Declares the values. app/stateSetup.ts loads this file, so that they are
// registered whoever else imports them.
//
// Used by: app/pageStart.ts, features/girlPage, features/pentaDrill
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { isRecord, jsonType } from "../core/state/stateTypes";
import { readGirlOnPage } from "../game/pageData";
import { gotoPage } from "../game/PageNavigationService";

/** No girl goes higher, whatever the level of the player. */
export const LAST_LEVEL = 750;

const FIRST_CAP = 250;
const CAP_STEP = 50;
/** Measured for a common girl, by how often she has been awakened; the others pay a multiple. */
const COMMON_COSTS = [40, 60, 80, 100, 125, 150, 200, 275, 350, 500];
const COST_FACTORS: Record<string, number> = { starting: 1, common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };

/** Measured: every awakening raises the cap by the same step. For the pages that do not name the cap. */
export function getLevelCap(awakeningLevel: number): number {
    return FIRST_CAP + CAP_STEP * awakeningLevel;
}

/** The gems of her next awakening, for the pages that do not name them. */
export function getAwakeningCost(rarity: string, awakeningLevel: number): number {
    return (COMMON_COSTS[awakeningLevel] ?? 0) * (COST_FACTORS[rarity] ?? 1);
}

/** The game loads one page per girl; without a sign of life for this long the run was cut off. */
const RUN_EXPIRES_MS = 2 * 60_000;
/** A girl who was not awakened is tried again after this time. */
const RETRY_MS = 6 * 3_600_000;

export interface GirlToAwaken {
    id: number;
    name: string;
    element: string;
    /** Her level cap, which is her level. */
    cap: number;
    /** In gems of her element. */
    cost: number;
    /** Set before the awakening is confirmed: the page that loads then does not try again. */
    isTried?: boolean;
}

interface AwakeningRun {
    /** The girl whose page is next, or open, comes first. */
    girls: GirlToAwaken[];
    /** Where the run ends, for gotoPage. */
    returnPage: string;
    lastStepAtMs: number;
}

export interface AwakeningRefusal {
    atMs: number;
    /** The cap she was to be taken over. */
    cap: number;
    /** What the player reads: the gems, or the game's own words. Empty when unknown. */
    text: string;
    /** The game refuses everybody at this cap: it wants more girls at that level. */
    isForCap?: boolean;
}

const awakeningRun = defineState({
    key: "Temp_awakeningRun",
    kind: "session",
    type: jsonType((value): value is AwakeningRun => isRecord(value) && Array.isArray(value.girls)),
});

// For this tab only: another account in the same browser has other gems.
const refusals = defineState({
    key: "Temp_awakeningRefusals",
    kind: "session",
    type: jsonType((value): value is Record<string, AwakeningRefusal> => isRecord(value)),
});

/** The gems by element, as the last page of a girl showed them. */
const knownGems = defineState({
    key: "Temp_awakeningGems",
    kind: "session",
    type: jsonType((value): value is { atMs: number; amounts: Record<string, number> } =>
        isRecord(value) && isRecord(value.amounts)),
});

export function rememberGems(amounts: Record<string, number>): void {
    knownGems.write({ atMs: nowMs(), amounts });
}

/** Empty when no page has shown them for a while. */
export function readKnownGems(): Record<string, number> {
    const gems = knownGems.read();
    return gems && nowMs() - gems.atMs < RETRY_MS ? gems.amounts : {};
}

/** Whether an attempt is known to fail: her own refusal, or one that holds for everybody at her cap. */
export function isAwakeningHopeless(girl: { id: number; cap: number }): boolean {
    if (readRefusal(girl)) return true;
    return Object.values(refusals.read() ?? {})
        .some(({ isForCap, cap, atMs }) => isForCap && cap === girl.cap && nowMs() - atMs < RETRY_MS);
}

/** Why the girl was not awakened; undefined when she may be tried (again). */
export function readRefusal(girl: { id: number; cap: number }): AwakeningRefusal | undefined {
    const refusal = refusals.read()?.[girl.id];
    return refusal && refusal.cap === girl.cap && nowMs() - refusal.atMs < RETRY_MS ? refusal : undefined;
}

export function noteRefusal(girl: GirlToAwaken, text: string, isForCap = false): void {
    refusals.write({ ...refusals.read(), [girl.id]: { atMs: nowMs(), cap: girl.cap, text, ...(isForCap && { isForCap }) } });
}

export function forgetRefusal(girl: { id: number }): void {
    const { [girl.id]: _forgotten, ...others } = refusals.read() ?? {};
    refusals.write(others);
}

/** Goes to the page of the first girl; without girls to the page the run ends on. */
export function goOnAwakening(girls: GirlToAwaken[], returnPage: string, delayMs?: number): void {
    if (girls.length === 0) {
        logHHAuto("Awakening: no more girls, going back.");
        awakeningRun.clear();
        gotoPage(returnPage, {}, delayMs);
        return;
    }
    // Counts as refused until her page says otherwise. So a page that does not
    // load costs one attempt and not an endless row of them.
    if (!girls[0].isTried) noteRefusal(girls[0], "");
    awakeningRun.write({ girls, returnPage, lastStepAtMs: nowMs() });
    logHHAuto(`Awakening: going to ${girls[0].name} (${girls[0].id}), ${girls.length} left.`);
    gotoPage(`/girl/${girls[0].id}`, { resource: "experience" }, delayMs);
}

export function clearAwakeningRun(): void {
    awakeningRun.clear();
}

/** The run while the page of its next girl is open, undefined on any other page. */
export function readRunOnGirlPage(): AwakeningRun | undefined {
    const run = awakeningRun.read();
    if (!run || run.girls.length === 0 || nowMs() - run.lastStepAtMs > RUN_EXPIRES_MS) return undefined;
    return Number(readGirlOnPage()?.id_girl) === run.girls[0].id ? run : undefined;
}

/** Before the click that awakens her: the game loads her page anew after it. */
export function markTried(run: AwakeningRun): void {
    const [girl, ...others] = run.girls;
    awakeningRun.write({ ...run, girls: [{ ...girl, isTried: true }, ...others], lastStepAtMs: nowMs() });
}
