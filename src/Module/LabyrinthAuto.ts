// LabyrinthAuto.ts -- Auto-battle logic for the labyrinth dungeon.
//
// Handles the automated fighting within labyrinth floors: selects difficulty
// levels, initiates fights against enemies, processes battle results, and
// manages relic selection after completing rooms. Works in tandem with
// Labyrinth.ts which handles the higher-level floor navigation.
//
// After LABY_DRAW_LIMIT fights in a row that change nothing (a draw), the
// labyrinth pauses for LABY_DRAW_PAUSE_SECONDS and releases the pipeline;
// the reasoning is in features/labyrinth/draws.ts (#1904).
//
// The team editor and the choice on the board and of the relic are in
// features/labyrinth.
//
// Used by: Pipeline.config.ts (the labyrinth block)
//
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { ConfigHelper } from "../game/ConfigHelper";
import { RewardHelper } from "../Helper/RewardHelper";
import { getStoredValue, setStoredValue } from "../core/storage/storage";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { sleep } from "../core/sleep";
import { waitFor } from "../mechanics/waitFor";
import { setTimer } from "../core/timers/timers";
import { queryStringGetParam } from "../game/UrlHelper";
import { getPage } from "../game/PageHelper";
import { readGirlSquad } from "../game/pageData";
import { AJAX_IDLE_TIMEOUT_MS, waitForGameAnswer } from "../game/ajaxTracker";
import { gotoPage } from "../game/PageNavigationService";
import { getTextForUI } from "../Helper/LanguageHelper";
import {
    logHHAuto
} from "../core/log/log";
import { Labyrinth } from "./Labyrinth";
import { showChoice } from "../features/labyrinth/board";
import {
    countDraws,
    EMPTY_LABY_DRAW_STATE,
    LABY_DRAW_LIMIT,
    LABY_DRAW_PAUSE_SECONDS,
    LabyFightSnapshot,
} from "../features/labyrinth/draws";
import { claimRelic } from "../features/labyrinth/relics";
import { editorReload, LABY_DIFFICULTY } from "../features/labyrinth/state";
import { fillTeam } from "../features/labyrinth/teamEditor";
import { validateTeam } from "../features/labyrinth/validateTeam";
import { isRelicChoiceOpen, readFloorNumber } from "../game/labyrinthPage";
import { countHaremGirls, countTeamGirls } from "../game/labyrinthTeamPage";

export class LabyrinthAuto {
    static EASY: string = LABY_DIFFICULTY.EASY;
    static NORMAL: string = LABY_DIFFICULTY.NORMAL;
    static HARD: string = LABY_DIFFICULTY.HARD;
    static LABYRINTH_SELECTOR: string[] = ['easy', 'normal', 'hard'];
    debugEnabled: boolean;

    constructor() {
        this.debugEnabled = getStoredValue(HHStoredVarPrefixKey + TK.Debug) === 'true';
    }

