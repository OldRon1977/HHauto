// TeamSelectionPopup.ts -- The "Team optimization" popup on the edit-team
// page: the team selection rubrics, and the team's gear.
//
// Six rubrics in three groups, kept visibly apart because they answer
// different questions:
//
//   This week, by stats and blessings -- no opponents. For the hours after
//     the weekly blessing change, when the league has not switched yet.
//   This week, against the league opponents -- the league snapshot, every
//     opponent weighed by the fights still open against him (0-3).
//   Next week, by stats and blessings -- the coming blessings on today's
//     girls.
//
// Each group comes twice: the best team now, and the "possibly best" one --
// every girl projected to full development (level 750, every grade).
// The calculation is features/team/calculateRubric.ts, its progress and result
// become text in rubricText.ts, "Why not ...?" is whyNot.ts and whyNotText.ts;
// this file holds the frame and the buttons.
//
// Every rubric can be applied. It saves into the team slot whose edit page
// is open: players who keep more than one team set next week's or a
// development team in a slot of its own.
//
// The right-hand column holds Unequip All, Unequip & Unskill, Level-up team
// and Stuff Team. Unequip & Unskill takes the gear off and resets the skills
// of every girl in the game -- optional, the calculation does not need it.
// Unequip All and Stuff Team show the state they act on: the gear on the
// team, and whether the hexagons match the saved team (Level-up team and
// Stuff Team work on the hexagon girls, the league fights the saved team).
// Level-up team stands above Stuff Team because skills unlock by grade and
// level.
// Below them the Team gear block, for the hexagon girls: Best gear and
// Possibly best gear (each shows its plan before equipping), and Level-up
// gear, which levels the worn mythics. None of them depends on the saved
// team, so they ask nothing. Unequip All is not repeated there -- it stands
// right above, in the same popup.
//
// "Why not ...?" answers the question players ask of every proposal: under a
// result, a girl's name puts her on each position of the proposed team and
// shows the change in effective power, split into stats, elements and Tier 3;
// the league rubrics add the change in expected points. The hexagons, when
// they hold another team, get the same split against the proposal, and every
// proposed girl they do not hold shows the hexagon girl she replaces and what
// she brings over her. The split works on the effective power in every
// rubric: the fight simulation does not split by cause.
//
// What the buttons do is handed in (features/team/teamSelection.ts, which also
// puts the button that opens the popup on the page).
//
// Used by: Service/AutoLoopPageHandlers.ts

import { getTextForUI } from '../Helper/LanguageHelper';
import type { GetText } from '../core/feature/GetText';
import { gearPieces } from '../features/team/baseStats';
import { calculateRubric, type RubricResult } from '../features/team/calculateRubric';
import { acceptModelMiss } from '../features/team/pageModel';
import type { Rubric } from '../features/team/rubric';
import { readRawGirls } from '../features/team/rubricPool';
import { renderProgress, renderResult } from '../features/team/rubricText';
import { prepareSummary } from '../features/team/skillModel';
import type { TeamSelectionActions } from '../features/team/teamSelection';
import { teamKey } from '../features/team/teamModel';
import { answerWhyNot } from '../features/team/whyNot';
import { renderWhyNotAnswer } from '../features/team/whyNotText';
import { kickAutoLoop } from '../core/scheduler/autoLoopKick';
import { holdAutoLoop, releaseAutoLoopHold } from '../core/scheduler/autoLoopHold';
import { touchWorkPause } from '../Service/WorkPause';
import { getStoredValue, setStoredValue } from '../core/storage/storage';
import { HHStoredVarPrefixKey } from '../config/HHStoredVars';
import { TK } from '../config/StorageKeys';
import { fillHHPopUp } from '../Utils/HHPopup';
import { logHHAuto } from '../core/log/log';
import { getHHAjax } from '../game/ajax';
import { findById } from '../game/elementById';

interface PopupRubric extends Rubric {
    group: 'stats' | 'league' | 'next';
    titleKey: string;
    canApply: boolean;
}

