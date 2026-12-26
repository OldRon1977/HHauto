// HaremGirl.ts -- the run of the harem tools on the page of a girl, its message
// there, and the menu with which the player starts it. What the run does with
// the girl is in features/girlPage.
//
// Used by: TeamModule.ts and AutoLoopPageHandlers.ts
//
import { ConfigHelper } from "../../game/ConfigHelper";
import { HeroHelper } from "../../game/HeroHelper";
import { getTextForUI } from "../../Helper/LanguageHelper";
import { NumberHelper } from "../../core/NumberHelper";
import { getStoredValue, setStoredValue, getStoredJSON } from "../../core/storage/storage";
import { nowMs } from "../../core/clock";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { clickTab, readAvailableScrolls } from "../../game/girlPage";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import { readGemsAmount, readGirlOnPage } from "../../game/pageData";
import { displayHHPopUp, fillHHPopUp, maskHHPopUp } from "../../Utils/HHPopup";
import { logHHAuto } from "../../core/log/log";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { HHAuto_inputPattern } from "../../config/InputPattern";
import { SK, TK } from "../../config/StorageKeys";
import { KKHaremGirl } from "../../game/types/KKHaremGirl";
import type { TeamData } from "../../mechanics/TeamData";
import {
    endHaremToolRun, markToolAction, toolAction, toolGirlIds, toolGoesToEnd, toolLevelLimit, toolMode,
    toolMoneyAtStart, toolPaysLastGrade, toolTeam,
} from "../../mechanics/haremToolRun";
import { girlPage } from "../../features/girlPage/feature";


export class HaremGirl {
    static AFFECTION_TYPE='affection';
    static EXPERIENCE_TYPE='experience';
    static EQUIPMENT_TYPE ='equipment';
    static SKILLS_TYPE ='skills';
    /** Level-up team: every grade and every level the girl can still take. */
    static LEVEL_UP_TYPE = 'levelup';
    static SCROLLS_NEED_5 = {
        'mythic_6': 31,
        'legendary_5': 27,
        'legendary_3': 19,
        'epic_5': 25,
        'epic_3': 18,
        'rare_5': 21,
        'rare_3': 16,
        'common_5': 19,
        'common_3': 15,
        'common_1': 9
    }
    static SCROLLS_NEED_4 = {
        'mythic_6': 26,
        'legendary_5': 23,
        'legendary_3': 19,
        'epic_5': 22,
        'epic_3': 18,
        'rare_5': 19,
        'rare_3': 16,
        'common_5': 18,
        'common_3': 15,
        'common_1': 9
    }

    static getCurrentGirl(): KKHaremGirl {
        // Only called on harem pages where the game defines window.girl.
        return readGirlOnPage()!;
    }

    static async giveHaremGirlItem(haremItem:string){
        const selectedGirl = HaremGirl.getCurrentGirl();
        await girlPage.openTab(haremItem);
        const userHaremGirlLimit = Math.min(Number((<HTMLInputElement>document.getElementById("menuExpLevel")).value), 750);

        if((Number(selectedGirl.level) + 50) <= Number(userHaremGirlLimit)) {
            HaremGirl.HaremDisplayGirlPopup(haremItem, selectedGirl.name + ' ' + selectedGirl.Xp.cur + "xp, level " + selectedGirl.level + "/" + userHaremGirlLimit, (1) * 5);

            toolAction.write(haremItem);
            toolMode.write('girl');
            toolLevelLimit.write(userHaremGirlLimit);
            markToolAction();

            if((Number(selectedGirl.level) + 50) >= Number(userHaremGirlLimit)) {
                await girlPage.maxOut(haremItem, selectedGirl);
                HaremGirl.HaremClearGirlPopup();
            }
            else {
                setTimeout(function() {
                    girlPage.raiseToNextAwakening(haremItem, selectedGirl);
                }, randomInterval(500,1000));
            }
        } else{
            if(Number(selectedGirl.level) >= Number(userHaremGirlLimit))
                logHHAuto("Girl already above target, ignoring action");
            else
                logHHAuto("Girl and max out will be above target, ignoring action");
        }
    }

