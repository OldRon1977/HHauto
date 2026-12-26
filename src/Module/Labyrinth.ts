// Labyrinth.ts -- the labyrinth team, the timer row, the reset time and the
// stored count of draws.
//
// The fights are in LabyrinthAuto.ts, the choice on the board and of the relic
// in features/labyrinth.
//
// Used by: Module/LabyrinthAuto.ts, Service/AutoLoopPageHandlers.ts, Service/InfoService.ts, Service/Pipeline.config.ts
//
import { ConfigHelper } from "../game/ConfigHelper";
import { hhMenuSelect } from "../Helper/HHMenuHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { convertTimeToInt } from "../game/timerText";
import { getTimeLeft } from "../mechanics/timeLeft";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { sleep } from "../core/sleep";
import { getSecondsLeft } from "../core/timers/timers";
import { pInfoRow } from "../core/pInfoRow";
import { logHHAuto } from "../core/log/log";
import { safeJsonParse } from "../core/json";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { LabyDrawState, parseLabyDrawState } from "../features/labyrinth/draws";

export class Labyrinth {
    static HAREM_SELECTED_GIRLS = '.harem-panel-girls .harem-girl-container.selected'; // in my squad
    static BUILD_BUTTON_ID = 'hhAutoLabyTeam';

    static isEnabled(){
        return ConfigHelper.getHHScriptVars("isEnabledLabyrinth",false); // more than 14 girls
    }

    static getPinfo() {
        const title = getTextForUI("autoLabyrinthTitle", "elementText");
        const timeLeft = getTimeLeft('nextLabyrinthTime');
        if (!Labyrinth.isPausedForDraws()) return pInfoRow(title, timeLeft);
        // Yellow, not the red of the blockers: the rest of the script carries on.
        return pInfoRow(title, `${timeLeft} (${getTextForUI("autoLabyrinthDrawPause", "elementText")})`,
            { style: 'color:yellow!important;' });
    }

    /** Draws in a row against one opponent and the pause they caused (#1904, LabyrinthAuto). */
    static readDrawState(): LabyDrawState {
        return parseLabyDrawState(getStoredJSON<unknown>(HHStoredVarPrefixKey + TK.labyrinthDraws, null));
    }

    static saveDrawState(state: LabyDrawState): void {
        setStoredValue(HHStoredVarPrefixKey + TK.labyrinthDraws, JSON.stringify(state));
    }

    /** True while the labyrinth timer runs out a pause that draws caused. */
    static isPausedForDraws(): boolean {
        return Labyrinth.readDrawState().pausedUntil > nowMs() && getSecondsLeft('nextLabyrinthTime') > 0;
    }

    static getRemainingNumberOfGirl(): number {
        return $('.harem-panel-girls .harem-girl-container').length;
    }

    static moduleBuildTeam():void{
        const customTeamBuilder = getStoredValue(HHStoredVarPrefixKey + SK.autoLabyCustomTeamBuilder) === "true";
        if (customTeamBuilder && $(`.${Labyrinth.BUILD_BUTTON_ID}`).length === 0) {
            const divButtons = $('<div style="position:absolute;left:-55px;top:-310px;width:150%;display:flex;gap:4px;z-index:1"></div>');


            const options = '<option value="1">Tank</option><option value="2">Mage</option><option value="3">Attack</option>';
            ['Back', 'Mid', 'Front'].forEach((value) => {
                const select = hhMenuSelect('autoLabyrinthBuild' + value, '', options);
                divButtons.append(select);
            });

            ['Team'/*, 'Tank', 'Mage', 'Attack'*/].forEach((value) => {
                const button = $(`<button id="${Labyrinth.BUILD_BUTTON_ID + value}" class="blue_button_L ${Labyrinth.BUILD_BUTTON_ID}" style="padding: 5px;flex-grow: 1;"></button>`);
                button.text(getTextForUI("autoLabyrinthBuild" + value, "elementText"));
                button.on('click', Labyrinth._buildTeam);
                divButtons.append(button);
            });
            

            $('#edit-team-page .boss-bang-panel').append(divButtons);
            ['Front', 'Mid', 'Back'].forEach((value, index) => {
                $('#autoLabyrinthBuild' + value).val((index + 1)+ '').trigger('change');
            });

            GM_registerMenuCommand(getTextForUI("autoLabyrinthBuildTeam", "elementText"), Labyrinth._buildTeam);
        }
    }

    static async _removeLowPowerGirls(){
        const lowPowerGirls = Labyrinth.getLowPowerTeamMember();
        if (lowPowerGirls.length > 0) {
            try {
                const freeGirls = Labyrinth.getHaremGirl(0, true, lowPowerGirls.length);

                for (let i = 0; i < lowPowerGirls.length; i++) {
                    lowPowerGirls[i].trigger('click');
                    await sleep(randomInterval(400, 700));
                    freeGirls[i].trigger('click');
                    await sleep(randomInterval(400, 700));
                }
            } catch {
                logHHAuto('Error during changing low power girls');
            }
        }
    }

