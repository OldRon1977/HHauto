// feature.ts -- manifest of the market. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { ConfigHelper } from "../../game/ConfigHelper";
import { buyFromOffer } from "./act";
import { showSellTools } from "./sellDialog";
import { marketUpdateEnabled } from "./state";
import { renderStatusRows } from "./ui";
import { createBlock, readUnknownMarket } from "./visit";

export const market = defineFeature({
    id: "market",
    summary: "Visits the market and buys boosters, gifts and books there.",
    createBlock,
    onPage: readUnknownMarket,
    onActiveStart: buyFromOffer,
    timerRow: {
        labelId: "autoBuy",
        timer: "nextShopTime",
        isShown: () => Boolean(ConfigHelper.getHHScriptVars("isEnabledShop", false)) && marketUpdateEnabled.read(),
    },
    renderStatusRows,
    showSellTools,
});
