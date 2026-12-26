// HaremGirl.ts -- the menu on the page of a girl, with which the player starts
// the harem tools for her. What they do is in features/girlPage.
//
// Used by: TeamModule.ts and AutoLoopPageHandlers.ts
//
import { ConfigHelper } from "../../game/ConfigHelper";
import { HeroHelper } from "../../game/HeroHelper";
import { getTextForUI } from "../../Helper/LanguageHelper";
import { getStoredValue } from "../../core/storage/storage";
import { randomInterval } from "../../core/random";
import { clickTab } from "../../game/girlPage";
import { readGemsAmount, readGirlOnPage } from "../../game/pageData";
import { displayHHPopUp, fillHHPopUp, maskHHPopUp } from "../../Utils/HHPopup";
import { logHHAuto } from "../../core/log/log";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { HHAuto_inputPattern } from "../../config/InputPattern";
import { SK } from "../../config/StorageKeys";
import { KKHaremGirl } from "../../game/types/KKHaremGirl";
import { markToolAction, toolAction, toolGoesToEnd, toolMode, toolPaysLastGrade } from "../../mechanics/haremToolRun";
import { girlPage } from "../../features/girlPage/feature";


export class HaremGirl {
    static AFFECTION_TYPE='affection';
    static EXPERIENCE_TYPE='experience';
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

    static giveHaremGirlItem(haremItem:string){
        const enteredLevel = Number((<HTMLInputElement>document.getElementById("menuExpLevel")).value);
        return girlPage.startGirlRun(haremItem, enteredLevel, (labelId) => getTextForUI(labelId, "elementText"));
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
}