    static addGirlMenu(){
        const girlMenuButtonId = 'girlMenu';
        if($('#'+girlMenuButtonId).length > 0) return;

        var createMenuButton = function(menuId: string, disabled=false){
            return '<div class="tooltipHH">'
            +    '<span class="tooltipHHtext">'+getTextForUI(menuId,"tooltip")+'</span>'
            +    '<label style="font-size: initial;" class="myButton" '+(disabled?'disabled="disabled"':'')+' id="'+menuId+'Button">'+getTextForUI(menuId,"elementText")
            +'</label></div>';
        }
        
        const girlMenuButton = '<div style="position: absolute;left: 425px;top: 0px; font-size: small; z-index:30;" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("girlMenu","tooltip")+'</span><label class="myButton" id="'+girlMenuButtonId+'">+</label></div>';
        var openGirlMenu = function(){
            const selectedGirl = HaremGirl.getCurrentGirl();
            const canGiftGirl = selectedGirl.nb_grades > selectedGirl.graded;

            const menuIDXp = "haremGirlGiveXP";
            const menuIDMaxGifts = "haremGirlGiveMaxGifts";
            const menuIDUpgradeMax = "haremGirlUpgradeMax";
            const menuIDMaxSkill = "haremGirlMaxSkill";

            const menuIDXpButton = createMenuButton(menuIDXp);
            const menuIDMaxGiftsButton = createMenuButton(menuIDMaxGifts, !canGiftGirl);
            const menuIDUpgradeMaxButton = createMenuButton(menuIDUpgradeMax, !canGiftGirl);
            const imgPath = ConfigHelper.getHHScriptVars("baseImgPath");
            const menuIDSkillButton = createMenuButton(menuIDMaxSkill);

            
            const girlMenu = '<div style="padding:50px; display:flex;flex-direction:column">'
            +    '<div class="optionsBoxWithTitle">'
            +       '<div class="optionsBoxTitle"><img class="iconImg" src="'+imgPath+'/design/ic_books_gray.svg"><span class="optionsBoxTitle">'+getTextForUI("experience","elementText")+'</span></div>'
            +       '<div class="optionsBox">'
            +         '<div style="padding:10px">'+menuIDXpButton+'</div>'
            +       '</div>'
            +    '</div>'
            +    '<div class="optionsBoxWithTitle">'
            +       '<div class="optionsBoxTitle"><img class="iconImg" src="'+imgPath+'/design/ic_gifts_gray.svg"><span class="optionsBoxTitle">'+getTextForUI("affection","elementText")+'</span></div>'
            +       '<div class="optionsBox">'
            +         '<div style="padding:10px">'+menuIDMaxGiftsButton+'</div>'
            +         '<div style="padding:10px">'+menuIDUpgradeMaxButton+'</div>'
            +       '</div>'
            +    '</div>'
            +    '<div class="optionsBoxWithTitle">'
            +       '<div class="optionsBoxTitle"><span class="optionsBoxTitle">' + getTextForUI("skills", "elementText") + '</span></div>'
            +       '<div class="optionsBox">'
            +         '<div style="padding:10px">' + menuIDSkillButton + '</div>'
            +       '</div>'
            +    '</div>'
            fillHHPopUp("GirlMenu",getTextForUI("girlMenu","elementText"), girlMenu);
            $('#'+menuIDXp+'Button').on("click", function()
            {
                maskHHPopUp();
                clickTab(HaremGirl.EXPERIENCE_TYPE);
                HaremGirl.displayExpMenu(HaremGirl.EXPERIENCE_TYPE);
            });

            if(canGiftGirl) {
                const fillGirlGifts = (payLast = false) => {
                    maskHHPopUp();
                    toolAction.write(HaremGirl.AFFECTION_TYPE);
                    toolMode.write('girl');
                    toolGoesToEnd.write(true);
                    markToolAction();
                    if (payLast) toolPaysLastGrade.write(true);
                    setTimeout(girlPage.fillAffection, randomInterval(500,800));
                }
                $('#'+menuIDMaxGifts+'Button').on("click",  () => {
                    fillGirlGifts(false);
                });
                $('#'+menuIDUpgradeMax+'Button').on("click", () => {
                    fillGirlGifts(true);
                });
            }

            $('#' + menuIDMaxSkill + 'Button').on("click", async () => {
                maskHHPopUp();
                await girlPage.openTab(HaremGirl.SKILLS_TYPE);
                girlPage.upgradeSkills();
            });
        };
        $('#girl-leveler-tabs').append(girlMenuButton);

        GM_registerMenuCommand(getTextForUI('girlMenu',"elementText"), openGirlMenu);
        $('#'+girlMenuButtonId).on("click", openGirlMenu);
    }
   


