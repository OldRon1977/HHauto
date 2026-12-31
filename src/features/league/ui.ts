// ui.ts -- what the script shows for the league: the chances on the fight
// buttons, the buttons above the opponent list, the status row.

import { nowMs } from "../../core/clock";
import type { GetText } from "../../core/feature/defineFeature";
import { POWER_CALC_IMAGES } from "../../core/images";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { NumberHelper } from "../../core/NumberHelper";
import { randomPause } from "../../core/randomPause";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { getHHVars } from "../../game/gameVars";
import { getHero, HeroHelper } from "../../game/HeroHelper";
import {
    addBeforeChangeTeam, addChangeTeamLink, addHeaderRow, findBeatenRows, findFightButtonOf, findFightButtons, findHeadColumns,
    findHeaderRow, findOpponentLinks, findOpponentList, findVisibleRows, hasChangeTeamLink, hasScoreIconOfScript,
    isRatedByAnotherScript, readRowNumber, scrollListToTop,
} from "../../game/leaguePage";
import type { FighterData } from "../../game/types/FighterTypes";
import type { KKLeagueOpponent } from "../../game/types/KKLeagueOpponent";
import type { BDSMSimu } from "../../mechanics/BDSMSimu";
import { renderEnergyRow } from "../../mechanics/energyRow";
import { compareScores } from "./decide";
import type { OpponentList, Score } from "./decide";
import { countAvailableFights, isBoosterMissing, readOpponentList, saveOpponentList, simulateOpponent } from "./read";
import {
    beatenHidden, leagueEnabled, listPowerCalcEnabled, runThreshold, storedOpponents, threshold,
} from "./state";

export function renderStatusRow(getText: GetText): string {
    if (ConfigHelper.getHHScriptVars("isEnabledLeagues", false) !== true || !leagueEnabled.read()) return "";

    return renderEnergyRow({
        titleId: "autoLeaguesTitle",
        energy: "challenge",
        timer: "nextLeaguesTime",
        threshold: threshold.read(),
        runThreshold: runThreshold.read(),
        isBoosterMissing: isBoosterMissing(),
    }, getText);
}

// Once per page load, also when a run ends early.
let isShown = false;

/** Adds the chances and the buttons to the opponent list. */
export function showOpponentTools(getText: GetText, getTooltip: GetText): void {
    if (isShown) return;
    isShown = true;
    try {
        addBeatenButton(getText, getTooltip);
        addTeamButton();
        if (listPowerCalcEnabled.read()) showChances(getText, getTooltip);
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const errName = err instanceof Error ? err.name : 'Error';
        logHHAuto(`Error module Sim League: ${errName}, ${message}`);
    }
    addStyles();
}

function showChances(getText: GetText, getTooltip: GetText): void {
    const hasFightButtons = findFightButtons().length > 0;
    // getHero() stays for its side effect: it kicks the auto-loop when
    // shared.Hero is missing, i.e. when the page is not ready yet.
    getHero();

    const opponents = getHHVars("opponents_list") as KKLeagueOpponent[] | undefined;
    if (!opponents) {
        logHHAuto('ERROR: Can\'t find opponent list');
        return;
    }
    const heroFighter = opponents.find((el) => String(el.player.id_fighter) === String(HeroHelper.getPlayerId()))!.player;
    const opponentsToSimulate = opponents.filter((opponent) =>
        countAvailableFights(opponent) > 0 && !isRatedByAnotherScript(opponent.player.id_fighter));
    // Before the buttons: the first opponent is done when this call returns,
    // and "Sort by score" is only added once there is a score.
    if (hasFightButtons) void simulateList(heroFighter, opponentsToSimulate);

    addRefreshButton(getText, getTooltip);
    addSortButton(getText, getTooltip);
}

// The simulation started last. "Refresh" can start one while another goes on,
// which would write its old list over the new one.
let currentSimulation = 0;

