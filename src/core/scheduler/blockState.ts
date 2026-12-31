// blockState.ts
//
// What the block scheduler remembers between two ticks and two pages.
//
// The active run, the focus, the cool-downs and the last runs live in
// sessionStorage: they survive a reload in the same tab and are deliberately
// lost when the tab closes, so a fresh start begins cleanly. The failure counts
// and the blocks the watchdog switched off are kept across tabs.
//
// A stored text that cannot be read counts as nothing stored. For the active
// run that means a fresh start instead of resuming a broken one.
//
// The scheduler reads all of this anew on every tick, so a change made here
// from the info panel takes effect on the next one.
import { defineState } from "../state/defineState";
import { booleanType, isRecord, jsonType, nullableType, stringListType } from "../state/stateTypes";
import type { BlockFocus, BlockRun, DisabledEntry } from "./BlockTypes";

const numberByIdType = jsonType((value): value is Record<string, number> =>
    isRecord(value) && Object.values(value).every((item) => typeof item === "number"));

const disabledBlocksType = jsonType((value): value is Record<string, DisabledEntry> =>
    isRecord(value) && Object.values(value).every(isRecord));

const blockRunType = jsonType((value): value is BlockRun =>
    isRecord(value)
    && typeof value.blockId === "string"
    && typeof value.stepIdx === "number"
    && typeof value.startedAt === "number"
    && typeof value.stepStartedAt === "number"
    && typeof value.dispatched === "boolean"
    && typeof value.data === "object" && value.data !== null);

const blockFocusType = jsonType((value): value is BlockFocus =>
    isRecord(value) && typeof value.blockId === "string" && typeof value.lastRunAt === "number");

/** The run in progress; undefined when there is none. */
export const activeBlockRun = defineState({
    key: "Temp_activeBlockRun",
    kind: "session",
    type: blockRunType,
});

/** The activity the pipeline sees through (#1841). */
export const blockFocus = defineState({
    key: "Temp_blockFocus",
    kind: "session",
    type: nullableType(blockFocusType),
});

/** By block id: no run before this time, after an abort. */
export const blockCooldownUntil = defineState({
    key: "Temp_blockCooldownUntil",
    kind: "session",
    type: numberByIdType,
});

/** By block id: when its last run ended. */
export const blockLastRunAt = defineState({
    key: "Temp_pipelineLastRunAt",
    kind: "session",
    type: numberByIdType,
});

/** By failure signature, "<block id>:<reason>". */
export const blockFailureCounts = defineState({
    key: "Temp_blockFailureCount",
    kind: "persistent",
    type: numberByIdType,
});

/** By block id: the blocks the watchdog switched off. */
export const autoDisabledBlocks = defineState({
    key: "Temp_blockAutoDisabled",
    kind: "persistent",
    type: disabledBlocksType,
});

/**
 * The order the player chose in the Block Order popup; undefined for the
 * default. A setting despite its key: it is the player's choice, so it is
 * exported and survives "delete temp vars".
 */
export const chosenBlockOrder = defineState({
    key: "Temp_pipelineOrder",
    kind: "setting",
    type: stringListType,
    storage: "localStorage",
});

/** Whether the log carries every step of a run. */
export const pipelineDiagnoseEnabled = defineState({
    key: "Setting_pipelineDiagnose",
    kind: "setting",
    type: booleanType,
    default: false,
    storage: "localStorage",
    menu: {},
});

/** Switch a block on again that the watchdog switched off, and forget its failures. */
export function reactivateBlock(blockId: string): void {
    const disabled = autoDisabledBlocks.read() ?? {};
    if (disabled[blockId]) {
        delete disabled[blockId];
        autoDisabledBlocks.write(disabled);
    }
    const counts = blockFailureCounts.read() ?? {};
    const signatures = Object.keys(counts).filter((signature) => signature.startsWith(blockId + ":"));
    if (signatures.length === 0) return;
    for (const signature of signatures) delete counts[signature];
    blockFailureCounts.write(counts);
}