    static async _buildTeam() {
        // Girl position
        //   1
        // 6   2
        //   0
        // 5   3
        //   4

        setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
        logHHAuto("setting autoloop to false");

        $(`.${Labyrinth.BUILD_BUTTON_ID}`).attr('disabled','disabled');
        // Fill any empty slots via the game's auto-fill first, then optimize
        // positions below; class swaps alone cannot guarantee a full team.
        if ($(Labyrinth.HAREM_SELECTED_GIRLS).length < 7) {
            $('#auto-fill-team:not([disabled])').trigger('click');
            await sleep(randomInterval(200, 500));
        }


        const girlClassFront = Number($('#autoLabyrinthBuildFront').val());
        const frontGirls = Labyrinth.getHaremGirl(girlClassFront);
        let frontGirlIndex = 0;
        if (frontGirls.length >= 1) await Labyrinth._selectGirl(2, frontGirls[frontGirlIndex++]);
        if (frontGirls.length >= 2) await Labyrinth._selectGirl(3, frontGirls[frontGirlIndex++]);

        const girlClassMid = Number($('#autoLabyrinthBuildMid').val());
        const midGirls = Labyrinth.getHaremGirl(girlClassMid, false, 5);
        let midGirlIndex = girlClassMid === girlClassFront ? frontGirlIndex : 0;
        if (midGirls.length >= (midGirlIndex + 1)) await Labyrinth._selectGirl(1, midGirls[midGirlIndex++]);
        if (midGirls.length >= (midGirlIndex + 1)) await Labyrinth._selectGirl(0, midGirls[midGirlIndex++]);
        if (midGirls.length >= (midGirlIndex + 1)) await Labyrinth._selectGirl(4, midGirls[midGirlIndex++]);

        const girlClassBack = Number($('#autoLabyrinthBuildBack').val());
        const backGirls = Labyrinth.getHaremGirl(girlClassBack, false, 7);
        let backGirlIndex = girlClassBack === girlClassMid ? midGirlIndex : girlClassBack === girlClassFront ? frontGirlIndex : 0;
        if (backGirls.length >= (backGirlIndex + 1)) await Labyrinth._selectGirl(5, backGirls[backGirlIndex++]);
        if (backGirls.length >= (backGirlIndex + 1)) await Labyrinth._selectGirl(6, backGirls[backGirlIndex++]);

        $(`.${Labyrinth.BUILD_BUTTON_ID}`).removeAttr('disabled');

        setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "true");
        logHHAuto("setting autoloop to true");
    }

    static isSelectedGirl(girlId: string, position = 0) {
        if (position > 0) {
            return $(`.player-panel .team-hexagon .team-member-container[data-girl-id="${girlId}"][data-team-member-position="${position}"]`).length > 0;
        } else {
            return $(`.player-panel .team-hexagon .team-member-container[data-girl-id="${girlId}"]`).length > 0;
        }
    }

    static async _selectGirl(girlPosition: number, girlToBeSelected: JQuery<HTMLElement>) {
        const girl = $('.team-hexagon .team-member-container.selectable[data-team-member-position="' + girlPosition + '"]');
        if (girl.attr('data-girl-id') !== girlToBeSelected.attr('id_girl')) {
            girl.trigger('click');
            await sleep(randomInterval(400, 700));
            girlToBeSelected.trigger('click');
            await sleep(randomInterval(400, 700));
        }
    }

    static async _buildTwoGirlsRow(posOne: number, posTwo: number, girlOne: JQuery<HTMLElement>, girlTwo: JQuery<HTMLElement>){
        const girlOneId = girlOne.attr('id_girl');
        if (!Labyrinth.isSelectedGirl(girlOneId as string)) {
            await Labyrinth._selectGirl(posOne, girlOne);
            await Labyrinth._selectGirl(posTwo, girlTwo);
        } else if (Labyrinth.isSelectedGirl(girlOneId as string, posOne)) {
            await Labyrinth._selectGirl(posTwo, girlTwo);
        } else if (Labyrinth.isSelectedGirl(girlOneId as string, posTwo)) {
            await Labyrinth._selectGirl(posOne, girlTwo);
        }
    }

    static getHaremGirl(girlClass: number = 0, excludeSelected = false, numberOfGirls: number = 2): JQuery<HTMLElement>[] {
        const haremGirlSelector = '.harem-panel-girls .harem-girl-container' + (excludeSelected ? ':not(.selected)' : '');
        const hardCoreGirls = [];

        const girls = $(haremGirlSelector);
        for (let i = 0; i < girls.length && hardCoreGirls.length <= numberOfGirls; i++) {
            const tooltipData = $('.girl_img', $(girls[i])).attr(<string>ConfigHelper.getHHScriptVars('girlToolTipData')) || '';
            if (tooltipData === '') {
                logHHAuto('ERROR, no girl information found');
                continue;
            }
            const obj = safeJsonParse<any>(tooltipData, null);
            if (obj === null) {
                logHHAuto('ERROR, failed to parse girl information');
                continue;
            }
            const remainingEgo = Number($('.ego-bar-container span', $(girls[i])).text().replace('%', ''))
            if ((girlClass === 0 || obj.class === girlClass) && remainingEgo > 50) {
                hardCoreGirls.push($(girls[i]));
            }
        }
        return hardCoreGirls;
    }

    static getLowPowerTeamMember(): JQuery<HTMLElement>[] {
        const teamGirlSelector = '.team-hexagon .team-member-container';
        const lowPowerGirls = [];

        const haremGirls = $(Labyrinth.HAREM_SELECTED_GIRLS);
        for (let i = 0; i < haremGirls.length; i++) {
            const id_girl = $(haremGirls[i]).attr('id_girl');

            const remainingEgo = Number($('.ego-bar-container span', $(haremGirls[i])).text().replace('%', ''))
            if (remainingEgo > 0 && remainingEgo < 30) {
                logHHAuto(`Adding low power girl ${id_girl}`);
                lowPowerGirls.push($(teamGirlSelector + '[data-girl-id="' + id_girl + '"]'));
            }
        }
        return lowPowerGirls;
    }

    static getResetTime() {
        const timerRequest = `.cleared-labyrinth-container:visible .labyrinth-timer span[rel=expires]`;

        if ($(timerRequest).length > 0) {
            const labyrinthTimer = Number(convertTimeToInt($(timerRequest).text()));
            return labyrinthTimer;
        }
        logHHAuto('ERROR: can\'t get labyrinth reset time, default to maxCollectionDelay');
        return ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
    }
}