const RUBRICS: PopupRubric[] = [
    { id: 'S1', group: 'stats',  titleKey: 'teamSelThisStats',          week: 'this', possible: false, scoring: 'effective', canApply: true },
    { id: 'S2', group: 'stats',  titleKey: 'teamSelThisStatsPossible',  week: 'this', possible: true,  scoring: 'effective', canApply: true },
    { id: 'L1', group: 'league', titleKey: 'teamSelThisLeague',         week: 'this', possible: false, scoring: 'opponents', canApply: true },
    { id: 'L2', group: 'league', titleKey: 'teamSelThisLeaguePossible', week: 'this', possible: true,  scoring: 'opponents', canApply: true },
    { id: 'N1', group: 'next',   titleKey: 'teamSelNextStats',          week: 'next', possible: false, scoring: 'effective', canApply: true },
    { id: 'N2', group: 'next',   titleKey: 'teamSelNextStatsPossible',  week: 'next', possible: true,  scoring: 'effective', canApply: true },
];

const getText: GetText = labelId => getTextForUI(labelId, 'elementText');

export class TeamSelectionPopup {

    private static actions: TeamSelectionActions | null = null;
    /** The last calculated result of each rubric, by its id. */
    private static results: Record<string, RubricResult> = {};
    private static busy = false;

    static open(actions: TeamSelectionActions): void {
        TeamSelectionPopup.actions = actions;
        TeamSelectionPopup.addStyles();
        fillHHPopUp('hhTeamSelectionPopup', getTextForUI('teamSelTitle', 'elementText'), TeamSelectionPopup.render());
        TeamSelectionPopup.bind();
        TeamSelectionPopup.refreshStatus();
    }

    // ---- Rendering -------------------------------------------------------

    private static stylesAdded = false;
    private static addStyles(): void {
        if (TeamSelectionPopup.stylesAdded) return;
        TeamSelectionPopup.stylesAdded = true;
        // The popup is white: the light greens and yellows of the dark team
        // panel are unreadable on it, so every state colour here is a dark one.
        // Sizes are the former ones plus 1pt; the font is the script's own
        // (IBM Plex Sans, set on the popup in HHAuto.template.js).
        GM_addStyle(
            '.hhTeamSelectionPopup #HHAutoPopupGlobalContent{max-width:900px;}'
            + '#hhTeamSel{display:grid;grid-template-columns:1fr 180px;gap:10px;font-size:calc(13px + 1pt);}'
            + '#hhTeamSel .tsGroups{display:flex;flex-direction:column;gap:10px;}'
            + '#hhTeamSel .tsGroup{border-left:6px solid;padding:4px 10px;background:rgba(0,0,0,0.03);display:flex;flex-direction:column;gap:6px;}'
            + '#hhTeamSel .tsGroup-stats{border-color:#4fa3e0;}'
            + '#hhTeamSel .tsGroup-league{border-color:#e0a14f;}'
            + '#hhTeamSel .tsGroup-next{border-color:#9b7fe0;}'
            + '#hhTeamSel .tsRubric + .tsRubric{border-top:1px dashed #999;padding-top:6px;}'
            + '#hhTeamSel .tsRow{display:flex;align-items:center;gap:6px;}'
            + '#hhTeamSel .tsHead{font-weight:bold;font-size:calc(13px + 1pt);flex:1;}'
            + '#hhTeamSel .tsRow .myButton{padding:3px 10px;font-size:calc(12px + 1pt);}'
            + '#hhTeamSel .tsSub{color:#555;font-size:calc(11px + 1pt);}'
            + '#hhTeamSel .tsTraits{display:inline-block;margin:0 0 2px 1.2em;}'
            + '#hhTeamSel .tsOut{font-size:calc(12px + 1pt);line-height:1.45;}'
            + '#hhTeamSel .tsGood{color:#1b6e2a;} #hhTeamSel .tsBad{color:#b3261e;} #hhTeamSel .tsWarn{color:#9a5a00;}'
            + '#hhTeamSel .tsSide{display:flex;flex-direction:column;gap:14px;border-left:1px solid #999;padding-left:10px;}'
            + '#hhTeamSel .tsSide .myButton{display:block;text-align:center;padding:6px 4px;font-size:calc(13px + 1pt);}'
            + '#hhTeamSel .tsState{font-size:calc(11px + 1pt);color:#555;margin-top:3px;}'
            + '#hhTeamSel .tsGear{display:flex;flex-direction:column;gap:6px;border-top:1px solid #999;padding-top:8px;}'
            + '#hhTeamSel .tsGearHead{font-weight:bold;}'
            + '#hhTeamSel .myButton.tsDisabled{opacity:0.45;pointer-events:none;}'
            + '#hhTeamSel .tsInfo{display:inline-block;width:1.25em;height:1.25em;line-height:1.25em;border-radius:50%;'
            + 'background:#476e9e;color:#fff;text-align:center;font-weight:bold;font-style:italic;cursor:pointer;user-select:none;}'
            + '#hhTeamSel .tsInfoText{border-left:2px solid #476e9e;padding-left:6px;margin-top:2px;}'
            + '#hhTeamSel .tsWhy{display:flex;align-items:center;gap:6px;margin-top:6px;flex-wrap:wrap;}'
            + '#hhTeamSel .tsWhy input{flex:1;min-width:12em;font-size:calc(12px + 1pt);padding:2px 4px;}'
            + '#hhTeamSel .tsWhy .myButton{padding:3px 10px;font-size:calc(12px + 1pt);}'
            + '#hhTeamSel .tsWhyOut{font-size:calc(12px + 1pt);line-height:1.45;margin-top:4px;}'
        );
    }

