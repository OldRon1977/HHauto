// TeamModule.ts -- The edit-team page, and the skill scroll hint on the
// team list.
//
// Puts the "Team optimization" button on the edit-team page and hands the
// popup behind it (TeamSelectionPopup) its actions: read the hexagons and
// the saved team, save a team in place, Unequip All, Prepare for Calculation
// (gear off and skills reset for every girl), Level-up team (grades
// and levels), Stuff Team (skill scrolls), and the Team gear block: Best gear,
// Possibly best gear and Level-up gear (features/gear). The team list
// (teams.html) gets only the scroll hint; the popup does all of the rest.
// What the two pages are read for and the team requests are in
// game/teamPage.ts.
//
// Used by: AutoLoopPageHandlers.ts (team building on the fight pages)
//
import { ConfigHelper } from "../game/ConfigHelper";
import { HeroHelper, getHero } from "../game/HeroHelper";
import { hhButton, hhMenuSwitch } from "../Helper/HHMenuHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getPage } from "../game/PageHelper";
import {
    findAvailableGirl, readAvailableGirls, readEditTeamGirlIds, readFirstTeamGirlId, readSavedTeamIds,
    readSelectedGirls, saveTeam, unequipAllGirls,
} from "../game/teamPage";
import { setStoredValue } from "../core/storage/storage";
import { randomInterval } from "../core/random";
import { addNutakuSession, gotoPage, safeReload } from '../game/PageNavigationService';
import { fieldedTeamTheme, themeFromElementCounts } from '../mechanics/teamTheme';
import { TeamSelectionPopup } from './TeamSelectionPopup';
import { gear } from '../features/gear/feature';
import { startWorkPause, workPauseControl } from '../Service/WorkPause';
import { readOtherGirlsWithGear, readTeamGirlsWithGear } from '../mechanics/teamGearGirls';
import type { TeamGearMode } from '../mechanics/teamGearPlan';
import { toGirlData } from '../features/team/teamGirl';
import { fillHHPopUp } from "../Utils/HHPopup";
import { logHHAuto } from "../core/log/log";
import { callGame } from "../game/ajax";
import { prepareSummary, RESET_COST_PER_POINT } from '../features/team/skillModel';
import { holdAutoLoop, releaseAutoLoopHold } from '../core/scheduler/autoLoopHold';
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";
import { KKTeamGirl } from "../game/types/KKTeamGirl";
import { TeamData } from "../mechanics/TeamData";
import {
    markToolAction, stuffTeamSettings, toolAction, toolMode, toolMoneyAtStart, toolPaysLastGrade, toolTeam,
    type ToolAction,
} from "../mechanics/haremToolRun";

const AFFECTION: ToolAction = "affection";
const LEVEL_UP: ToolAction = "levelup";
const SKILLS: ToolAction = "skills";

/** The level every girl can reach, whatever the hero's level. */
const GIRL_MAX_LEVEL = 750;

/** Scrolls for all skills of a girl, the main girl's fifth tier included, by rarity and number of grades. */
const SCROLLS_UP_TO_TIER_5: Record<string, number> = {
    'mythic_6': 31,
    'legendary_5': 27,
    'legendary_3': 19,
    'epic_5': 25,
    'epic_3': 18,
    'rare_5': 21,
    'rare_3': 16,
    'common_5': 19,
    'common_3': 15,
    'common_1': 9,
};

/** The same for the other girls, who go up to the fourth tier. */
const SCROLLS_UP_TO_TIER_4: Record<string, number> = {
    'mythic_6': 26,
    'legendary_5': 23,
    'legendary_3': 19,
    'epic_5': 22,
    'epic_3': 18,
    'rare_5': 19,
    'rare_3': 16,
    'common_5': 18,
    'common_3': 15,
    'common_1': 9,
};

export class TeamModule {

