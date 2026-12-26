// feature.ts -- manifest of the market. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { buyFromOffer } from "./act";
import { renderStatusRows } from "./ui";

export const market = defineFeature({
    id: "market",
    summary: "Buys boosters, gifts and books from the market.",
    onActiveStart: buyFromOffer,
    renderStatusRows,
});