    private static rubricHtml(r: PopupRubric): string {
        return `<div class="tsRubric">
            <div class="tsRow">
                <span class="tsHead">${getTextForUI(r.titleKey, 'elementText')}</span>
                <label class="myButton tsCalc" id="hhTsCalc${r.id}">${getTextForUI('teamSelCalculate', 'elementText')}</label>
                ${r.canApply ? `<label class="myButton tsDisabled" id="hhTsApply${r.id}">${getTextForUI('teamSelApply', 'elementText')}</label>` : ''}
            </div>
            <div class="tsOut" id="hhTsOut${r.id}"></div>
        </div>`;
    }

    private static render(): string {
        // The league rubrics simulate every candidate against every open
        // opponent on top of the game calculation -- a minute or more.
        // The "i" folds the reason open on click rather than as a tooltip:
        // tooltips can be switched off in the menu, and this one matters.
        const hint = (g: PopupRubric['group']) => g === 'league'
            ? `<div class="tsSub">${getTextForUI('teamSelSlowHint', 'elementText')}`
              + ` <span class="tsInfo" id="hhTsSlowInfoToggle" title="${getTextForUI('teamSelSlowInfo', 'elementText')}">i</span></div>`
              + `<div class="tsSub tsInfoText" id="hhTsSlowInfo" style="display:none">${getTextForUI('teamSelSlowInfo', 'elementText')}</div>`
            : '';
        const group = (g: PopupRubric['group']) => `<div class="tsGroup tsGroup-${g}">${hint(g)}${RUBRICS.filter(r => r.group === g).map(r => TeamSelectionPopup.rubricHtml(r)).join('')}</div>`;
        return `<div id="hhTeamSel">
            <div class="tsGroups">
                ${group('stats')}${group('league')}${group('next')}
            </div>
            <div class="tsSide">
                <div>
                    <label class="myButton" id="hhTsUnequip">${getTextForUI('UnequipAll', 'elementText')}</label>
                    <div class="tsState" id="hhTsGearState"></div>
                </div>
                <div>
                    <label class="myButton" id="hhTsPrepare" title="${getTextForUI('PrepareCalc', 'tooltip')}">${getTextForUI('PrepareCalc', 'elementText')}</label>
                    <div class="tsState" id="hhTsPrepState"></div>
                </div>
                <div>
                    <label class="myButton" id="hhTsLevelUp" title="${getTextForUI('LevelUpTeam', 'tooltip')}">${getTextForUI('LevelUpTeam', 'elementText')}</label>
                    <div class="tsState" id="hhTsLevelUpState"></div>
                </div>
                <div>
                    <label class="myButton" id="hhTsStuff">${getTextForUI('StuffTeam', 'elementText')}</label>
                    <div class="tsState" id="hhTsSavedState"></div>
                </div>
                <div class="tsGear">
                    <div class="tsGearHead">${getTextForUI('HHTeamGear', 'elementText')}</div>
                    <label class="myButton" id="hhTsBestGear" title="${getTextForUI('HHTeamGearBest', 'tooltip')}">${getTextForUI('HHTeamGearBest', 'elementText')}</label>
                    <label class="myButton" id="hhTsPossibleGear" title="${getTextForUI('HHTeamGearPossible', 'tooltip')}">${getTextForUI('HHTeamGearPossible', 'elementText')}</label>
                    <label class="myButton" id="hhTsLevelUpGear" title="${getTextForUI('HHGirlGearLevelUp', 'tooltip')}">${getTextForUI('HHGirlGearLevelUp', 'elementText')}</label>
                </div>
            </div>
        </div>`;
    }

