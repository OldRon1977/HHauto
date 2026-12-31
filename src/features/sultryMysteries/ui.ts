// ui.ts -- the rows of Sultry Mysteries in the status panel.

import type { GetText } from "../../core/feature/defineFeature";
import { pInfoRow } from "../../core/pInfoRow";
import { getTimer } from "../../core/timers/timers";
import { getTimeLeft } from "../../mechanics/timeLeft";

/** One row for each timer that is set. */
export function renderTimerRows(getText: GetText): string {
    let rows = "";
    if (getTimer('eventSultryMysteryShopRefresh') !== -1) {
        rows += pInfoRow(getText("sultryMysteriesEventRefreshShopNext"), getTimeLeft('eventSultryMysteryShopRefresh'));
    }
    if (getTimer('eventSultryMysteryAutoOpen') !== -1) {
        rows += pInfoRow(getText("sultryMysteriesAutoOpenNext"), getTimeLeft('eventSultryMysteryAutoOpen'));
    }
    return rows;
}
