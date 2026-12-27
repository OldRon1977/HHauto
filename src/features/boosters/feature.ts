// feature.ts -- manifest of the boosters. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { checkTimer } from "../../core/timers/timers";
import { boosterAutoEquipEnabled } from "../../mechanics/equippedBoosters";
import { equipMissingBoosters } from "./act";
import { readMythicList } from "./mythic";

/** The switch of the normal slots or a mythic list: either one is enough. */
function isEquipWanted(): boolean {
    const isMythicWanted = readMythicList().length > 0;
    return boosterAutoEquipEnabled.read() || isMythicWanted;
}

export const boosters = defineFeature({
    id: "boosters",
    summary: "Equips owned boosters into the empty slots.",
    block: {
        id: "handleAutoEquipBoosters",
        // Boosters can run out at any time; the timer takes care of the longer waits.
        minIntervalMs: 5_000,
        name: "Time to check boosters.",
        action: "autoEquipBoosters",
        ignoresLastAction: true,
        isReady: () => isEquipWanted() && checkTimer("nextAutoEquipBoosterTime"),
        execute: equipMissingBoosters,
    },
    isBoosterStatusNeeded: isEquipWanted,
    timerRow: {
        labelId: "pinfoEquipBoosters",
        timer: "nextAutoEquipBoosterTime",
        isShown: () => boosterAutoEquipEnabled.read(),
    },
});
