// Harem.ts -- The first steps of a team run of the harem tools: noting on the
// waifu page which girls have scrolls spent on them, getting the scrolls the
// team needs back on the harem page by resetting skills.
//
// The tools for the girl list are in features/haremList, the number of owned
// girls in mechanics/haremSize.ts, what a run of the tools stores in
// mechanics/haremToolRun.ts.
//
// Depends on: HaremGirl.ts (individual girl data)
// Used by: Service/AutoLoopPageHandlers.ts
//
import { ConfigHelper } from "../../game/ConfigHelper";
import { HeroHelper } from "../../game/HeroHelper";
import { getHHVars } from "../../game/gameVars";
import { getPage } from "../../game/PageHelper";
import { setStoredValue } from "../../core/storage/storage";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { addNutakuSession, gotoPage } from "../../game/PageNavigationService";
import { logHHAuto } from "../../core/log/log";
import { getHHAjax } from "../../game/ajax";
import { HHStoredVarPrefixKey } from "../../config/HHStoredVars";
import { TK } from "../../config/StorageKeys";
import { KKHaremGirl } from "../../game/types/KKHaremGirl";
import {
    endHaremToolRun, stuffTeamSettings, toolAction, toolMode, toolSpentScrolls, toolTeam,
} from "../../mechanics/haremToolRun";
import type { TeamData } from "../../mechanics/TeamData";
import { HaremFilter } from "./HaremFilter";
import { HaremGirl } from "./HaremGirl";

