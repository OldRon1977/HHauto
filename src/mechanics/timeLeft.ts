// timeLeft.ts -- the text the player reads for a timer.
import { toHHMMSS } from "../core/timers/duration";
import { getSecondsLeft, getTimer } from "../core/timers/timers";
import { canCollectCompetitionActive } from "./contestWait";

/** The timers of activities that stop while the script waits for a contest. */
const TIMERS_WAITING_FOR_CONTEST = [
    'nextPachinkoTime', 'nextPachinko2Time', 'nextPachinkoEquipTime', 'nextSeasonTime', 'nextLeaguesTime',
    'nextChampionTime', 'nextClubChampionTime', 'nextLabyrinthTime', 'nextPentaDrillTime', 'nextPantheonTime',
];

/** What the player reads for a timer: the time left, or why there is none. */
export function getTimeLeft(name: string): string {
    const secondsLeft = getSecondsLeft(name);
    if (getTimer(name) !== -1 && secondsLeft > 0) return toHHMMSS(secondsLeft);
    if (!canCollectCompetitionActive() && TIMERS_WAITING_FOR_CONTEST.includes(name)) return "Wait for contest";
    return getTimer(name) === -1 ? "No timer" : "Time's up!";
}