    static displayExpMenu(haremItem = HaremGirl.EXPERIENCE_TYPE){
        const selectedGirl = HaremGirl.getCurrentGirl();

        const menuID = "menuExp";
        const menuExpContent = '<div style="width:600px;justify-content: space-between;align-items: flex-start;"class="HHMenuRow">'
        +   '<div id="menuExp-moveLeft"></div>'
        +   '<div style="padding:10px; display:flex;flex-direction:column;">'
        +    '<p style="min-height:10vh;" id="menuExpText"></p>'
        +    '<div class="HHMenuRow">'
        +     '<p>'+getTextForUI("menuExpLevel","elementText")+'</p>'
        +     '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuExpLevel","tooltip")+'</span><input id="menuExpLevel" style="width:50px;height:20px" required pattern="'+HHAuto_inputPattern.menuExpLevel+'" type="text" value="'+HeroHelper.getLevel()+'"></div>'
        +    '</div>'
        +    '<input id="menuExpMode" type="hidden" value="">'
        +    '<div style="padding:10px;justify-content:center" class="HHMenuRow">'
        +     '<div id="menuExpHide">'
        +      '<div class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuExpButton","tooltip")+'</span><label style="width:80px" class="myButton" id="menuExpButton">'+getTextForUI("menuExpButton","elementText")+'</label></div>'
        +     '</div>'
        +    '</div>'
        +   '</div>'
        +   '<div id="menuExp-moveRight"></div>'
        +  '</div>';

        fillHHPopUp(menuID,getTextForUI("menuExp","elementText"),menuExpContent);
        displayHHPopUp();
        $("#menuExpText").html(selectedGirl.name+" "+selectedGirl.Xp.cur+"xp, level "+selectedGirl.level+"<br>"+getTextForUI("menuExpInfo","elementText")+"<br>");
        (<HTMLInputElement>document.getElementById("menuExpMode")).value = haremItem;

        var KeyUpExp = function(evt: any)
        {
            if (evt.key === 'Enter')
            {
                maskHHPopUp();
                HaremGirl.giveHaremGirlItem((<HTMLInputElement>document.getElementById("menuExpMode")).value);
            }
        }

        document.removeEventListener('keyup', KeyUpExp, false);
        document.addEventListener('keyup', KeyUpExp, false);

        $("#menuExpButton").on("click", function()
        {
            maskHHPopUp();
            HaremGirl.giveHaremGirlItem(haremItem);
        });
    }

    static canAwakeGirl(): boolean {
        try {
            const girl = HaremGirl.getCurrentGirl();
            const numberOfGem = readGemsAmount()?.[girl.element]?.amount ?? 0;
            return numberOfGem >= girl.awakening_costs;
        } catch {
            logHHAuto("ERROR can't compute canAwakeGirl");
            return false;
        }
    }
    
    static moduleHaremGirl()
    {
        try {
            const canAwakeGirl = HaremGirl.canAwakeGirl();
            const girl: KKHaremGirl = HaremGirl.getCurrentGirl();
            const numberOfGem = readGemsAmount()?.[girl.element]?.amount ?? 0;
            logHHAuto("Current level : " + girl.level + ', max level without gems : ' + girl.level_cap);
            logHHAuto("Number of gem needed in next awakening : " + girl.awakening_costs +" / Gem in stock : " + numberOfGem);
            logHHAuto("Girl grade : " + girl.graded + '/' + girl.nb_grades);

            const menuIDXp = "haremGirlGiveXP";

            var giveHaremXp = function() {HaremGirl.displayExpMenu(HaremGirl.EXPERIENCE_TYPE);};

            if(canAwakeGirl)
                GM_registerMenuCommand(getTextForUI(menuIDXp,"elementText"), giveHaremXp);

            if (getStoredValue(HHStoredVarPrefixKey + SK.showHaremTools) === "true") {
                HaremGirl.addGirlMenu();
            }

        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            const errName = err instanceof Error ? err.name : 'Error';
            logHHAuto(`ERROR: Can't add menu girl: ${errName}, ${message}`);
            console.error(message);
        }
    }