async function simulateList(heroFighter: FighterData, opponents: KKLeagueOpponent[]): Promise<void> {
    const simulation = ++currentSimulation;
    if (debugEnabled.read()) logHHAuto('Simulating league opponents, remaining to simulate: ' + opponents.length);

    const list = readOpponentList();
    let newlySimulated = 0;

    for (let index = 0; index < opponents.length; index++) {
        const opponent = opponents[index];
        if (debugEnabled.read()) logHHAuto(`Simulating opponent ${index + 1}/${opponents.length} - id: ${opponent.player.id_fighter}, nickname: ${opponent.nickname}`);
        let simu = findStoredSimu(list, opponent);
        if (!simu) {
            try {
                simu = simulateOpponent(heroFighter, opponent);
            } catch (error) {
                // One opponent the simulation cannot handle must not cost the
                // rest of the list. This loop runs inside an async function
                // that nobody awaits, so an escaping error is an unhandled
                // rejection: it stops the loop where it stands and never
                // reaches the try/catch in showOpponentTools.
                const message = error instanceof Error ? error.message : String(error);
                logHHAuto(`Simulation failed for one opponent, skipping it: ${message}`);
                continue;
            }
            storeOpponent(list, opponent, simu);
            newlySimulated++;
        }

        showChanceOnButton(opponent.player.id_fighter, simu);
        await randomPause(10, 30); // Allow browser to render
        if (simulation !== currentSimulation) return;
    }

    if (newlySimulated > 0) {
        logHHAuto(`Saved opponent list for later (${newlySimulated} newly simulated).`);
    }
}

function findStoredSimu(list: OpponentList, opponent: KKLeagueOpponent): BDSMSimu | undefined {
    try {
        return list.opponentsList.find((el) => String(el.opponent_id) === String(opponent.player.id_fighter))?.simu;
    } catch (error) {
        logHHAuto("Error when getting oppo " + opponent.player.id_fighter + "from storage");
        if (debugEnabled.read()) logHHAuto(error);
        return undefined;
    }
}

function storeOpponent(list: OpponentList, opponent: KKLeagueOpponent, simu: BDSMSimu): void {
    list.opponentsList.push({
        opponent_id: opponent.player.id_fighter,
        nickname: opponent.nickname,
        power: opponent.power,
        simuPoints: Number(NumberHelper.nRounding(simu.expectedValue, 1, -1)),
        simu,
    });
    // Saved after every opponent, not once after the last: the loop yields
    // between opponents and a navigation can end it anywhere, and a list saved
    // only at the end was lost whole (measured before the memo: 37 of 110
    // opponents computed, nothing stored). The expiry is stamped here, at write
    // time -- stamped when the list was loaded, it could run out before the
    // list was ever written.
    list.expirationDate = nowMs() + Number(ConfigHelper.getHHScriptVars("LeagueListExpirationSecs")) * 1000;
    saveOpponentList(list);
}

function showChanceOnButton(opponentId: number, simu: BDSMSimu): void {
    const button = findFightButtonOf(opponentId);
    if (button.length <= 0 || hasScoreIconOfScript(button)) return;

    const percentage = NumberHelper.nRounding(100 * simu.win, 2, -1);
    const points = NumberHelper.nRounding(simu.expectedValue, 1, -1);
    const pointText = `${percentage}% (${points})` +
        `<span style="margin:0;display:none;" id="HHPowerCalcScore">${percentage}</span>
        <span style="margin:0;display:none;" id="HHPowerCalcPoints">${points}</span>`;
    button.html(`<div class="matchRatingNew ${simu.scoreClass}"><img class="powerLevelScouter" src=${POWER_CALC_IMAGES[simu.scoreClass]}>${pointText}</div>`);
}

function addTeamButton(): void {
    if (hasChangeTeamLink()) return;
    addChangeTeamLink();
    GM_addStyle('#leagues .league_content .league_buttons {'
        + 'max-width: none;}'
    );
    GM_addStyle('#leagues .league_content .league_buttons .league_buttons_block {'
        + 'width: auto;}'
    );
}

function addRefreshButton(getText: GetText, getTooltip: GetText): void {
    if (findById("HHListUpdate").length <= 0) {
        // Not above the list: there the info box unfolds over it.
        addBeforeChangeTeam('<div style="width:100px;" id="HHListButtons"><div style="position: relative;" class="tooltipHH" id="HHListUpdate"></div></div>');
    }
    if (findById("RefreshOppoList").length > 0) return;

    findById("HHListUpdate").html('').append('<span class="tooltipHHtext">' + getTooltip("RefreshOppoList") + '</span><label style="width:100%;" class="myButton" id="RefreshOppoList">' + getText("RefreshOppoList") + '</label>');
    findById("RefreshOppoList").on("click", () => {
        findOpponentLinks().html('Go'); // TODO translate
        storedOpponents.clear();
        showChances(getText, getTooltip);
    });
}

