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
// The calculation is features/team/calculateRubric.ts; this file shows its
// progress and its outcome.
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
import { traitLine } from '../features/team/traits';
import { gearPieces } from '../features/team/baseStats';
import { calculateRubric, HexagonComparison, OpponentSummary, RubricResult } from '../features/team/calculateRubric';
import type { TieBreakResult } from '../features/team/gearTieBreak';
import { SAME_SCORE, sumCaracs } from '../features/team/girlRating';
import { acceptModelMiss } from '../features/team/pageModel';
import type { Rubric, RubricProgress } from '../features/team/rubric';
import { Forecast, readRawGirls } from '../features/team/rubricPool';
import { prepareSummary } from '../features/team/skillModel';
import { GirlData, indexGirls, pickGirls } from '../features/team/teamGirl';
import type { TeamSelectionActions } from '../features/team/teamSelection';
import { PowerBreakdown, teamKey } from '../features/team/teamModel';
import { kickAutoLoop } from '../core/scheduler/autoLoopKick';
import { holdAutoLoop, releaseAutoLoopHold } from '../core/scheduler/autoLoopHold';
import { touchWorkPause } from '../Service/WorkPause';
import { getStoredValue, setStoredValue } from '../core/storage/storage';
import { HHStoredVarPrefixKey } from '../config/HHStoredVars';
import { TK } from '../config/StorageKeys';
import { fillHHPopUp } from '../Utils/HHPopup';
import { logHHAuto } from '../core/log/log';
import { getHHAjax } from '../game/ajax';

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
            onProgress: progress => TeamSelectionPopup.out(r.id, TeamSelectionPopup.progressText(progress)),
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
                TeamSelectionPopup.out(r.id, TeamSelectionPopup.describe(r, outcome.result));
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

    // ---- Output ----------------------------------------------------------

    private static progressText(progress: RubricProgress): string {
        switch (progress.step) {
            case 'readingHarem':
                return getTextForUI('teamSelReadingHarem', 'elementText').replace('{page}', String(progress.page));
            case 'readingGear':
                return getTextForUI('teamSelReadingGear', 'elementText');
            default:
                return getTextForUI(progress.step === 'measuring' ? 'teamSelMeasuring' : 'teamSelSimulating', 'elementText')
                    .replace('{done}', String(progress.done)).replace('{total}', String(progress.total));
        }
    }

    private static opponentsText(summary: OpponentSummary): string {
        return getTextForUI('teamSelSnapshot', 'elementText')
            .replace('{fights}', String(summary.openFights))
            .replace('{opponents}', String(summary.opponents))
            .replace('{minutes}', String(summary.ageMinutes));
    }

    private static forecastText({ conditions, unresolved, startsInSec }: Forecast): string {
        const list = conditions.map(c => `${c.text} +${c.percent} %`).join(', ') || '--';
        const h = Math.floor(startsInSec / 3600);
        const when = startsInSec > 0 ? ' &middot; ' + getTextForUI('teamSelChangeIn', 'elementText').replace('{d}', String(Math.floor(h / 24))).replace('{h}', String(h % 24)) : '';
        const miss = unresolved.length > 0 ? ` &middot; <span class="tsWarn">${getTextForUI('teamSelUnresolved', 'elementText')}: ${unresolved.join(', ')}</span>` : '';
        return list + when + miss;
    }

    private static describeTie(tie: TieBreakResult, girls: GirlData[]): string {
        const name = (id: number) => girls.find(g => g.id_girl === id)?.name ?? String(id);
        const swaps = tie.swaps.map(s => `${s.position + 1}. ${name(s.from)} &rarr; ${name(s.to)}`).join(', ');
        return `<div class="tsGood">${getTextForUI('teamSelGearTie', 'elementText')
            .replace('{before}', String(tie.before.matches)).replace('{after}', String(tie.after.matches))
            .replace('{swaps}', swaps)}</div>`;
    }

    private static describe(r: PopupRubric, result: RubricResult): string {
        const { best, hexagonScore, comparison, girls } = result;
        const hex = new Set(TeamSelectionPopup.actions!.getHexagonIds());
        const reasons = comparison ? TeamSelectionPopup.replacementReasons(comparison, girls) : new Map<number, string>();
        const traitLabels = {
            eyes: getTextForUI('teamSelTraitEyes', 'elementText'),
            hair: getTextForUI('teamSelTraitHair', 'elementText'),
        };
        const names = pickGirls(indexGirls(girls), best.ids).map((g, i) => {
            const label = `${i === 0 ? '&#9733; ' : ''}${g.name} <span class="tsSub">(${g.element}, ${g.rarity})</span>`;
            const traits = traitLine(g, traitLabels);
            const traitsHtml = traits ? `<br/><span class="tsSub tsTraits">${traits}</span>` : '';
            const reason = reasons.get(g.id_girl);
            const reasonLine = reason ? `<br/><span class="tsSub tsTraits">${reason}</span>` : '';
            return (hex.has(g.id_girl) ? label : `<b class="tsGood">${label}</b>`) + traitsHtml + reasonLine;
        }).join('<br/>');
        const caracs = `${getTextForUI('teamSelDamage', 'elementText')} ${Math.round(best.caracs.damage).toLocaleString()} &middot; `
            + `${getTextForUI('teamSelEgo', 'elementText')} ${Math.round(best.caracs.ego).toLocaleString()} &middot; `
            + `${getTextForUI('teamSelDefense', 'elementText')} ${Math.round(best.caracs.defense).toLocaleString()}`;
        const headline = best.winChance !== null
            ? getTextForUI('teamSelPoints', 'elementText').replace('{points}', best.score.toFixed(0)).replace('{win}', `${(best.winChance * 100).toFixed(1)} %`)
            : getTextForUI('teamSelEff', 'elementText').replace('{eff}', best.score.toExponential(3));
        // The tie-break line names swaps against the calculation's own pick.
        // When the hexagons already hold the proposed girls, those swaps are
        // done, and the line would ask for them again.
        const otherGirls = teamKey(best.ids) !== teamKey([...hex]);
        const tieLine = result.tie && otherGirls ? TeamSelectionPopup.describeTie(result.tie, girls) : '';
        let delta = '';
        if (hexagonScore && hexagonScore.score > 0) {
            const gain = best.score / hexagonScore.score - 1;
            // As strong as the hexagons but other girls: only the gear
            // tie-break makes that, and then applying it is worth something.
            // The bar is the one of the reasons under the girls (SAME_SCORE),
            // so the headline never says "no better" above a girl shown as
            // stronger.
            delta = gain > SAME_SCORE
                ? ` <span class="tsGood">(${TeamSelectionPopup.pct(gain)} ${getTextForUI('teamSelVsCurrent', 'elementText')})</span>`
                : tieLine
                    ? ` <span class="tsGood">(${getTextForUI('teamSelSameMoreResonance', 'elementText')})</span>`
                    : ` <span class="tsSub">(${getTextForUI('teamSelIsCurrent', 'elementText')})</span>`;
        }
        const info = [
            result.opponents ? TeamSelectionPopup.opponentsText(result.opponents) : '',
            result.forecast ? TeamSelectionPopup.forecastText(result.forecast) : '',
        ].filter(text => text).join(' &middot; ');
        const infoLine = info ? `<div class="tsSub">${info}</div>` : '';
        // The hexagons against the proposal, split by cause: the question a
        // player with a hand-built team asks first.
        const hexLine = comparison
            ? `<div class="tsSub">${TeamSelectionPopup.breakdownText('teamSelHexBreakdown', comparison.breakdown)}</div>` : '';
        // Every rubric scores the girls without today's gear and skills; next
        // week and full development also change their blessings or level.
        const model = r.week === 'next' || r.possible ? ` ${getTextForUI('teamSelModelNote', 'elementText')}` : '';
        const note = `<div class="tsSub">${getTextForUI('teamSelSkillNote', 'elementText')}${model}</div>`;
        return `${infoLine}<div>${headline}${delta}</div>${hexLine}<div class="tsSub">${caracs} &middot; ${result.candidateCount} ${getTextForUI('teamSelCandidates', 'elementText')}</div>${note}${tieLine}<div>${names}</div>`
            + TeamSelectionPopup.whyNotHtml(r.id, result);
    }

    // ---- Why not ...? ----------------------------------------------------

    private static pct(x: number): string {
        // Within SAME_SCORE the sign is float noise, not a direction
        // ("-0.00 %" read as "worse"). Above it a real difference shows, with
        // four decimals while two would round it to 0.00 -- measured, a
        // proposed girl 0.004 % stronger read "0.00 %", as if for no reason.
        if (Math.abs(x) <= SAME_SCORE) return '0.00 %';
        const digits = Math.abs(x) < 0.0001 ? 4 : 2;
        return `${x >= 0 ? '+' : ''}${(x * 100).toFixed(digits)} %`;
    }

    /**
     * Why each proposed girl the hexagons do not hold is in: the hexagon girl
     * she replaces, and what she brings over her, split by cause. A girl of
     * the same strength says so -- she is the gear tie-break's.
     */
    private static replacementReasons({ replacements }: HexagonComparison, girls: GirlData[]): Map<number, string> {
        const nameOf = (id: number) => girls.find(g => g.id_girl === id)?.name ?? String(id);
        return new Map(replacements.map(({ inId, outId, gain }) => {
            const text = Math.abs(gain.total) <= SAME_SCORE
                ? getTextForUI('teamSelReplacesEqual', 'elementText')
                : TeamSelectionPopup.breakdownText('teamSelReplaces', gain);
            return [inId, text.replace('{girl}', nameOf(outId))];
        }));
    }

    private static breakdownText(key: string, b: PowerBreakdown): string {
        return getTextForUI(key, 'elementText')
            .replace('{total}', TeamSelectionPopup.pct(b.total))
            .replace('{stats}', TeamSelectionPopup.pct(b.stats))
            .replace('{elements}', TeamSelectionPopup.pct(b.elements))
            .replace('{tier3}', TeamSelectionPopup.pct(b.tier3));
    }

    private static escape(text: string): string {
        return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    /** Name field, its suggestions (the girls the rubric weighs) and the answer. */
    private static whyNotHtml(id: string, { girls, eligible, best }: RubricResult): string {
        const names = [...new Set(girls.filter(g => eligible.has(g.id_girl) && !best.ids.includes(g.id_girl)).map(g => g.name))]
            .sort((a, b) => a.localeCompare(b));
        return `<div class="tsWhy">
                <input type="text" id="hhTsWhyIn${id}" list="hhTsWhyList${id}" placeholder="${TeamSelectionPopup.escape(getTextForUI('teamSelWhyPlaceholder', 'elementText'))}">
                <datalist id="hhTsWhyList${id}">${names.map(n => `<option value="${TeamSelectionPopup.escape(n)}"></option>`).join('')}</datalist>
                <label class="myButton" id="hhTsWhyGo${id}">${getTextForUI('teamSelWhyButton', 'elementText')}</label>
            </div>
            <div class="tsWhyOut" id="hhTsWhyOut${id}"></div>`;
    }

    private static bindWhyNot(r: PopupRubric): void {
        const go = () => { void TeamSelectionPopup.explainWhyNot(r); };
        $('#hhTsWhyGo' + r.id).on('click', go);
        $('#hhTsWhyIn' + r.id).on('keydown', (e: JQuery.KeyDownEvent) => { if (e.key === 'Enter') go(); });
    }

    private static findGirl(girls: GirlData[], name: string): GirlData | undefined {
        const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const wanted = norm(name);
        return girls.find(g => g.name === name.trim()) ?? girls.find(g => norm(g.name) === wanted);
    }

    /**
     * The asked girl on every position of the rubric's team: the change in
     * effective power and its causes, and in the league rubrics the change in
     * expected points as well.
     */
    private static async explainWhyNot(r: PopupRubric): Promise<void> {
        const ctx = TeamSelectionPopup.results[r.id];
        if (!ctx || TeamSelectionPopup.busy) return;
        const outId = '#hhTsWhyOut' + r.id;
        const name = String($('#hhTsWhyIn' + r.id).val() ?? '').trim();
        if (!name) return;
        const girl = TeamSelectionPopup.findGirl(ctx.girls, name);
        const show = (html: string) => $(outId).html(html);
        if (!girl) { show(`<span class="tsWarn">${getTextForUI('teamSelWhyUnknown', 'elementText').replace('{name}', TeamSelectionPopup.escape(name))}</span>`); return; }
        if (!ctx.eligible.has(girl.id_girl)) { show(`<span class="tsWarn">${getTextForUI('teamSelWhyRarity', 'elementText').replace('{name}', girl.name)}</span>`); return; }
        if (ctx.best.ids.includes(girl.id_girl)) { show(getTextForUI('teamSelWhyInTeam', 'elementText').replace('{name}', girl.name)); return; }

        const league = r.scoring === 'opponents';
        if (league) show(getTextForUI('teamSelWhySimulating', 'elementText'));
        TeamSelectionPopup.busy = true;
        try {
            const nameOf = (id: number) => ctx.girls.find(g => g.id_girl === id)?.name ?? String(id);
            const rows: { pos: number; b: PowerBreakdown; points: number | null }[] = [];
            for (let pos = 0; pos < ctx.best.ids.length; pos++) {
                if (pos === 0 && !ctx.leaders.has(girl.id_girl)) continue;
                const team = [...ctx.best.ids];
                team[pos] = girl.id_girl;
                const b = ctx.scorer.compareTeams(ctx.best.ids, team);
                const points = league ? (await ctx.scorer.scoreTeam(team)).score - ctx.best.score : null;
                rows.push({ pos, b, points });
            }
            const rank = (x: typeof rows[number]) => x.points ?? x.b.total;
            const top = rows.reduce((a, b) => (rank(b) > rank(a) ? b : a), rows[0]);
            const head = getTextForUI('teamSelWhyHead', 'elementText')
                .replace('{name}', girl.name).replace('{element}', girl.element).replace('{rarity}', girl.rarity)
                .replace('{stats}', Math.round(sumCaracs(girl)).toLocaleString());
            const lines = rows.map(x => {
                const text = TeamSelectionPopup.breakdownText('teamSelWhyRow', x.b).replace('{girl}', nameOf(ctx.best.ids[x.pos]));
                const points = x.points === null ? '' : ' &middot; ' + getTextForUI('teamSelWhyPoints', 'elementText')
                    .replace('{points}', `${x.points >= 0 ? '+' : ''}${x.points.toFixed(1)}`);
                const line = text + points;
                return x === top ? `<b>${line}</b>` : line;
            });
            const leaderNote = ctx.leaders.has(girl.id_girl) ? '' : `<div class="tsSub">${getTextForUI('teamSelWhyNoLeader', 'elementText')}</div>`;
            show(`<div>${head}</div>${lines.join('<br/>')}${leaderNote}`);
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
