// ui.ts -- the contest rows of the status panel and the compact list of ended contests.

import { pInfoRow } from "../../core/pInfoRow";
import { canCollectCompetitionActive, contestWaitEnabled } from "../../mechanics/contestWait";
import { getTimeLeft } from "../../mechanics/timeLeft";
import { compactEndedContestsEnabled } from "./state";

/** Red while the script waits for the next contest. */
export function renderWaitRows(): string {
    if (!contestWaitEnabled.read()) return "";
    const style = `color:${canCollectCompetitionActive() ? "LimeGreen" : "red"}`;
    // Two rows, because one has room for one time only.
    return pInfoRow("Contest end", getTimeLeft("contestRemainingTime"), { style })
        + pInfoRow("Next contest", getTimeLeft("nextContestTime"), { style });
}

export function addStyles(): void {
    if (!compactEndedContestsEnabled.read()) return;
    const endedContest = "#contests > div > div.left_part > .scroll_area > .contest > .contest_header.ended";
    GM_addStyle(endedContest + " {"
        + "height: 50px;"
        + "font-size: 0.7rem;"
        + "}");
    GM_addStyle(endedContest + " > .contest_title {"
        + "font-size: 14px;"
        + "left: 140px;"
        + "bottom: 24px;"
        + "}");
    GM_addStyle(endedContest + " > .personal_rewards {"
        + "height: 40px;"
        + "margin-top: -42px;"
        + "padding-top: 1px;"
        + "width: 380px;"
        + "}");
    GM_addStyle(endedContest + " > .personal_rewards > button {"
        + "height: 23px;"
        + "margin-right: 241px;"
        + "margin-top: -6px;"
        + "width: 120px;"
        + "}");
    GM_addStyle(endedContest + " > .contest_expiration_timer {"
        + "bottom: 95px;"
        + "}");
}
