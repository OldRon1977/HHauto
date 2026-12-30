// rubricButtons.ts -- what the player does with a rubric of the team popup:
// calculate it, ask "Why not ...?" about its result, apply the proposed team.
//
// Every rubric can be applied. It saves into the team slot whose edit page
// is open: players who keep more than one team set next week's or a
// development team in a slot of its own.
//
// Elements are looked up by id each time, not kept: the popup may have been
// opened again while a calculation runs, and its result belongs into the new one.

import type { GetText } from "../../core/feature/GetText";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { withAutoLoopHeld } from "../../core/scheduler/withAutoLoopHeld";
import { canCallGame } from "../../game/ajax";
import { findById } from "../../game/elementById";
import { readEditTeamGirlIds } from "../../game/teamPage";
import { applyTeam } from "./applyTeam";
import { calculateRubric, type RubricPorts, type RubricResult } from "./calculateRubric";
import { acceptModelMiss } from "./pageModel";
import { RUBRICS, type Rubric } from "./rubric";
import { renderProgress, renderResult } from "./rubricText";
import { answerWhyNot } from "./whyNot";
import { renderWhyNotAnswer } from "./whyNotText";

/** What the caller hands in. */
export interface RubricButtonPorts extends Pick<RubricPorts, "readGearInventory"> {
    getText: GetText;
    workPause: Pick<WorkPauseControl, "touch">;
}

type TextClass = "tsGood" | "tsWarn" | "tsBad";

/** The last calculated result of each rubric, by its id. */
const results = new Map<string, RubricResult>();
/** One calculation at a time, "Why not ...?" included. */
let isBusy = false;

export function bindRubricButtons(ports: RubricButtonPorts): void {
    for (const rubric of RUBRICS) {
        findById("hhTsCalc" + rubric.id).on("click", () => { void runRubric(rubric, ports); });
        findById("hhTsApply" + rubric.id).on("click", () => { applyRubric(rubric, ports.getText); });
    }
}

const span = (cssClass: TextClass, text: string) => `<span class="${cssClass}">${text}</span>`;
const showOutput = ({ id }: Rubric, html: string) => { findById("hhTsOut" + id).html(html); };
const setLocked = (elements: JQuery<HTMLElement>, isLocked: boolean) => { elements.toggleClass("tsDisabled", isLocked); };
const findCalculateButtons = () => findById("hhTeamSel").find(".tsCalc");

/**
 * The auto-loop is held for the length of the calculation: a block that
 * navigates away takes the calculation with it, and one that sends its own
 * requests competes with the harem list and the calibration. A reload in
 * between is safe -- the boot path switches the loop back on.
 */
async function runRubric(rubric: Rubric, ports: RubricButtonPorts): Promise<void> {
    if (isBusy) return;
    if (!canCallGame()) {
        showOutput(rubric, span("tsBad", ports.getText("teamSelNoAjax")));
        return;
    }
    isBusy = true;
    setLocked(findCalculateButtons(), true);
    try {
        await withAutoLoopHeld("team selection", () => calculateAndShow(rubric, ports));
    } catch (err) {
        logHHAuto(`Team selection ${rubric.id} failed: ${String(err)}`);
        showOutput(rubric, span("tsBad", String(err)));
    } finally {
        isBusy = false;
        setLocked(findCalculateButtons(), false);
        // The work pause outlives the hold: the result has yet to be read
        // and applied, and a calculation of many minutes must not have
        // used up the pause's idle time by the time it ends.
        ports.workPause.touch("a calculation ended");
    }
}

async function calculateAndShow(rubric: Rubric, ports: RubricButtonPorts): Promise<void> {
    const { getText, readGearInventory } = ports;
    const showReason = (cssClass: TextClass, labelId: string) => { showOutput(rubric, span(cssClass, getText(labelId))); };
    const outcome = await calculateRubric(rubric, {
        onProgress: (progress) => { showOutput(rubric, renderProgress(progress, getText)); },
        readGearInventory,
    });
    switch (outcome.kind) {
        case "noOpponents": showReason("tsWarn", "teamSelNoSnapshot"); return;
        case "noModel": showReason("tsBad", "teamSelMeasureFailed"); return;
        case "noBlessings": showReason("tsBad", "teamSelNoBlessings"); return;
        case "noCandidates": showReason("tsBad", "teamSelNoCandidates"); return;
        case "modelMiss": askToGoOn(rubric, outcome.miss, ports); return;
        case "calculated":
            results.set(rubric.id, outcome.result);
            showOutput(rubric, renderResult(rubric, outcome.result, readEditTeamGirlIds(), getText));
            bindWhyNot(rubric, getText);
            setLocked(findById("hhTsApply" + rubric.id), false);
    }
}

function askToGoOn(rubric: Rubric, miss: number, ports: RubricButtonPorts): void {
    const warning = ports.getText("teamSelModelWarn").replace("{miss}", (miss * 100).toFixed(1));
    showOutput(rubric, `<div class="tsWarn">${warning}</div>`
        + `<label class="myButton" id="hhTsGoOn${rubric.id}">${ports.getText("teamSelModelGoOn")}</label>`);
    findById("hhTsGoOn" + rubric.id).on("click", () => {
        acceptModelMiss();
        void runRubric(rubric, ports);
    });
}

function bindWhyNot(rubric: Rubric, getText: GetText): void {
    const ask = () => { void explainWhyNot(rubric, getText); };
    findById("hhTsWhyGo" + rubric.id).on("click", ask);
    findById("hhTsWhyIn" + rubric.id).on("keydown", (event: JQuery.KeyDownEvent) => { if (event.key === "Enter") ask(); });
}

async function explainWhyNot({ id }: Rubric, getText: GetText): Promise<void> {
    const result = results.get(id);
    if (!result || isBusy) return;
    const name = String(findById("hhTsWhyIn" + id).val() ?? "").trim();
    if (!name) return;
    const show = (html: string) => { findById("hhTsWhyOut" + id).html(html); };
    isBusy = true;
    try {
        const answer = await answerWhyNot(result, name, () => { show(getText("teamSelWhySimulating")); });
        show(renderWhyNotAnswer(answer, result.girls, getText));
    } finally {
        isBusy = false;
    }
}

function applyRubric({ id }: Rubric, getText: GetText): void {
    const result = results.get(id);
    if (!result) return;
    setLocked(findById("hhTsApply" + id), true);
    applyTeam(result.best.ids, (isSaved, message) => {
        const text = isSaved
            ? span("tsGood", getText("teamSelApplied"))
            : span("tsBad", `${getText("teamSelApplyFailed")}: ${message}`);
        findById("hhTsOut" + id).prepend(`<div>${text}</div>`);
        if (!isSaved) setLocked(findById("hhTsApply" + id), false);
    });
}