    async run(depth: number = 0): Promise<boolean> {
        // run() recurses (reward-popup loops, edit-team retry). A degenerate
        // DOM (popup never closes / team never reaches 7) could recurse
        // without bound. Cap the depth so a pathological tick backs off
        // instead of overflowing the stack.
        if (depth > 10) {
            logHHAuto('Labyrinth: max recursion depth reached this tick, backing off.');
            setTimer('nextLabyrinthTime', randomInterval(60, 120));
            return false;
        }
        const page = getPage();
        if (page === ConfigHelper.getHHScriptVars("pagesIDLabyrinthEntrance")) {
            const difficultyButton = $('.difficulty-button:not([disabled])');
            if (difficultyButton.length === 1) {
                logHHAuto(`On Labyrinth entrance page, only one difficulty available, ${difficultyButton.text().trim()}, select it.`);
                difficultyButton.trigger('click');
                await sleep(randomInterval(200, 400));
                $('#labyrinth_confirm_difficulty button.blue_button_L').trigger('click');
                await sleep(randomInterval(2000, 4000));
                return true;
            } else {
                const chooseDifficulty = getStoredValue(HHStoredVarPrefixKey + SK.autoLabyDifficultyIndex) || LabyrinthAuto.EASY;
                const difficultyToSelect = LabyrinthAuto.LABYRINTH_SELECTOR[parseInt(chooseDifficulty)];
                const buttonToSelect = $(`.difficulty-button.difficulty-${difficultyToSelect}:not([disabled])`);

                if (buttonToSelect.length === 1) {
                    logHHAuto(`On Labyrinth entrance page, selecting ${difficultyToSelect} difficulty.`);
                    buttonToSelect.trigger('click');
                    await sleep(randomInterval(200, 400));
                    $('#labyrinth_confirm_difficulty button.blue_button_L').trigger('click');
                    await sleep(randomInterval(2000, 4000));
                    return true;
                } else {
                    logHHAuto(`On Labyrinth entrance page, ${difficultyToSelect} difficulty not available, manual selection needed.`);
                }
            }

            setTimer('nextLabyrinthTime', randomInterval(600, 700));
            return false;
        }
        else if (page === ConfigHelper.getHHScriptVars("pagesIDLabyrinthPoolSelect")) {
            logHHAuto("On Labyrinthpool select.");
            $('button.blue_button_L[rel="labyrinth_auto_assign"]').trigger('click');
            await sleep(randomInterval(200, 400));
            $('button.blue_button_L[rel="labyrinth_team_confirmation"]').trigger('click');
            return true;
        }
        else if (page === ConfigHelper.getHHScriptVars("pagesIDLabyrinth")) {
            logHHAuto("On Labyrinth page.");
            // Back on the labyrinth: the team editor let us through.
            editorReload.clear();
            await sleep(randomInterval(500, 800));
            if (this.closeRewards()) {
                if (this.debugEnabled) logHHAuto('Some rewards popup closed');
            }

            if ($('.cleared-labyrinth-container:visible').length > 0) {
                logHHAuto("Labyrinth ended.");
                setTimer('nextLabyrinthTime', Labyrinth.getResetTime() + randomInterval(7200, 8000));
                return false;
            }

            if (isRelicChoiceOpen()) {
                /* Reward to be selected */
                await claimRelic();
            }
            await sleep(randomInterval(500, 800));
            if ($('.labChosen').length <= 0) {
                showChoice();
                await sleep(randomInterval(200, 400));
                if ($('.labChosen').length <= 0) {
                    logHHAuto("Issue to find labyrinth next step button, retry in 60secs.");
                    setTimer('nextLabyrinthTime', randomInterval(60, 70));
                    return true;
                }
            }

            const autoLabySweep = getStoredValue(HHStoredVarPrefixKey + SK.autoLabySweep) === "true";
            const sweepFloorButton = $('#sweeping-floor:not([disabled])');
            const sweeping = autoLabySweep && sweepFloorButton.length > 0;
            if (!sweeping && LabyrinthAuto.pauseAfterRepeatedDraws()) return false;

            setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
            if (this.debugEnabled) logHHAuto("setting autoloop to false");

            if (sweeping) {
                logHHAuto("Auto laby sweep enabled, triggering sweep.");
                sweepFloorButton.trigger('click');
                // The preview popup opens with the answer to
                // preview_sweep_laby_floor, the reward popup with the answer to
                // sweep_laby_floor. Measured with the server answering after
                // 3 s: the confirm was looked for after a fixed 1-1.5 s, the
                // preview opened later and stayed open with autoLoop off.
                const confirmButton = await waitFor(() => {
                    const button = $("#labyrinth_sweeping_preview_popup #popup_confirm.blue_button_L:visible");
                    return button.length > 0 ? button : null;
                }, AJAX_IDLE_TIMEOUT_MS);
                if (!confirmButton) {
                    logHHAuto("Sweep preview did not open, retry in 60secs.");
                    setTimer('nextLabyrinthTime', randomInterval(60, 70));
                    setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "true");
                    return true;
                }
                if (this.debugEnabled) logHHAuto("Confirm sweep.");
                await sleep(randomInterval(300, 600));
                confirmButton.trigger('click');
                await waitForGameAnswer();
                if (this.debugEnabled) logHHAuto("Close seep reward popup.");
                const popupOpened = await waitFor(() => this.closeRewards(), AJAX_IDLE_TIMEOUT_MS, 300);
                if (popupOpened) {
                    await sleep(randomInterval(800, 1300));
                    return this.run(depth + 1);
                }
            }else {
                $('.labChosen').trigger('click');
                await sleep(randomInterval(500, 800));
                // Close reward popup or wait until it opens
                for (let i = 0; i < 3; i++) {
                    const popupOpened = this.closeRewards();
                    await sleep(randomInterval(800, 1300));
                    if (popupOpened) return this.run(depth + 1);
                }
            }
            return true;
        }
        else if (page === ConfigHelper.getHHScriptVars("pagesIDLabyrinthPreBattle")) {
            logHHAuto("On labyrinth-pre-battle page.");
            if (countTeamGirls() === 7) {
                const templeID = queryStringGetParam(window.location.search, 'id_opponent');
                logHHAuto("Go and fight labyrinth :" + templeID);
                const labyrinthBattleButton = $("#pre-battle .buttons-container .blue_button_L");
                if (labyrinthBattleButton.length > 0) {
                    setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
                    logHHAuto("setting autoloop to false");
                    LabyrinthAuto.markFightLaunched();
                    labyrinthBattleButton[0].click();
                }
                else {
                    logHHAuto("Issue to find labyrinth battle button retry in 60secs.");
                    setTimer('nextLabyrinthTime', randomInterval(60, 70));
                }
            } else if (countTeamGirls() < 7) {
                logHHAuto("Not enough girls, Edit team.");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam"));
            } else {
                logHHAuto("Error in parsing, disable laby.");
                setStoredValue(HHStoredVarPrefixKey + SK.autoLabyrinth, "false");
            }
            return true;
        }
        else if (page === ConfigHelper.getHHScriptVars("pagesIDEditLabyrinthTeam")) {
            logHHAuto("Fill team.");
            const numberOfGirlsRemaining = countHaremGirls();
            logHHAuto(`Number of girls remaining: ${numberOfGirlsRemaining}`);
            if (numberOfGirlsRemaining >= 7) {
                await fillTeam(
                    (labelId) => getTextForUI(labelId, "elementText"),
                    (labelId) => getTextForUI(labelId, "tooltip"));

                if (countTeamGirls() === 7) {
                    return validateTeam();
                } else {
                    if (this.debugEnabled) logHHAuto('Not enough girl selected, retry...');
                    return this.run(depth + 1);
                }
            } else {
                logHHAuto('Not enough girl to continue. Stopping');
                setTimer('nextLabyrinthTime', randomInterval(5 * 60 * 60, 7 * 60 * 60));
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                return true;
            }
        }
        else {
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDLabyrinth"));
            return true;
        }
    }

    // ------------------------------------------------------ repeated draws

    /** The opponent the green arrow marks, as the labyrinth page shows it; null if the mark is not on an opponent. */
    static readChosenFight(): LabyFightSnapshot | null {
        const hex = $('.labChosen').first().closest('.hex-container');
        const clickable = $('.clickable-hex', hex).first();
        const hexType = clickable.attr('hex_type') || '';
        if (hex.length === 0 || hexType.indexOf('opponent_') < 0) return null;
        const row = hex.closest('.row-hex-container').attr('id') || '';
        const squad = readGirlSquad() || [];
        return {
            target: `${readFloorNumber()}/${row}/${clickable.attr('hex_id') || ''}`,
            power: Number($('.opponent-power .opponent-power-text', hex).attr('data-power')) || 0,
            squadEgo: squad.reduce((sum, girl) => sum + (Number(girl.remaining_ego_percent) || 0), 0),
        };
    }

    /**
     * Counts the draws against the opponent about to be fought (#1904) and,
     * after LABY_DRAW_LIMIT of them in a row, sets the labyrinth timer to
     * LABY_DRAW_PAUSE_SECONDS. True means paused: the caller releases the
     * pipeline instead of fighting.
     */
    static pauseAfterRepeatedDraws(): boolean {
        const state = Labyrinth.readDrawState();
        const next = LabyrinthAuto.readChosenFight();
        if (next === null) {
            if (state.last !== null || state.draws > 0) {
                Labyrinth.saveDrawState({ ...EMPTY_LABY_DRAW_STATE, pausedUntil: state.pausedUntil });
            }
            return false;
        }
        const draws = countDraws(state, next);
        if (draws >= LABY_DRAW_LIMIT) {
            logHHAuto(`Labyrinth: ${draws} fights in a row against ${next.target} changed nothing (draw), pausing ${LABY_DRAW_PAUSE_SECONDS / 60} minutes.`);
            setTimer('nextLabyrinthTime', LABY_DRAW_PAUSE_SECONDS);
            Labyrinth.saveDrawState({ ...EMPTY_LABY_DRAW_STATE, pausedUntil: nowMs() + LABY_DRAW_PAUSE_SECONDS * 1000 });
            return true;
        }
        if (draws > 0) logHHAuto(`Labyrinth: draw ${draws}/${LABY_DRAW_LIMIT} against ${next.target}.`);
        Labyrinth.saveDrawState({ last: next, fought: false, draws, pausedUntil: state.pausedUntil });
        return false;
    }

    /** The script pressed the fight button: the next pick compares against this fight. */
    static markFightLaunched(): void {
        const state = Labyrinth.readDrawState();
        if (state.last !== null) Labyrinth.saveDrawState({ ...state, fought: true });
    }

    closeRewards(): boolean{
        // Issue #1716: the relic-choice popup reuses the #labyrinth_reward_popup
        // id and its claim buttons carry blue_button_L, so closeRewardPopupIfAny
        // would click the leftmost claim button (claiming the wrong relic) before
        // claimRelic runs. Skip closing it while a relic choice is pending; the
        // relic picker (claimRelic) owns that popup and closes it after the
        // correct card has been claimed.
        const isRelicChoice = $('#labyrinth_reward_popup .relic-container .claim-relic-btn').length > 0;
        return RewardHelper.closeRewardPopupIfAny() // laby coin
            || (isRelicChoice ? false : RewardHelper.closeRewardPopupIfAny(true, 'labyrinth_reward_popup')) //sweep floor (relic choice handled by claimRelic)
            || RewardHelper.closeRewardPopupIfAny(true, 'confirmation_popup') // no girl to heal
            || RewardHelper.closeRewardPopupIfAny(true, 'heal_girl_labyrinth_popup')
    }
}