function readScore(row: HTMLElement): Score {
    return {
        chance: readRowNumber(row, "HHPowerCalcScore"),
        points: readRowNumber(row, "HHPowerCalcPoints"),
    };
}

function addSortButton(getText: GetText, getTooltip: GetText): void {
    const list = findOpponentList();
    if (findById("sortPowerCalc").length > 0 || list.find('.matchRatingNew').length <= 0) return;

    findById("HHListButtons").append('<div style="position: relative;" class="tooltipHH"><span class="tooltipHHtext">' + getTooltip("sortPowerCalc") + '</span><label style="width:100%;" class="myButton" id="sortPowerCalc">' + getText("sortPowerCalc") + '</label></div>');
    findById("sortPowerCalc").on("click", () => {
        const rows = findVisibleRows(list);
        rows.sort((a, b) => compareScores(readScore(a), readScore(b)));
        for (const row of rows) {
            $(row).detach();
            list.append(row);
        }
        scrollListToTop();
    });
}

function setBeatenDisplay(display: "none" | ""): void {
    for (const row of findBeatenRows()) row.style.display = display;
}

/** Hides or shows the opponents against whom no fight is open. */
function addBeatenButton(getText: GetText, getTooltip: GetText): void {
    // The first two are the buttons of the HH OCD script.
    if (["beaten_opponents", "league_filter", "HideBeatenOppo"].some((id) => findById(id).length > 0)) return;

    if (findHeaderRow().length === 0) {
        addHeaderRow();
        GM_addStyle('.leagues_middle_header_script {'
            + 'display: flow-root;'
            + 'margin-top: 4px;}'
        );
    }
    findHeaderRow().append('<div style="position: absolute;left: 190px;top: 14px;width:100px;"  class="tooltipHH"><span class="tooltipHHtext">' + getTooltip("HideBeatenOppo") + '</span><label style="width:100%;" class="myButton" id="HideBeatenOppo">' + getText("HideBeatenOppo") + '</label></div>');

    let isHidden = beatenHidden.read() === 1;
    const showLabel = () => findById("HideBeatenOppo").html(getText(isHidden ? "display" : "HideBeatenOppo"));
    if (isHidden) setBeatenDisplay("none");
    showLabel();

    findById("HideBeatenOppo").on('click', () => {
        isHidden = !isHidden;
        setBeatenDisplay(isHidden ? "none" : "");
        beatenHidden.write(isHidden ? 1 : 0);
        showLabel();
    });

    // The game draws the list anew when it sorts it.
    for (const column of findHeadColumns()) {
        column.addEventListener('click', () => {
            if (isHidden) setBeatenDisplay("none");
        });
    }
}

function addStyles(): void {
    GM_addStyle('#leagues .league_content .league_table .data-list .data-row .data-column[column="can_fight"] {'
        + 'min-width: 8.5rem;}'
    );

    GM_addStyle('@media only screen and (min-width: 1026px) {'
        + '.matchRatingNew {'
        + 'display: flex;'
        + 'flex-wrap: nowrap;'
        + 'align-items: center;'
        + 'justify-content: center;'
        + 'text-shadow: 1px 1px 0 #000, -1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000; '
        + 'line-height: 17px; '
        + 'max-width: 65px; '
        + 'font-size: 12px;}}'
    );

    GM_addStyle('@media only screen and (max-width: 1025px) {'
        + '.matchRatingNew {'
        + 'width: auto;'
        + 'display: flex;'
        + 'flex-wrap: nowrap;'
        + 'align-items: center;'
        + 'justify-content: center;'
        + 'text-shadow: 1px 1px 0 #000, -1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000; '
        + 'line-height: 17px; '
        + 'max-width: 65px; '
        + 'font-size: 12px;}}'
    );

    GM_addStyle('.plus {'
        + 'color: #66CD00;}'
    );

    GM_addStyle('.minus {'
        + 'color: #FF2F2F;}'
    );

    GM_addStyle('.close {'
        + 'color: #FFA500;}'
    );

    GM_addStyle('.powerLevelScouter {'
        + 'width: 25px;}'
    );
    GM_addStyle('#leagues .league_content .league_table .data-list .data-row .data-column[column="nickname"].clubmate .nickname { color: #00CC00 }');
}