    /**
     * Edit-team page: one button, "Team optimization", which opens the team
     * popup (TeamSelectionPopup). The popup holds everything the former
     * column did -- Unequip All, picking a team, applying it, Stuff Team --
     * the modes that replaced "Current Best" / "Possible Best", and the Team
     * gear block.
     */
    static moduleChangeTeam()
    {
        if (document.getElementById("hhTeamSelectionOpen") !== null)
        {
            return;
        }
        GM_addStyle('#hhTeamWorkflow{position:absolute;left:60%;top:100px;z-index:10;width:84px;}'
            + '#hhTeamWorkflow .tooltipHH{width:100%;margin:0;padding:0;}'
            + '#hhTeamWorkflow .myButton{display:flex;align-items:center;justify-content:center;'
            + 'box-sizing:border-box;width:100%;height:44px;margin:0;padding:2px 4px;'
            + 'font-size:11px;line-height:13px;text-align:center;overflow:hidden;}');

        $("#contains_all section").append('<div id="hhTeamWorkflow">'
            + hhButton('teamSelOpen', 'hhTeamSelectionOpen', '', '', '')
            + '</div>');

        $("#hhTeamSelectionOpen").on("click", () => TeamModule.openTeamSelection());
    }

    private static teamListBound = false;

    /**
     * Team list (teams.html): the skill scroll hint for the selected team,
     * redrawn when another team is picked. Once per page load -- the page
     * handler runs on every loop tick.
     */
    static moduleTeamList()
    {
        if (TeamModule.teamListBound) return;
        TeamModule.teamListBound = true;
        $('.team-slot-container').on('click', TeamModule.manageSkillScrollTooltip);
        TeamModule.manageSkillScrollTooltip();
    }

    static unequipAllGirls(callback: (() => void) | null = null) {
        if (getPage() === ConfigHelper.getHHScriptVars("pagesIDEditTeam") || getPage() === ConfigHelper.getHHScriptVars("pagesIDBattleTeams")) {
            logHHAuto('Unequip from edit team');
            $("#UnequipAll").attr('disabled', 'disabled');
            const girlId = readFirstTeamGirlId();
            if (isNaN(girlId) || girlId < 0) {
                logHHAuto('Error: can\'t get mandatory girl id, cancel action');
                return;
            }
            unequipAllGirls(girlId, () => {
                $("#UnequipAll").removeAttr('disabled');
                if (callback) {
                    callback();
                } else {
                    // C1: safeReload(delay) does setTimeout + waitForAjaxIdle
                    // + reload, with mutex protection (issue #1598).
                    safeReload(randomInterval(200, 500));
                }
            });
        }
    }

    static manageSkillScrollTooltip() {
        $('.hhScrollTooltip').remove();
        setTimeout(() => {
            const teamGirls = readSelectedGirls();
            if (teamGirls.length == 7) {
                TeamModule.createSkillScrollTooltip(teamGirls);
            }
        },100);
    }

