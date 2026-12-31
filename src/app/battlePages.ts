// battlePages.ts -- the pages the game shows after a fight, and the features
// that lead back from them to where their next fight starts.
//
// The blocks that fight leave these pages to handleGenericBattle: the reward of
// a troll fight has to be read there first. Otherwise the shards of a girl never
// reach 100 in storage, and the script fights for a girl already won (#1740).

import { logHHAuto } from "../core/log/log";
import { labyrinth } from "../features/labyrinth/feature";
import { league } from "../features/league/feature";
import { pantheon } from "../features/pantheon/feature";
import { pentaDrill } from "../features/pentaDrill/feature";
import { season } from "../features/season/feature";
import { troll } from "../features/troll/feature";
import { ConfigHelper } from "../game/ConfigHelper";
import type { AppBlock } from "./AppBlock";

interface BattlePage {
    /** The name of the page id in the script variables. */
    pageId: string;
    feature: { leaveBattlePage: () => void };
}

const BATTLE_PAGES: BattlePage[] = [
    { pageId: "pagesIDLeagueBattle", feature: league },
    { pageId: "pagesIDTrollBattle", feature: troll },
    // The game shows season fights on either page.
    { pageId: "pagesIDSeasonBattle", feature: season },
    { pageId: "pagesIDPvpArena", feature: season },
    { pageId: "pagesIDPentaDrillBattle", feature: pentaDrill },
    { pageId: "pagesIDPantheonBattle", feature: pantheon },
    { pageId: "pagesIDLabyrinthBattle", feature: labyrinth },
];

const findBattlePage = (page: string): BattlePage | undefined =>
    BATTLE_PAGES.find(({ pageId }) => ConfigHelper.getHHScriptVars(pageId) === page);

export function isBattlePage(page: string): boolean {
    return findBattlePage(page) !== undefined;
}

/** Stays on the page when the feature that fought there is switched off. */
export function leaveBattlePage(page: string): void {
    logHHAuto("On battle page.");
    findBattlePage(page)?.feature.leaveBattlePage();
}

/** Takes the page a fight ends on from whichever block has fought. */
export const afterFight: AppBlock = {
    id: "handleGenericBattle",
    minIntervalMs: 2_000,
    action: "doBattle",
    requiresAutoLoop: true,
    isReady: ({ busy, canCollectCompetitionActive, currentPage }) =>
        !busy && canCollectCompetitionActive && isBattlePage(currentPage),
    execute: (context) => {
        context.busy = true;
        leaveBattlePage(context.currentPage);
    },
};