    static async run(): Promise<boolean> {
        try {
            const haremItem = toolAction.read();
            const haremGirlMode = toolMode.read();
            const haremGirlEnd = toolGoesToEnd.read() === true;
            const haremGirlLimit = toolLevelLimit.read();
            const moneyOnStart = toolMoneyAtStart.read();
            const haremGirlSpent = moneyOnStart > 0 ? moneyOnStart - HeroHelper.getMoney() : 0;

            const girl: KKHaremGirl = HaremGirl.getCurrentGirl();

            if (!haremItem) {
                // No action to be peformed
                return false;
            }
            logHHAuto("run HaremGirl: " + girl.name + ' (' + girl.id_girl + '), level ' + girl.level + ', rarity: ' + girl.rarity);
            setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
            logHHAuto("setting autoloop to false as action to be performed on girl");
            logHHAuto("Action to be performed (mode: " + haremGirlMode + ") : give " + haremItem);

            if (haremGirlMode === 'girl')
            {
                if (haremItem === HaremGirl.EXPERIENCE_TYPE && haremGirlLimit && (Number(girl.level) + 50) <= Number(haremGirlLimit)) {
                    logHHAuto("haremGirlLimit: " + haremGirlLimit);
                    await girlPage.openTab(haremItem);
                    HaremGirl.HaremDisplayGirlPopup(haremItem, girl.name + ' ' + girl.Xp.cur + "xp, level " + girl.level + "/" + haremGirlLimit, (1) * 5, haremGirlSpent);
                    if ((Number(girl.level) + 50) >= Number(haremGirlLimit)) {
                        await girlPage.maxOut(haremItem, girl);
                        HaremGirl.HaremClearGirlPopup();

                        endHaremToolRun();
                    }
                    else
                        girlPage.raiseToNextAwakening(haremItem, girl);
                } else if (haremItem === HaremGirl.AFFECTION_TYPE && girl.nb_grades > girl.graded) {
                    // fillAffection opens the tab and waits for the inventory
                    // before it decides; the max-out button is not read here.
                    HaremGirl.HaremDisplayGirlPopup(haremItem, girl.name + ' ' + girl.graded + "/" + girl.nb_grades + "star", 2, haremGirlSpent);
                    if (!(await girlPage.fillAffection())) {
                        logHHAuto("No more quest");
                        // No more quest
                        HaremGirl.HaremClearGirlPopup();
                        endHaremToolRun();
                        return false;
                    }
                } else {
                    logHHAuto('ERROR, no action found to be executed. ', { haremItem: haremItem, graded: girl.graded, nb_grades: girl.nb_grades, canAwakeGirl: HaremGirl.canAwakeGirl() });
                    endHaremToolRun();
                    return false;
                }
                return true;
            }
            else if (haremGirlMode === 'list')
            {
                let nextGirlId = -1;
                let girlPosInList = 0;
                let remainingGirls = 0;
                let girlListProgress = '';
                const lastGirlListProgress = '<br />' + getTextForUI("giveLastGirl", "elementText");

                const filteredGirlsList = toolGirlIds.read() ?? [];
                logHHAuto("filteredGirlsList", filteredGirlsList);
                if (filteredGirlsList && filteredGirlsList.length > 0) {
                    girlPosInList = filteredGirlsList.indexOf("" + girl.id_girl);
                    if (girlPosInList >= 0 && filteredGirlsList.length > (girlPosInList + 1)) {
                        remainingGirls = filteredGirlsList.length - girlPosInList - 1;
                        nextGirlId = filteredGirlsList[girlPosInList + 1] as any;
                        girlListProgress = (girlPosInList + 1) + '/' + filteredGirlsList.length;
                    }
                } else {
                    logHHAuto("ERROR: no girls stored");
                }

                if (haremGirlEnd && haremItem === HaremGirl.AFFECTION_TYPE) {
                    if (Number(girl.graded) === Number(girl.nb_grades) && nextGirlId < 0) girlListProgress += lastGirlListProgress;
                    HaremGirl.HaremDisplayGirlPopup(haremItem, girl.name + ' ' + girl.graded + "/" + girl.nb_grades + "star : Girl " + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);
                    if (await girlPage.fillAffection()) {
                        logHHAuto("Going to girl quest");
                        return true;
                    }
                } else if (haremGirlEnd && haremItem === HaremGirl.EXPERIENCE_TYPE ) {
                    HaremGirl.HaremDisplayGirlPopup(haremItem, getTextForUI("giveMaxingOut", "elementText") + ' ' + girl.name + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);
                    await girlPage.raiseAllLevels();

                } else if (haremItem === HaremGirl.SKILLS_TYPE) {
                    HaremGirl.HaremDisplayGirlPopup(haremItem, getTextForUI("giveMaxingOut", "elementText") + ' ' + girl.name + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);

                    await girlPage.openTab(HaremGirl.SKILLS_TYPE);

                    logHHAuto('Upgrade skills, Scroll available: ' + readAvailableScrolls());
                    await girlPage.upgradeSkills();
                    await sleep(randomInterval(400, 700));
                } else {
                    await girlPage.openTab(haremItem);
                    const canMaxOut = girlPage.canMaxOut(haremItem);
                    if (nextGirlId < 0) girlListProgress += lastGirlListProgress;
                    if (canMaxOut) {
                        HaremGirl.HaremDisplayGirlPopup(haremItem, getTextForUI("giveMaxingOut", "elementText") + ' ' + girl.name + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);
                        await girlPage.maxOut(haremItem, girl);
                    } else {
                        logHHAuto("Max out button not clickable or not found");
                        HaremGirl.HaremDisplayGirlPopup(haremItem, girl.name + ' ' + getTextForUI("giveMaxedOut", "elementText") + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);
                    }
                }

                if (nextGirlId >= 0) {
                    logHHAuto('Go to next girl (' + nextGirlId + ') remaining ' + remainingGirls + ' girls');
                    gotoPage('/girl/' + nextGirlId, { resource: haremItem }, randomInterval(1500, 2500));
                    return true;
                } else {
                    logHHAuto("No more girls, go back to harem list");
                    gotoPage('/characters/' + girl.id_girl, {}, randomInterval(1500, 2500));
                    endHaremToolRun();
                }
            }
            else if (haremGirlMode === 'team') {
                const upgradeSkill = haremItem.indexOf(HaremGirl.SKILLS_TYPE) >= 0;
                const upgradeEquipment = haremItem.indexOf(HaremGirl.EQUIPMENT_TYPE) >= 0;
                const team = toolTeam.read() ?? {} as TeamData;


                let nextGirlId = -1;
                let girlPosInList = 0;
                let remainingGirls = 0;
                let girlListProgress = '';

                if (team && team.team && team.team.length > 0) {
                    girlPosInList = team.girlIds.indexOf(girl.id_girl);
                    if (girlPosInList >= 0 && team.team.length > (girlPosInList + 1)) {
                        remainingGirls = team.team.length - girlPosInList - 1;
                        nextGirlId = team.team[girlPosInList + 1].id_girl;
                        girlListProgress = (girlPosInList + 1) + '/' + team.team.length;
                    }
                }
                if (girlPosInList === 0) logHHAuto('Main girl from the team');

                if (haremItem === HaremGirl.LEVEL_UP_TYPE) {
                    // Grades first: each one is a trip to the girl's quest and
                    // back to this page, which runs this branch again. The
                    // levels come once the grades are done, so the gems are
                    // paid once per girl.
                    const trips = team.levelUpTrips ?? {};
                    const tripsSoFar = trips['' + girl.id_girl] ?? 0;
                    if (Number(girl.graded) < Number(girl.nb_grades) && tripsSoFar > Number(girl.nb_grades)) {
                        logHHAuto(`Level-up team: ${girl.name} (${girl.id_girl}) stays ${girl.graded}/${girl.nb_grades}`
                            + (tripsSoFar === Number.MAX_SAFE_INTEGER ? ' (her grade quest costs more than the money)' : ` after ${tripsSoFar} trips to her quest`)
                            + ', going on with her levels');
                    } else if (Number(girl.graded) < Number(girl.nb_grades)) {
                        trips['' + girl.id_girl] = tripsSoFar + 1;
                        toolTeam.write({ ...team, levelUpTrips: trips });
                        HaremGirl.HaremDisplayGirlPopup(HaremGirl.AFFECTION_TYPE, girl.name + ' ' + girl.graded + '/' + girl.nb_grades + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);
                        if (await girlPage.fillAffection()) {
                            logHHAuto(`Level-up team: ${girl.name} (${girl.id_girl}) on to her next grade`);
                            return true;
                        }
                    }
                    HaremGirl.HaremDisplayGirlPopup(HaremGirl.EXPERIENCE_TYPE, girl.name + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);
                    // Measured at the cap: "Max reached. Awaken!", and Max
                    // Level-up stays disabled with books in the inventory.
                    // The awakening reloads the page, which runs this again.
                    if (Number(girl.level) >= Number(girl.level_cap) && Number(girl.level) < 750) {
                        await girlPage.openTab(HaremGirl.EXPERIENCE_TYPE);
                        if (await girlPage.awakenAndWait(girl)) return true;
                    }
                    await girlPage.raiseAllLevels();
                    await sleep(randomInterval(400, 700));
                }


                if (upgradeEquipment) {
                    clickTab(HaremGirl.EQUIPMENT_TYPE);
                    await sleep(randomInterval(400, 700));

                    HaremGirl.HaremDisplayGirlPopup(HaremGirl.EQUIPMENT_TYPE, getTextForUI("giveMaxingOut", "elementText") + ' ' + girl.name + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);

                    $('#girl-equip').trigger('click');
                    await sleep(randomInterval(400, 700));

                    await girlPage.equipBestGear(girl);
                }
                if (upgradeSkill) {
                    await girlPage.openTab(HaremGirl.SKILLS_TYPE);

                    HaremGirl.HaremDisplayGirlPopup(HaremGirl.SKILLS_TYPE, getTextForUI("giveMaxingOut", "elementText") + ' ' + girl.name + ' : ' + girlListProgress, (remainingGirls + 1) * 5, haremGirlSpent);

                    logHHAuto('Upgrade skills, Scroll available: ' + readAvailableScrolls());
                    await girlPage.upgradeSkills(girlPosInList === 0 ? 5 : 4);
                    await sleep(randomInterval(400, 700));
                }
                
                if (nextGirlId >= 0) {
                    logHHAuto('Go to next girl (' + nextGirlId + ') remaining ' + remainingGirls + ' girls');
                    gotoPage('/girl/' + nextGirlId, { resource: (HaremGirl.EXPERIENCE_TYPE) }, randomInterval(1500, 2500));
                    return true;
                } else if (getStoredJSON<object | null>(HHStoredVarPrefixKey + TK.workPause, null) !== null) {
                    // Back to edit-team, where the work on the team goes on:
                    // the work pause (Service/WorkPause.ts) takes the run there
                    // on its next tick. Written here rather than through its
                    // workPauseReturnToZone(), so that this file does not
                    // import the pipeline's Service/WorkPause.
                    logHHAuto("No more girls, back to the team page");
                    const pause = getStoredJSON<object>(HHStoredVarPrefixKey + TK.workPause, {});
                    setStoredValue(HHStoredVarPrefixKey + TK.workPause,
                        JSON.stringify({ ...pause, lastActivity: nowMs(), returnToZone: true }));
                    endHaremToolRun();
                } else {
                    logHHAuto("No more girls, go back to harem list");
                    gotoPage('/characters/' + girl.id_girl, {}, randomInterval(1500, 2500));
                    endHaremToolRun();
                }
                
            } else {
                setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "true");
                endHaremToolRun();
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            const errName = err instanceof Error ? err.name : 'Error';
            logHHAuto(`ERROR: Can't add menu girl: ${errName}, ${message}`);
            console.error(message);
            setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "true");
            endHaremToolRun();
            return false;
        }
        return false;
    }

    static HaremDisplayGirlPopup(haremItem: any, haremText: any, remainingTime: any, cost=0)
    {
        $(".girl-leveler-panel .girl-section, .waifu-page-container .girl-display, #harem_right .avatar-box").prepend(
            `<div id="popup_message_harem" class="HHpopup_message" name="popup_message_harem" style="" ><a id="popup_message_harem_close" class="close">&times;</a>
                ${ !!haremItem ? getTextForUI("give"+haremItem,"elementText") : ''} : <br>
                ${haremText} (${remainingTime}sec)
                ${(cost > 0) ? `<br>${getTextForUI("cost" + haremItem, "elementText")}: ${NumberHelper.nRounding(cost, 2, 0)}` : ''}
                </div>`);
        setTimeout(() => {
            $("#popup_message_harem_close").one("click", function() {
                endHaremToolRun();
                // C1: safeReload waits for any in-flight game AJAX before
                // reloading, instead of cancelling open XHRs.
                safeReload();
            });
        }, 200);
        
    }

    static HaremClearGirlPopup(retry = false)
    {
        try {
            $("#popup_message_harem").remove();
            if($("#popup_message_harem").length > 0 && !retry) {
                setTimeout(() => { HaremGirl.HaremClearGirlPopup(true)}, 1500);
            }
        } catch {
            logHHAuto("Can't remove popup_message_harem");
        }
    }
}