export class Harem {
    static async run(): Promise<boolean>
    {
        try {
            const debugEnabled = true;
            const haremItem = toolAction.read();
            const haremGirlMode = toolMode.read();
            if (getPage() === ConfigHelper.getHHScriptVars("pagesIDWaifu")) {

                if (!!haremItem && haremGirlMode === 'team') {
                    HaremGirl.HaremDisplayGirlPopup(HaremGirl.SKILLS_TYPE, "Get scrolls", 1, 0);
                    if (debugEnabled) logHHAuto("Waifu page detected, get girls with skills");
                    const girlDictionary = getHHVars("girls_data_list");
                    const skilledGirls = Object.values(girlDictionary).filter((girl: any) => {
                        const skills: any[] = Object.values(girl.skill_tiers_info);
                        return Number(skills.reduce((accumulator, skill) => accumulator + (skill.skill_points_used || 0), 0)) > 0;
                    });
                    if (debugEnabled) logHHAuto('Found skilled girls: ' + skilledGirls.length);
                    const skilledGirlsScrolls = { 'mythic': {}, 'legendary': {}, 'epic': {}, 'rare': {}, 'common': {} } as any;

                    for (let index = 0; index < skilledGirls.length; index++) {
                        const girl: KKHaremGirl = skilledGirls[index] as KKHaremGirl;
                        const skills: any[] = Object.values(girl.skill_tiers_info);
                        const totalScrolls = Number(skills.reduce((accumulator, skill) => accumulator + (skill.skill_points_used || 0), 0));
                        const girlRarity = girl.rarity === 'starting' ? 'common' : girl.rarity; // Starting girl use common scrolls
                        skilledGirlsScrolls[girlRarity][girl.id_girl+""] = totalScrolls;
                    }
                    if (debugEnabled) logHHAuto("Found skilled girls: ", skilledGirlsScrolls);

                    toolSpentScrolls.write(skilledGirlsScrolls);
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHarem"));

                    return true;
                }
            } else if (getPage() === ConfigHelper.getHHScriptVars("pagesIDHarem")) {

                if (!!haremItem && haremGirlMode === 'team') {
                    const team = toolTeam.read() ?? {} as TeamData;
                    const teamSettings = (stuffTeamSettings.read() ?? {}) as any;
                    const skilledGirlsScrolls = toolSpentScrolls.read() ?? {};
                    const userFilter = false; // TODO add user filter to only display
                    let girlListDisplayed: any[];
                    let heroMoney = HeroHelper.getMoney();

                    if (userFilter && (team.scrolls_mythic > 0 || team.scrolls_legendary > 0 || team.scrolls_epic > 0 || team.scrolls_rare > 0 || team.scrolls_common > 0)) {
                        const haremFilter = new HaremFilter();
                        haremFilter.openFilter();
                        await sleep(randomInterval(200, 400)); // wait open

                        if (debugEnabled) logHHAuto('Reseting girl filters');
                        haremFilter.resetFilter();
                        await sleep(randomInterval(800, 1200)); // wait loading

                        if (debugEnabled) logHHAuto('selectOnlyOwnedGirls');
                        await haremFilter.selectOnlyOwnedGirls();
                        await sleep(randomInterval(200, 400));

                        if (debugEnabled) logHHAuto('selectSkilledGirls');
                        await haremFilter.selectSkilledGirls();
                        await sleep(randomInterval(800, 1200));

                        girlListDisplayed = Object.values(getHHVars("shared.GirlSalaryManager.girlsMap"));
                        if (girlListDisplayed.length >= 24) {
                            Harem.scrollToLastGirl();
                        }
                    }

                    const getScrolls = async (rarity: string) => {
                        HaremGirl.HaremDisplayGirlPopup(HaremGirl.SKILLS_TYPE, "resetting " + rarity, 7, 0);
                        logHHAuto('Get ' + rarity + ' scrolls needed: ' + (team as any)['scrolls_' + rarity]);
                        let scrollGot = 0;
                        const girls: { [id_girl: string]: number } = skilledGirlsScrolls[rarity];
                        for (const girlId in girls) {
                            if (team.girlIds.includes(Number(girlId))) {
                                if (debugEnabled) logHHAuto('Found ' + rarity + ' girl in team: (' + girlId + '), keep skilled');
                                continue;
                            }
                            const girlSkillNb = girls[girlId];
                            // common 5M per skill
                            const cost = girlSkillNb * 5000000;
                            if(teamSettings.moneyToKeep && (heroMoney - cost) < teamSettings.moneyToKeep) {
                                logHHAuto(`Not enough money to reset skills for ${rarity} girl (${girlId}) for ${girls[girlId]} scrolls for a cost of ${cost / 1000000}M. Player money: ${heroMoney}`);
                                continue;
                            }

                            logHHAuto(`Reset skills for ${rarity} girl (${girlId}) for ${girls[girlId]} scrolls for a cost of ${cost / 1000000}M. Player money: ${heroMoney}`);
                            const resetSuccess = await Harem.resetGirlSkills(Number(girlId));
                            if (resetSuccess) {
                                scrollGot += girls[girlId];
                                heroMoney -= cost;
                            } else {
                                return false;
                            }
                            if (scrollGot >= (team as any)['scrolls_' + rarity]) {
                                if (debugEnabled) logHHAuto('Got enough ' + rarity + ' scrolls, stop resetting');
                                break;
                            }
                        }
                        return true;
                    };

                    for (const rarity of ['mythic', 'legendary', 'epic', 'rare', 'common']) {
                        const needScrolls = (team as any)['scrolls_' + rarity] > 0;
                        const haveAlreadySkilledGirls = skilledGirlsScrolls[rarity] && Object.keys(skilledGirlsScrolls[rarity]).length > 0;
                        const userSelectedResetScrolls = teamSettings['reset' + rarity.charAt(0).toUpperCase() + rarity.slice(1) + 'Girls'] === true;
                        if (debugEnabled) logHHAuto(`For rarity ${rarity}, needScrolls: ${needScrolls}, haveAlreadySkilledGirls: ${haveAlreadySkilledGirls}, userSelectedResetScrolls: ${userSelectedResetScrolls}`);
                        if (needScrolls && haveAlreadySkilledGirls && userSelectedResetScrolls) {
                            if(!await getScrolls(rarity)){
                                logHHAuto(`Failed to get enough ${rarity} scrolls, stop process`);
                                break;
                            }
                        }
                    }

                    if (debugEnabled) logHHAuto('Finished getting scrolls, go to first girl');

                    const nextGirlId = team.girlIds[0] || -1;
                    if (nextGirlId >= 0) {
                        if (debugEnabled) logHHAuto('Go to first team girl (' + nextGirlId + ') remaining ' + (team.girlIds.length - 1) + ' girls');
                        gotoPage('/girl/' + nextGirlId, { resource: (HaremGirl.EQUIPMENT_TYPE) }, randomInterval(1500, 2500));
                        return true;
                    } else {
                        endHaremToolRun();
                    }
                }
            }

        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            const errName = err instanceof Error ? err.name : 'Error';
            logHHAuto(`ERROR: run harem auto: ${errName}, ${message}`);
            console.error(message);
            setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "true");
            endHaremToolRun();
        }
        return false;
    }

    static scrollToLastGirl() {
        try {
            $('.girls_list')[0].scrollTop = $('.girls_list')[0].scrollHeight;
        } catch { }
    }

    static resetGirlSkills(girlId: number): Promise<boolean> {
        return new Promise((resolve) => {
            const currentPage = window.location.pathname + window.location.search;
            // change referer
            window.history.replaceState(null, '', addNutakuSession('/girl/' + girlId + '?resource=skills') as string);
            var params1 = {
                action: "girl_skills_reset",
                id_girl: girlId
            };
            getHHAjax()!(params1, function (data: any) {
                // change referer
                window.history.replaceState(null, '', addNutakuSession(currentPage) as string);
                resolve(data.success || true);
            }, function (err: any) {
                logHHAuto('Error occured during girl skills reset', err);
                resolve(false);
            });
        });
    }
}