    static createSkillScrollTooltip(teamGirls: KKTeamGirl[] = null as any, displayTooltip: boolean=true): TeamData {
        const teamGirlWithoutMain = teamGirls.slice(1);
        const heroCurrencies = getHero().currencies;
        let scrollTooltipDetail = '';
        const mainGirl = teamGirls[0];
        const team = new TeamData();
        team.team = teamGirls;

        const neededMythicScrolls = TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'mythic', 6);
        if (neededMythicScrolls > 0) {
            team.scrolls_mythic = neededMythicScrolls;
            scrollTooltipDetail += `<span class="scrolls_mythic_icn" style="width: 25px;height: 25px;"></span> Mythic: ${neededMythicScrolls}/${heroCurrencies.scrolls_mythic} <br/>`;
        }
        let neededLegendaryScrolls = TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'legendary', 5);
        neededLegendaryScrolls += TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'legendary', 3);
        if (neededLegendaryScrolls > 0) {
            team.scrolls_legendary = neededLegendaryScrolls;
            scrollTooltipDetail += `<span class="scrolls_legendary_icn" style="width: 25px;height: 25px;"></span> Legendary: ${neededLegendaryScrolls}/${heroCurrencies.scrolls_legendary} <br/>`;
        }
        let neededEpicScrolls = TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'epic', 5);
        neededEpicScrolls += TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'epic', 3);
        if (neededEpicScrolls > 0) {
            team.scrolls_epic = neededEpicScrolls;
            scrollTooltipDetail += `<span class="scrolls_epic_icn" style="width: 25px;height: 25px;"></span> Epic: ${neededEpicScrolls}/${heroCurrencies.scrolls_epic} <br/>`;
        }
        let neededRareScrolls = TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'rare', 5);
        neededRareScrolls += TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'rare', 3);
        if (neededRareScrolls > 0) {
            team.scrolls_rare = neededRareScrolls;
            scrollTooltipDetail += `<span class="scrolls_rare_icn" style="width: 25px;height: 25px;"></span> Rare: ${neededRareScrolls}/${heroCurrencies.scrolls_rare} <br/>`;
        }
        let neededCommonScrolls = TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'common', 5);
        neededCommonScrolls += TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'common', 3);
        neededCommonScrolls += TeamModule.getSkillNeededScrolls(mainGirl, teamGirlWithoutMain, 'common', 1);
        if (neededCommonScrolls > 0) {
            team.scrolls_common = neededCommonScrolls;
            scrollTooltipDetail += `<span class="scrolls_common_icn" style="width: 25px;height: 25px;"></span> Common: ${neededCommonScrolls}/${heroCurrencies.scrolls_common} <br/>`;
        }
        logHHAuto(`Needed ${neededMythicScrolls} mythic scrolls, ${neededLegendaryScrolls} legendary scrolls, ${neededEpicScrolls} epic scrolls, ${neededRareScrolls} rare scrolls and ${neededCommonScrolls} common scrolls for the current team`);


        const scrollTooltip = $('<div class="hhScrollTooltip"><span class="scrolls_common_icn" style="width: 25px;height: 25px;"></span></div>');
        scrollTooltip.css('position', 'absolute').css('top', '110px').css('right', '30px');
        scrollTooltip.attr('tooltip', `<div style="max-width: 290px;">${getTextForUI("skillPointTooltipTitle", "elementText") }<br />
                            ${scrollTooltipDetail}<br />${getTextForUI("skillPointTooltipDescription", "elementText") }</div>`);

        
        if (displayTooltip) $('.team-right-part-container').append(scrollTooltip);
        return team;
    }

    /**
     * "Prepare for Calculation": takes every girl's gear off and resets every
     * girl's skills, so the team calculation compares the girls on what they
     * are and not on what they hold -- gear and bulbs move to the new team
     * afterwards (Best gear, Stuff Team). The rubrics add the skills Stuff
     * Team will give (features/team/skillModel.ts). A reset costs money (RESET_COST_PER_POINT
     * per point), never kobans; girls whose reset would take the money below
     * the limit keep their skills.
     */
    static buildPrepareCalcPopUp() {
        const summary = prepareSummary(readAvailableGirls() ?? []);
        const cost = summary.points * RESET_COST_PER_POINT;
        const menu = `<div style="padding:5px; display:flex;flex-direction:column;gap:6px;font-size:15px; max-width:560px" class="HHAutoScriptMenu">
            <div class="rowLine"><p id="prepareCalcWarning" style="color: red; font-weight: bold; border: 2px solid red; padding: 6px;">${getTextForUI("prepareCalcWarning", "elementText")}</p></div>
            <div class="rowLine"><p>${getTextForUI("prepareCalcExplain", "elementText")}</p></div>
            <div class="rowLine"><p>${getTextForUI("prepareCalcBenefit", "elementText")}</p></div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine">${getTextForUI("prepareCalcState", "elementText").replace('{gear}', String(summary.withGear)).replace('{skills}', String(summary.withSkills))}</div>
            <div class="rowLine">${getTextForUI("stuffTeaEstimatedCost", "elementText")}<span class="hudSC_mix_icn"></span>${Math.round(cost / 1000000)}M</div>
            <div class="rowLine">
                <span class="hudSC_mix_icn"></span>
                <div style="padding:10px;" class="tooltipHH">
                    <span class="tooltipHHtext">${getTextForUI("StuffTeamMoney", "tooltip")}</span>
                    <label for="prepareCalcMoneyToKeep">${getTextForUI("StuffTeamMoney", "elementText")}</label>
                    <input id="prepareCalcMoneyToKeep" class="maxMoneyInputField" style="width:150px;height:20px" required pattern="[0-9 ]+" type="text" value="500000000">
                </div>
            </div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine">
                <div style="padding:10px;width:50%"><label class="myButton" id="prepareCalcBack" style="font-size:15px; width:100%;text-align:center">${getTextForUI("prepareCalcBack", "elementText")}</label></div>
                <div style="padding:10px;width:50%"><label class="myButton" id="prepareCalcSubmit" style="font-size:15px; width:100%;text-align:center">${getTextForUI("Launch", "elementText")}</label></div>
            </div>
            <p id="prepareCalcProgress"></p>
        </div>`;
        fillHHPopUp("prepareCalcMenu", getTextForUI("PrepareCalc", "elementText"), menu);
        $("#prepareCalcBack").on("click", () => TeamModule.openTeamSelection());
        $("#prepareCalcSubmit").on("click", () => {
            const keep = Number(String($("#prepareCalcMoneyToKeep").val() || '0').replace(/\s/g, '')) || 0;
            $("#prepareCalcSubmit, #prepareCalcBack").attr('disabled', 'disabled').css('pointer-events', 'none').css('opacity', '0.45');
            void TeamModule.prepareForCalculation(summary.skilled, keep);
        });
    }

    private static async prepareForCalculation(skilled: { id: number; points: number }[], moneyToKeep: number): Promise<void> {
        const progress = (text: string) => $("#prepareCalcProgress").html(text);
        holdAutoLoop('prepare for calculation');
        logHHAuto(`Prepare for calculation: ${skilled.length} girls with skills, money to keep ${moneyToKeep}`);
        progress(getTextForUI("prepareCalcUnequip", "elementText"));
        await new Promise<void>(resolve => TeamModule.unequipAllGirls(() => resolve()));

        let money = Number(HeroHelper.getMoney()) || 0;
        let done = 0;
        let kept = 0;
        const currentPage = window.location.pathname + window.location.search;
        for (const girl of skilled) {
            const cost = girl.points * RESET_COST_PER_POINT;
            if (money - cost < moneyToKeep) {
                kept++;
                continue;
            }
            progress(getTextForUI("prepareCalcResetting", "elementText").replace('{done}', String(done)).replace('{total}', String(skilled.length)));
            // The game checks the referer: the reset is sent from the girl's skill page.
            window.history.replaceState(null, '', addNutakuSession('/girl/' + girl.id + '?resource=skills') as string);
            const answer = await callGame<{ success?: boolean }>({ action: 'girl_skills_reset', id_girl: girl.id }, 20000,
                (err) => logHHAuto('Prepare for calculation: girl_skills_reset failed: ' + err));
            window.history.replaceState(null, '', addNutakuSession(currentPage) as string);
            if (!answer) {
                logHHAuto(`Prepare for calculation: no answer to the reset of girl ${girl.id}, stopping.`);
                break;
            }
            money -= cost;
            done++;
            await new Promise(r => setTimeout(r, randomInterval(250, 500)));
        }
        logHHAuto(`Prepare for calculation: ${done} girls reset, ${kept} kept for the money limit.`);
        progress(getTextForUI("prepareCalcDone", "elementText").replace('{done}', String(done)).replace('{kept}', String(kept)));
        releaseAutoLoopHold();
        safeReload(randomInterval(1500, 2500));
    }

    static buildStuffTeamSelectPopUp() {
        const teamGirls = readSelectedGirls();
        if (teamGirls.length == 0) {
            return;
        }
        const team = TeamModule.createSkillScrollTooltip(teamGirls, false);
        team.girlIds = teamGirls.map(girl => girl.id_girl);
        const heroCurrencies = getHero().currencies;

        const displayScrollSwitch = function(rarity:string){
            const showToggle = (team as any)['scrolls_' + rarity.toLowerCase()] > (heroCurrencies as any)['scrolls_' + rarity.toLowerCase()];
            return `<span><span class="scrolls_${rarity.toLowerCase()}_icn" style="width: 25px;height: 25px;" title="${rarity} bulbs"></span>${rarity} bulbs:</span> 
            <div ${showToggle ? '' : 'style="display:none;"'}> ${hhMenuSwitch('stuffTeamReset' + rarity + 'Girls')} </div>
            <div ${!showToggle ? '' : 'style="display:none;"'}>${getTextForUI("enoughBulbsOwned", "elementText")}</div>
            <span>Needed: ${(team as any)['scrolls_' + rarity.toLowerCase()]}/Owned: ${(heroCurrencies as any)['scrolls_'+rarity.toLowerCase()]} <span><br/>`;
        };

        const estimatedCost = 5 * ((team.scrolls_mythic || 0) + (team.scrolls_legendary || 0) + (team.scrolls_epic || 0) + (team.scrolls_rare || 0) + (team.scrolls_common || 0));

        const stuffTeamMenu = `<div style="padding:5px; display:flex;flex-direction:column;font-size:15px; max-width:550px" class="HHAutoScriptMenu">
            <div class="rowLine">
                <p>${getTextForUI("StuffTeam", "tooltip")}</p>
            </div>
            <div class="rowLine">
                ${getTextForUI("stuffTeaEstimatedCost", "elementText")}<span class="hudSC_mix_icn"></span>${Math.round(estimatedCost)}M
            </div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine" ${team.scrolls_mythic > 0    ? '' : 'style="display:none;"' }>${displayScrollSwitch('Mythic')}</div>
            <div class="rowLine" ${team.scrolls_legendary > 0 ? '' : 'style="display:none;"' }>${displayScrollSwitch('Legendary')}</div>
            <div class="rowLine" ${team.scrolls_epic > 0      ? '' : 'style="display:none;"' }>${displayScrollSwitch('Epic')}</div>
            <div class="rowLine" ${team.scrolls_rare > 0      ? '' : 'style="display:none;"' }>${displayScrollSwitch('Rare')}</div>
            <div class="rowLine" ${team.scrolls_common > 0    ? '' : 'style="display:none;"' }>${displayScrollSwitch('Common')}</div>
            <hr/>
            <div class="rowLine">
                <span class="hudSC_mix_icn"></span>
                <div style="padding:10px;" class="tooltipHH">
                    <span class="tooltipHHtext">${getTextForUI("StuffTeamMoney", "tooltip")}</span>
                    <label for"moneyToKeep">${getTextForUI("StuffTeamMoney", "elementText")}</label>
                    <input id="moneyToKeep" class="maxMoneyInputField" style="width:150px;height:20px" required pattern="[0-9 ]+" type="text" value="500000000">
                </div>
            </div>
            <hr style="border: 1px solid #ffa23e; width:100%"/>
            <div class="rowLine">
                <div style="padding:10px;width:50%" class="tooltipHH">
                    <span class="tooltipHHtext">${getTextForUI("Launch", "tooltip")}</span>
                    <label class="myButton" id="stuffTeamSubmit" style="font-size:15px; width:100%;text-align:center">${getTextForUI("Launch", "elementText")}</label>
                </div>
            </div>
            <p style="color: red;" id="stuffTeamError"></p>
        </div>`;
        fillHHPopUp("stuffTeamMenu", getTextForUI("StuffTeam", "elementText"), stuffTeamMenu);

        // Skills only. The gear moved to the Team gear block of the team
        // selection popup (features/gear), which plans the whole
        // team at once instead of girl by girl on the girl page.
        $("#stuffTeamSubmit").on("click", function() {
            logHHAuto('Stuff from edit team');
            const teamSettings = {
                moneyToKeep: (<HTMLInputElement>document.getElementById("moneyToKeep")).value,
                resetMythicGirls: (<HTMLInputElement>document.getElementById("stuffTeamResetMythicGirls")).checked,
                resetLegendaryGirls: (<HTMLInputElement>document.getElementById("stuffTeamResetLegendaryGirls")).checked,
                resetEpicGirls: (<HTMLInputElement>document.getElementById("stuffTeamResetEpicGirls")).checked,
                resetRareGirls: (<HTMLInputElement>document.getElementById("stuffTeamResetRareGirls")).checked,
                resetCommonGirls: (<HTMLInputElement>document.getElementById("stuffTeamResetCommonGirls")).checked,
            };
            logHHAuto('Team settings: ' + JSON.stringify(teamSettings));
            
            toolTeam.write(team);
            toolAction.write(SKILLS);
            toolMode.write('team');
            stuffTeamSettings.write(teamSettings);
            markToolAction();
            startWorkPause('team');

            if(teamSettings.resetCommonGirls || teamSettings.resetRareGirls || teamSettings.resetEpicGirls || teamSettings.resetLegendaryGirls || teamSettings.resetMythicGirls) {
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDWaifu"));
            } else {
                logHHAuto('No skill to reset, going to harem.');
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHarem"));
            }
        });
    }

    /**
     * Level-up team: every hexagon girl that is not fully developed gets all
     * her grades and then all her levels, girl by girl, with the game's own
     * "Max Grade-up" (gifts, money for missing gifts, the grade quests) and
     * "Max Level-up" (books, gems for the awakenings). The run goes over the
     * girl pages and returns to this page (WorkPause). Skills unlock by grade
     * and level, so this comes before Stuff Team.
     */
    static levelUpTeam(): boolean {
        const available = readAvailableGirls();
        if (!available) {
            logHHAuto('Error: availableGirls not found on the edit team page, cancel action');
            return false;
        }
        type Girl = { id_girl: number; name: string; level: number; graded: number; nb_grades: number };
        const girls: Girl[] = [];
        for (const id of readEditTeamGirlIds()) {
            const g = findAvailableGirl(available, id);
            if (!g) continue;
            const girl: Girl = { id_girl: id, name: String(g.name ?? id), level: Number(g.level), graded: Number(g.graded), nb_grades: Number(g.nb_grades) };
            if (girl.graded < girl.nb_grades || girl.level < GIRL_MAX_LEVEL) girls.push(girl);
        }
        if (girls.length === 0) {
            logHHAuto('Level-up team: every hexagon girl is fully developed');
            return false;
        }

        const team = new TeamData();
        team.team = girls.map(g => ({ id_girl: g.id_girl }) as KKTeamGirl);
        team.girlIds = team.team.map(g => g.id_girl);
        logHHAuto('Level-up team: ' + girls.map(g => `${g.name} (${g.id_girl}) level ${g.level}, grade ${g.graded}/${g.nb_grades}`).join(', '));

        toolTeam.write(team);
        toolAction.write(LEVEL_UP);
        toolMode.write('team');
        // Every grade, the last one included (the harem's "Upgrade max").
        toolPaysLastGrade.write(true);
        toolMoneyAtStart.write(HeroHelper.getMoney());
        markToolAction();
        setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
        startWorkPause('team');
        gotoPage('/girl/' + team.girlIds[0], { resource: AFFECTION });
        return true;
    }

    static getSkillNeededScrolls(mainGirl: KKTeamGirl, teamGirls: KKTeamGirl[], rarity: string, nbGrades: number): number {
        const girls = teamGirls.filter(girl => girl.girl && girl.girl.rarity === rarity && girl.girl.nb_grades == nbGrades);
        if (girls.length > 0) logHHAuto(`Found ${girls.length} ${rarity} girls with ${nbGrades} grades in the team.`);
        let usedScrolls = 0;
        for (const girl of girls) {
            const skills: any[] = Object.values(girl.skill_tiers_info);
            usedScrolls += Number(skills.reduce((accumulator, skill) => accumulator + (skill.skill_points_used || 0), 0));
        }
        let fullNeededScrolls = girls.length * SCROLLS_UP_TO_TIER_4[rarity + '_' + nbGrades];

        if (mainGirl.girl.rarity === rarity && mainGirl.girl.nb_grades == nbGrades) {
            fullNeededScrolls += SCROLLS_UP_TO_TIER_5[rarity + '_' + nbGrades];
            const skills: any[] = Object.values(mainGirl.skill_tiers_info);
            usedScrolls += Number(skills.reduce((accumulator, skill) => accumulator + (skill.skill_points_used || 0), 0));
        }

        if (girls.length > 0) logHHAuto(`Total skill points used by ${rarity}_${nbGrades} girls in the team: ${usedScrolls}/${fullNeededScrolls}`);
        return Math.max(0, fullNeededScrolls - usedScrolls);
    }

    /**
     * The Team optimization popup (TeamSelectionPopup). A team it applies is
     * saved and the page reloaded, so the hexagons show the saved team, and
     * Stuff Team and the Team gear block work on the girls that will
     * actually fight.
     */
    static openTeamSelection() {
        // From here on the player works on the team; the pipeline waits
        // until they leave or stop (WorkPause.ts).
        startWorkPause('team');
        const getText = (labelId: string) => getTextForUI(labelId, 'elementText');
        const previewGear = (mode: TeamGearMode) => {
            void gear.previewTeamGear(mode, readTeamGirlsWithGear(), readOtherGirlsWithGear(),
                getText, { open: fillHHPopUp }, workPauseControl);
        };
        TeamSelectionPopup.open({
            mapGirl: raw => toGirlData(raw),
            getHexagonIds: () => readEditTeamGirlIds(),
            getSavedIds: () => readSavedTeamIds(),
            saveTeam: (ids, onDone) => saveTeam(ids, (ok, message) => {
                onDone(ok, message);
                if (!ok) return;
                // The gear optimiser on the market page needs the theme of the
                // fielded team (equipment-resonance.md, section 5); the market
                // page has no team data of its own.
                const available = readAvailableGirls();
                const counts: Record<string, number> = {};
                for (const id of ids) {
                    const g = available ? findAvailableGirl(available, id) : undefined;
                    const element = (g?.element_data?.type || g?.element) as string | undefined;
                    if (element) counts[element] = (counts[element] || 0) + 1;
                }
                fieldedTeamTheme.write(themeFromElementCounts(counts));
                safeReload(randomInterval(800, 1200));
            }),
            unequipAll: () => TeamModule.unequipAllGirls(),
            prepareCalc: () => TeamModule.buildPrepareCalcPopUp(),
            levelUpTeam: () => TeamModule.levelUpTeam(),
            stuffTeam: () => TeamModule.buildStuffTeamSelectPopUp(),
            bestGear: () => previewGear('best'),
            possibleGear: () => previewGear('possible'),
            levelUpGear: () => gear.previewGirlUpgrade(
                readTeamGirlsWithGear(),
                getText,
                (labelId) => getTextForUI(labelId, 'tooltip'),
                { open: fillHHPopUp },
                workPauseControl),
            readGearInventory: () => {
                // The list does not depend on the girl asked for (game/girlArmor.ts).
                const available = readAvailableGirls();
                const id = available && available.length > 0 ? Number(available[0].id_girl) : 0;
                return id > 0 ? gear.readGirlInventory(id, getText) : Promise.resolve(null);
            },
        });
    }
}