    private static bind(): void {
        for (const r of RUBRICS) {
            $('#hhTsCalc' + r.id).on('click', () => { void TeamSelectionPopup.run(r); });
            if (r.canApply) $('#hhTsApply' + r.id).on('click', () => TeamSelectionPopup.apply(r));
        }
        $('#hhTsSlowInfoToggle').on('click', () => $('#hhTsSlowInfo').toggle());
        $('#hhTsUnequip').on('click', () => TeamSelectionPopup.actions?.unequipAll());
        $('#hhTsPrepare').on('click', () => TeamSelectionPopup.actions?.prepareCalc());
        // No question before the run (the player asked for none): the
        // tooltip says what it spends.
        $('#hhTsLevelUp').on('click', () => {
            const a = TeamSelectionPopup.actions;
            if (!a) return;
            if (!a.levelUpTeam()) $('#hhTsLevelUpState').html(getTextForUI('levelUpTeamNone', 'elementText'));
        });
        $('#hhTsStuff').on('click', () => {
            const a = TeamSelectionPopup.actions;
            if (!a) return;
            if (!TeamSelectionPopup.hexagonsMatchSaved() && !window.confirm(getTextForUI('teamSelStuffUnsaved', 'elementText'))) return;
            a.stuffTeam();
        });
        $('#hhTsBestGear').on('click', () => TeamSelectionPopup.actions?.bestGear());
        $('#hhTsPossibleGear').on('click', () => TeamSelectionPopup.actions?.possibleGear());
        $('#hhTsLevelUpGear').on('click', () => TeamSelectionPopup.actions?.levelUpGear());
    }

    private static hexagonsMatchSaved(): boolean {
        const a = TeamSelectionPopup.actions;
        if (!a) return false;
        const hex = a.getHexagonIds();
        const saved = a.getSavedIds();
        return hex.length > 0 && teamKey(hex) === teamKey(saved);
    }

    private static refreshStatus(): void {
        const a = TeamSelectionPopup.actions;
        if (!a) return;
        const raw = readRawGirls();
        const pieces = a.getHexagonIds().reduce((sum, id) => {
            const girl = raw.find(r => Number(r.id_girl) === id);
            return sum + (girl ? gearPieces(girl) : 0);
        }, 0);
        $('#hhTsGearState').html(getTextForUI('teamSelGearState', 'elementText').replace('{pieces}', String(pieces)));
        const prep = prepareSummary(raw);
        $('#hhTsPrepState').html(getTextForUI('prepareCalcState', 'elementText')
            .replace('{gear}', String(prep.withGear)).replace('{skills}', String(prep.withSkills)));
        $('#hhTsSavedState').html(TeamSelectionPopup.hexagonsMatchSaved()
            ? `<span class="tsGood">${getTextForUI('teamSelSaved', 'elementText')}</span>`
            : `<span class="tsWarn">${getTextForUI('teamSelUnsaved', 'elementText')}</span>`);
    }

    private static out(id: string, html: string): void {
        $('#hhTsOut' + id).html(html);
    }

    // ---- Rubrics ---------------------------------------------------------

