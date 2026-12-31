// teamScrolls.ts -- the first steps of a team run: noting on the waifu page the
// scrolls spent on each girl, getting back on the harem page those the team needs.

import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readWaifuPageGirlSkills, resetGirlSkills } from "../../game/girlSkills";
import { HeroHelper } from "../../game/HeroHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { getPage } from "../../game/PageHelper";
import {
    endHaremToolRun, stuffTeamSettings, toolAction, toolMode, toolSpentScrolls, toolTeam,
    type SpentScrolls, type StuffTeamSettings,
} from "../../mechanics/haremToolRun";
import { showToolMessage } from "../../mechanics/haremToolMessage";
import type { TeamData } from "../../mechanics/TeamData";

const RARITIES = ['mythic', 'legendary', 'epic', 'rare', 'common'] as const;
type Rarity = typeof RARITIES[number];

/** What resetting one scroll costs. */
const COST_PER_SCROLL = 5_000_000;

/** True when the run goes on to another page. */
export async function continueTeamRun(getText: GetText): Promise<boolean> {
    try {
        if (!toolAction.read() || toolMode.read() !== 'team') return false;
        const page = getPage();
        if (page === ConfigHelper.getHHScriptVars("pagesIDWaifu")) return noteSpentScrolls(getText);
        if (page === ConfigHelper.getHHScriptVars("pagesIDHarem")) return await collectScrolls(getText);
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const errName = err instanceof Error ? err.name : 'Error';
        logHHAuto(`ERROR: run harem auto: ${errName}, ${message}`);
        console.error(message);
        endHaremToolRun();
    }
    return false;
}

function noteSpentScrolls(getText: GetText): boolean {
    showToolMessage(getText, 'skills', "Get scrolls", 1);
    logHHAuto("Waifu page detected, get girls with skills");
    const skilledGirls = readWaifuPageGirlSkills().filter((girl) => girl.spentScrolls > 0);
    logHHAuto('Found skilled girls: ' + skilledGirls.length);

    const spent: SpentScrolls = { mythic: {}, legendary: {}, epic: {}, rare: {}, common: {} };
    for (const { id, rarity, spentScrolls } of skilledGirls) {
        // Starting girls use common scrolls.
        spent[rarity === 'starting' ? 'common' : rarity][id] = spentScrolls;
    }
    logHHAuto("Found skilled girls: ", spent);

    toolSpentScrolls.write(spent);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHarem"));
    return true;
}

async function collectScrolls(getText: GetText): Promise<boolean> {
    const team = toolTeam.read() ?? {} as TeamData;
    const settings: Partial<StuffTeamSettings> = stuffTeamSettings.read() ?? {};
    const spent: SpentScrolls = toolSpentScrolls.read() ?? {};
    let money = HeroHelper.getMoney();

    for (const rarity of RARITIES) {
        const needScrolls = team[`scrolls_${rarity}`] > 0;
        const haveAlreadySkilledGirls = spent[rarity] && Object.keys(spent[rarity]).length > 0;
        const userSelectedResetScrolls = settings[resetSetting(rarity)] === true;
        logHHAuto(`For rarity ${rarity}, needScrolls: ${needScrolls}, haveAlreadySkilledGirls: ${haveAlreadySkilledGirls}, userSelectedResetScrolls: ${userSelectedResetScrolls}`);
        if (!needScrolls || !haveAlreadySkilledGirls || !userSelectedResetScrolls) continue;

        showToolMessage(getText, 'skills', "resetting " + rarity, 7);
        const result = await resetGirls(rarity, spent[rarity], team, settings.moneyToKeep, money);
        money = result.money;
        if (!result.ok) {
            logHHAuto(`Failed to get enough ${rarity} scrolls, stop process`);
            break;
        }
    }

    logHHAuto('Finished getting scrolls, go to first girl');

    const nextGirlId = team.girlIds[0] || -1;
    if (nextGirlId < 0) {
        endHaremToolRun();
        return false;
    }
    logHHAuto('Go to first team girl (' + nextGirlId + ') remaining ' + (team.girlIds.length - 1) + ' girls');
    gotoPage('/girl/' + nextGirlId, { resource: 'equipment' }, randomInterval(1500, 2500));
    return true;
}

function resetSetting(rarity: Rarity) {
    return `reset${rarity.charAt(0).toUpperCase() + rarity.slice(1) as Capitalize<Rarity>}Girls` as const;
}

/** Resets girls outside the team until the scrolls are enough; not ok after a failed reset. */
async function resetGirls(
    rarity: Rarity,
    girls: Record<string, number>,
    team: TeamData,
    moneyToKeep: string | undefined,
    money: number,
): Promise<{ ok: boolean, money: number }> {
    const needed = team[`scrolls_${rarity}`];
    // The player may write the number with spaces. An empty field keeps nothing back.
    const reserveText = (moneyToKeep ?? '').replace(/\s/g, '');
    const reserve = reserveText === '' ? -Infinity : Number(reserveText);
    logHHAuto('Get ' + rarity + ' scrolls needed: ' + needed);
    let scrollsGot = 0;
    for (const girlId in girls) {
        if (team.girlIds.includes(Number(girlId))) {
            logHHAuto('Found ' + rarity + ' girl in team: (' + girlId + '), keep skilled');
            continue;
        }
        const scrolls = girls[girlId];
        const cost = scrolls * COST_PER_SCROLL;
        const details = `for ${rarity} girl (${girlId}) for ${scrolls} scrolls for a cost of ${cost / 1000000}M. Player money: ${money}`;
        // A text that is no number is a limit nobody knows: nothing is spent.
        if (Number.isNaN(reserve) || money - cost < reserve) {
            logHHAuto(`Not enough money to reset skills ${details}. Money to keep: ${moneyToKeep}`);
            continue;
        }

        logHHAuto(`Reset skills ${details}`);
        if (!await resetGirlSkills(Number(girlId))) return { ok: false, money };
        scrollsGot += scrolls;
        money -= cost;
        if (scrollsGot >= needed) {
            logHHAuto('Got enough ' + rarity + ' scrolls, stop resetting');
            break;
        }
    }
    return { ok: true, money };
}
