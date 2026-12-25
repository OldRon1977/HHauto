// feature.ts -- manifest of the league's opponent list. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { showOpponentTools } from "./ui";

export const league = defineFeature({
    id: "league",
    summary: "Shows the chances against the league opponents and sorts and filters their list.",
    onPage: showOpponentTools,
});
