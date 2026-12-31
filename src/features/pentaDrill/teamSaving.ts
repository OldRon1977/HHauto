// teamSaving.ts -- builds the teams on their edit page, keeps the player's own
// ones and brings them back.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { checkTimer, clearTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import {
    readArenaTeams, readCandidates, readEditedTeams, saveTeams, type PentaDrillTeam,
} from "../../game/pentaDrillPage";
import { isAwakeningHopeless, readKnownGems } from "../../mechanics/girlAwakening";
import {
    awakenGirlsEnabled, buildRequestedAtMs, buildTeamsEnabled, lastSwap, levelChoice, rarityChoice, teamKeeps, xpTrainingEnabled,
} from "./state";
import { areSameTeams, buildTeams } from "./teamBuild";

/** While it runs, the script does not go to the edit page. */
const BUILD_TIMER = "nextPentaDrillBuildTime";
/** The edit page has to open within this time, or the visit is the player's own. */
const REQUEST_EXPIRES_MS = 2 * 60_000;
/** A girl who is back in the teams so soon after her swap never left them. */
const SWAP_TAKES_EFFECT_MS = 10 * 60_000;
/** Time to read the game's error popup before the reload removes it. */
const REFUSAL_SHOWN_MS = 5_000;

const goToArena = () => gotoPage(ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"));
const waitAnHour = () => setTimer(BUILD_TIMER, randomInterval(60 * 60, 65 * 60));

export function isBuildDue(): boolean {
    return xpTrainingEnabled.read() && buildTeamsEnabled.read() && checkTimer(BUILD_TIMER);
}

/** The timer runs from here, so an edit page that does not open costs one attempt an hour. */
export function goToTeamBuild(): void {
    logHHAuto("PentaDrill : going to replace the girls who gain no experience.");
    waitAnHour();
    buildRequestedAtMs.write(nowMs());
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDEditPentaDrillTeam"), { team_slot: 1 });
}

export function isBuildRequested(): boolean {
    const atMs = buildRequestedAtMs.read();
    return atMs !== undefined && nowMs() - atMs < REQUEST_EXPIRES_MS;
}

/** On the edit page: swaps, saves and goes back to the arena. */
export function buildAndSave(): void {
    buildRequestedAtMs.clear();
    const teams = readEditedTeams();
    const girls = readCandidates();
    if (!teams || girls.length === 0) {
        logHHAuto("PentaDrill : can't read the teams on their edit page, next try in an hour.");
        goToArena();
        return;
    }
    const last = lastSwap.read();
    if (last && nowMs() - last.atMs < SWAP_TAKES_EFFECT_MS && teams.some((team) => team.girls.some((id) => last.out.includes(id)))) {
        logHHAuto("PentaDrill : the last swap is not in the teams, next try in an hour.");
        lastSwap.clear();
        goToArena();
        return;
    }

    const build = buildTeams(teams, girls, {
        rarity: rarityChoice.read(),
        level: levelChoice.read(),
        canBeAwakened: (girl) => awakenGirlsEnabled.read() && !isAwakeningHopeless(girl),
        gems: readKnownGems(),
    });
    if (build.left > 0) logHHAuto(`PentaDrill : nobody left to replace ${build.left} girl(s) without experience.`);
    if (build.swaps.length === 0) {
        goToArena();
        return;
    }
    for (const swap of build.swaps) {
        logHHAuto(`PentaDrill : ${swap.in.name} (${swap.in.rarity}, level ${swap.in.level}) `
            + `replaces ${swap.out.name} (${swap.out.rarity}, level ${swap.out.level}).`);
    }

    // Before the request: the answer may get lost although the game has saved.
    keepOriginal(teams, build.teams);
    lastSwap.write({ atMs: nowMs(), out: build.swaps.map((swap) => swap.out.id) });
    autoLoopEnabled.write(false);
    saveTeams(build.teams, () => {
        logHHAuto(`PentaDrill : teams saved, ${build.swaps.length} girl(s) replaced.`);
        // With somebody left over the next visit would find nobody either.
        if (build.left === 0) clearTimer(BUILD_TIMER);
        goToArena();
    }, goToArena);
}

/** One entry per account: several may share a browser. */
const readKey = (teams: readonly PentaDrillTeam[]) => String(teams[0].id);

/** Teams the script has not saved itself are the player's own. */
function keepOriginal(current: PentaDrillTeam[], next: PentaDrillTeam[]): void {
    const keeps = teamKeeps.read() ?? {};
    const keep = keeps[readKey(current)];
    const isOwnWork = keep?.saved.some((teams) => areSameTeams(teams, current)) === true;
    teamKeeps.write({
        ...keeps,
        [readKey(current)]: { original: isOwnWork ? keep.original : current, saved: [current, next] },
    });
}

/** In the arena: the player's teams from before the first swap, undefined without any. */
export function readOriginalTeams(): PentaDrillTeam[] | undefined {
    const current = readArenaTeams();
    if (!current) return undefined;
    const original = teamKeeps.read()?.[readKey(current)]?.original;
    return original?.every(({ id }) => current.some((team) => team.id === id)) ? original : undefined;
}

/** Switches the building off as well, or the next fight would swap the girls again. */
export function restoreOriginalTeams(): void {
    const original = readOriginalTeams();
    if (!original) return;
    logHHAuto("PentaDrill : bringing back the player's own teams.");
    autoLoopEnabled.write(false);
    saveTeams(original, () => {
        buildTeamsEnabled.write(false);
        lastSwap.clear();
        const { [readKey(original)]: _restored, ...others } = teamKeeps.read() ?? {};
        teamKeeps.write(others);
        safeReload();
    }, () => safeReload(REFUSAL_SHOWN_MS));
}
