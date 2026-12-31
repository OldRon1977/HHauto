// goHome.ts -- goes back to the home page when nothing is left to do on the
// page the script went to. A page the player has opened is left alone.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "../game/ConfigHelper";
import { forgetLastPageCalled, gotoPage, readLastPageCalled } from "../game/PageNavigationService";
import type { AppBlock } from "./AppBlock";

export const goHome: AppBlock = {
    id: "handleGoHome",
    minIntervalMs: 2_000,
    action: "gotoHome",
    isReady: ({ busy, currentPage }) => {
        if (busy || currentPage === ConfigHelper.getHHScriptVars("pagesIDHome")) return false;
        const { page, dateTime } = readLastPageCalled();
        return currentPage === page
            && nowMs() - dateTime > ConfigHelper.getHHScriptVars("minSecsBeforeGoHomeAfterActions") * 1000;
    },
    execute: (context) => {
        logHHAuto("Back to home page at the end of actions");
        forgetLastPageCalled();
        context.busy = gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
    },
};
