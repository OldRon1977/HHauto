// entrance.ts -- begins a labyrinth: the difficulty and the squad.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { setTimer } from "../../core/timers/timers";
import {
    findDifficultyConfirmButton,
    findOpenDifficulties,
    findOpenDifficulty,
    findSquadAutoFillButton,
    findSquadConfirmButton,
    LabyrinthDifficulty,
} from "../../game/labyrinthEntrancePage";
import { difficultyIndex } from "./state";

/** In the order of LABY_DIFFICULTY. */
const DIFFICULTIES: LabyrinthDifficulty[] = ['easy', 'normal', 'hard'];

/** Takes the only open difficulty, or the one of the menu. False leaves the choice to the player. */
export async function chooseDifficulty(): Promise<boolean> {
    const open = findOpenDifficulties();
    if (open.length === 1) {
        logHHAuto(`On Labyrinth entrance page, only one difficulty available, ${open.text().trim()}, select it.`);
        return confirmDifficulty(open);
    }
    const wanted = DIFFICULTIES[difficultyIndex.read()];
    const button = findOpenDifficulty(wanted);
    if (button.length === 1) {
        logHHAuto(`On Labyrinth entrance page, selecting ${wanted} difficulty.`);
        return confirmDifficulty(button);
    }
    logHHAuto(`On Labyrinth entrance page, ${wanted} difficulty not available, manual selection needed.`);
    setTimer('nextLabyrinthTime', randomInterval(600, 700));
    return false;
}

async function confirmDifficulty(button: JQuery<HTMLElement>): Promise<boolean> {
    button.trigger('click');
    await sleep(randomInterval(200, 400));
    findDifficultyConfirmButton().trigger('click');
    await sleep(randomInterval(2000, 4000));
    return true;
}

/** Lets the game choose the squad. */
export async function chooseSquad(): Promise<boolean> {
    logHHAuto("On Labyrinthpool select.");
    findSquadAutoFillButton().trigger('click');
    await sleep(randomInterval(200, 400));
    findSquadConfirmButton().trigger('click');
    return true;
}
