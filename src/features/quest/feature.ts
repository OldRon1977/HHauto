// feature.ts -- manifest of the quests. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { createBlock } from "./block";

export const quest = defineFeature({
    id: "quest",
    summary: "Plays the main quests and the side quests.",
    createBlock,
});
