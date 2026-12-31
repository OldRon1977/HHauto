// paranoiaSpendings.ts
//
// What is still to be spent before the script rests. Before a rest period
// app/paranoia.ts plans how many points of each energy would overflow while
// nothing runs. The features ask here whether they have to spend some, below
// their own threshold if need be, and the rest starts once nothing is left.
//
// A feature that cannot act (league at its rank limit, quest waiting for
// something, pantheon without a fight button) blocks its energy. That energy
// then no longer counts, so the rest starts although the points were never
// spent. A block lasts until the plan is cleared.
//
// Declares the plan and the three blocks. app/stateSetup.ts loads this file,
// so that they are registered whoever else imports it.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { booleanType, jsonType } from "../core/state/stateTypes";
import type { StateType } from "../core/state/stateTypes";

/** The energies as the game names them. */
export type PlannedEnergy = "challenge" | "drill" | "fight" | "kiss" | "quest" | "worship";
type BlockableEnergy = "challenge" | "quest" | "worship";
/** Points by energy. JSON stores an endless number as null, which counts as 0. */
type SpendingPlan = Map<string, number | null>;

const storedMapType = jsonType((value): value is { dataType: "Map", value: [string, number | null][] } =>
    typeof value === "object" && value !== null
    && "dataType" in value && value.dataType === "Map"
    && "value" in value && Array.isArray(value.value)
    && value.value.every((entry: unknown) => Array.isArray(entry) && typeof entry[0] === "string"
        && (entry[1] === null || typeof entry[1] === "number")));

const spendingPlanType: StateType<SpendingPlan> = {
    // An unreadable plan is an empty one, not a missing one: the rest starts.
    parse: (text) => new Map(storedMapType.parse(text)?.value),
    format: (plan) => storedMapType.format({ dataType: "Map", value: Array.from(plan) }),
    valueType: storedMapType.valueType,
};

const spendingPlan = defineState({ key: "Temp_paranoiaSpendings", kind: "session", type: spendingPlanType });
const spendingBlocks = {
    challenge: defineState({ key: "Temp_paranoiaLeagueBlocked", kind: "session", type: booleanType }),
    quest: defineState({ key: "Temp_paranoiaQuestBlocked", kind: "session", type: booleanType }),
    worship: defineState({ key: "Temp_paranoiaPantheonBlocked", kind: "session", type: booleanType }),
};

function readUnblockedPlan(): SpendingPlan | undefined {
    const plan = spendingPlan.read();
    if (isSpendingBlocked("quest")) plan?.delete("quest");
    if (isSpendingBlocked("challenge")) plan?.delete("challenge");
    if (isSpendingBlocked("worship")) plan?.delete("worship");
    return plan;
}

/** Points of this energy still to be spent before the rest; 0 without a plan. */
export function readPlannedSpending(energy: PlannedEnergy): number {
    return readUnblockedPlan()?.get(energy) ?? 0;
}

/** Points of all energies still to be spent; undefined while nothing is planned. */
export function readTotalPlannedSpending(): number | undefined {
    const plan = readUnblockedPlan();
    if (plan === undefined) return undefined;
    let total = 0;
    for (const points of plan.values()) total += points ?? 0;
    return total;
}

export function isSpendingBlocked(energy: BlockableEnergy): boolean {
    return spendingBlocks[energy].read() === true;
}

/** The rest no longer waits for this energy to be spent. */
export function blockPlannedSpending(energy: BlockableEnergy): void {
    spendingBlocks[energy].write(true);
}

export function planSpendings(plan: Map<PlannedEnergy, number>): void {
    logHHAuto("Setting paranoia spending to : " + spendingPlanType.format(plan));
    spendingPlan.write(plan);
}

/** Takes spent points off the plan; does nothing while nothing is planned. */
export function countPlannedSpending(energy: string, spent: number): void {
    const plan = spendingPlan.read();
    if (plan === undefined) return;
    if (plan.has(energy)) {
        const remaining = (plan.get(energy) ?? 0) - spent;
        if (remaining > 0) {
            logHHAuto("Spent " + spent + " " + energy + ", remains " + remaining + " before Paranoia.");
            plan.set(energy, remaining);
        } else {
            plan.delete(energy);
        }
    }
    logHHAuto("Remains to spend before Paranoia : " + spendingPlanType.format(plan));
    spendingPlan.write(plan);
}

/** Forgets the plan and the blocks, so that a blocked feature is asked again next time. */
export function clearPlannedSpendings(): void {
    spendingPlan.clear();
    spendingBlocks.quest.clear();
    spendingBlocks.challenge.clear();
    spendingBlocks.worship.clear();
}