    private static async run(r: PopupRubric): Promise<void> {
        if (TeamSelectionPopup.busy) return;
        if (!TeamSelectionPopup.actions) return;
        if (!getHHAjax()) { TeamSelectionPopup.out(r.id, `<span class="tsBad">${getTextForUI('teamSelNoAjax', 'elementText')}</span>`); return; }
        TeamSelectionPopup.busy = true;
        $('#hhTeamSel .tsCalc').addClass('tsDisabled');
        // Hold the auto-loop for the length of the calculation: a block that
        // navigates away takes the calculation with it, and one that sends its
        // own requests competes with the harem list and the calibration. A
        // reload in between is safe -- the boot path switches the loop back on.
        // Both: the flag stops new ticks, the hold keeps a tick that runs
        // anyway (already scheduled, or kicked by another module) from acting.
        const loopWasOn = getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) === 'true';
        if (loopWasOn) setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, 'false');
        holdAutoLoop('team selection');
        try {
            await TeamSelectionPopup.evaluate(r, TeamSelectionPopup.actions);
        } catch (err) {
            logHHAuto('Team selection ' + r.id + ' failed: ' + err);
            TeamSelectionPopup.out(r.id, `<span class="tsBad">${String(err)}</span>`);
        } finally {
            TeamSelectionPopup.busy = false;
            $('#hhTeamSel .tsCalc').removeClass('tsDisabled');
            releaseAutoLoopHold();
            // The work pause outlives the hold: the result has yet to be read
            // and applied, and a calculation of many minutes must not have
            // used up the pause's idle time by the time it ends.
            touchWorkPause('a calculation ended');
            if (loopWasOn) {
                setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, 'true');
                kickAutoLoop(Number(getStoredValue(HHStoredVarPrefixKey + TK.autoLoopTimeMili)) || 1000);
            }
        }
    }

    private static async evaluate(r: PopupRubric, actions: TeamSelectionActions): Promise<void> {
        const show = (cls: string, textKey: string) =>
            TeamSelectionPopup.out(r.id, `<span class="${cls}">${getTextForUI(textKey, 'elementText')}</span>`);
        const outcome = await calculateRubric(r, {
            onProgress: progress => TeamSelectionPopup.out(r.id, renderProgress(progress, getText)),
            readGearInventory: actions.readGearInventory,
        });
        switch (outcome.kind) {
            case 'noOpponents': show('tsWarn', 'teamSelNoSnapshot'); return;
            case 'noModel': show('tsBad', 'teamSelMeasureFailed'); return;
            case 'noBlessings': show('tsBad', 'teamSelNoBlessings'); return;
            case 'noCandidates': show('tsBad', 'teamSelNoCandidates'); return;
            case 'modelMiss': TeamSelectionPopup.askToGoOn(r, outcome.miss); return;
            case 'calculated':
                TeamSelectionPopup.results[r.id] = outcome.result;
                TeamSelectionPopup.out(r.id, renderResult(r, outcome.result, actions.getHexagonIds(), getText));
                TeamSelectionPopup.bindWhyNot(r);
                if (r.canApply) $('#hhTsApply' + r.id).removeClass('tsDisabled');
        }
    }

    private static askToGoOn(r: PopupRubric, miss: number): void {
        TeamSelectionPopup.out(r.id, `<div class="tsWarn">${getTextForUI('teamSelModelWarn', 'elementText').replace('{miss}', (miss * 100).toFixed(1))}</div>`
            + `<label class="myButton" id="hhTsGoOn${r.id}">${getTextForUI('teamSelModelGoOn', 'elementText')}</label>`);
        $('#hhTsGoOn' + r.id).on('click', () => {
            acceptModelMiss();
            void TeamSelectionPopup.run(r);
        });
    }

    // ---- Why not ...? ----------------------------------------------------

    private static bindWhyNot(r: PopupRubric): void {
        const go = () => { void TeamSelectionPopup.explainWhyNot(r); };
        findById('hhTsWhyGo' + r.id).on('click', go);
        findById('hhTsWhyIn' + r.id).on('keydown', (e: JQuery.KeyDownEvent) => { if (e.key === 'Enter') go(); });
    }

    private static async explainWhyNot(r: PopupRubric): Promise<void> {
        const result = TeamSelectionPopup.results[r.id];
        if (!result || TeamSelectionPopup.busy) return;
        const name = String(findById('hhTsWhyIn' + r.id).val() ?? '').trim();
        if (!name) return;
        const show = (html: string) => findById('hhTsWhyOut' + r.id).html(html);
        TeamSelectionPopup.busy = true;
        try {
            const answer = await answerWhyNot(result, name, () => { show(getText('teamSelWhySimulating')); });
            show(renderWhyNotAnswer(answer, result.girls, getText));
        } finally {
            TeamSelectionPopup.busy = false;
        }
    }

    // ---- Apply -----------------------------------------------------------

    private static apply(r: PopupRubric): void {
        const a = TeamSelectionPopup.actions;
        const res = TeamSelectionPopup.results[r.id];
        if (!a || !res || !r.canApply) return;
        $('#hhTsApply' + r.id).addClass('tsDisabled');
        a.saveTeam(res.best.ids, (ok, message) => {
            const html = ok
                ? `<span class="tsGood">${getTextForUI('teamSelApplied', 'elementText')}</span>`
                : `<span class="tsBad">${getTextForUI('teamSelApplyFailed', 'elementText')}: ${message}</span>`;
            $('#hhTsOut' + r.id).prepend(`<div>${html}</div>`);
            if (!ok) $('#hhTsApply' + r.id).removeClass('tsDisabled');
        });
    }
}
