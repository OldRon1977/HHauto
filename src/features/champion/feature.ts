// feature.ts -- manifest of the champions. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import type { GetText } from "../../core/feature/defineFeature";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readEnergy } from "../../game/HeroHelper";
import { championsEnabled } from "../../mechanics/championTimers";
import { buyTicket, setTimerOnce, takeStep } from "./act";
import { ticketPurchaseEnabled } from "./state";

const isInGame = () => ConfigHelper.getHHScriptVars("isEnabledChamps", false) === true;

export const champion = defineFeature({
    id: "champion",
    summary: "Fights the champions while there are tickets, and buys tickets with quest energy.",
    blocks: {
        fight: {
            id: "handleChampion",
            minIntervalMs: 5_000,
            name: "Time to check on champions!",
            action: "champion",
            isReady: () => isInGame() && championsEnabled.read() && checkTimer("nextChampionTime"),
            execute: (_context: AutoLoopContext, getText: GetText, getTooltip: GetText) => takeStep(getText, getTooltip),
        },
        buyTicket: {
            id: "handleChampionTicket",
            minIntervalMs: 5_000,
            name: "Time to buy a champion ticket.",
            action: "champion",
            requiresCompetition: true,
            isReady: () => isInGame() && ticketPurchaseEnabled.read()
                && readEnergy("quest") >= ConfigHelper.getHHScriptVars("CHAMP_TICKET_PRICE"),
            execute: buyTicket,
        },
    },
    onPage: () => {
        if (championsEnabled.read()) setTimerOnce();
    },
    timerRow: {
        labelId: "autoChampsTitle",
        timer: "nextChampionTime",
        isShown: () => isInGame() && championsEnabled.read(),
    },
});
