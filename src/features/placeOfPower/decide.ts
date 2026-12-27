// decide.ts -- which girls go into a place of power, and whether the stay is too long.

export interface PlaceGirl {
    id: number;
    power: number;
}

/** Takes girls from the end of the list while their power fits into what is left. */
export function fillPower(power: number, girls: readonly PlaceGirl[]): PlaceGirl[] {
    const selected: PlaceGirl[] = [];
    let powerRemaining = power;
    for (let i = girls.length - 1; i >= 0; i--) {
        const girl = girls[i];
        if (girl.power <= powerRemaining) {
            selected.push(girl);
            powerRemaining -= girl.power;
        }
    }
    return selected;
}

/** Scores a team to prefer efficient ones (fewer girls) over just the fastest. */
export function scoreTeam(powerNeeded: number, team: readonly PlaceGirl[]): number {
    let teamPower = 0;
    team.forEach((girl) => {
        teamPower += girl.power;
    });
    const xValue = teamPower / powerNeeded;
    return Math.min(1, ((xValue) * ((1 / Math.sqrt(team.length)) + 0.28)));
}

/** Fills the power once per starting point and keeps the best score; a tie keeps the earlier one. */
export function chooseGirls(powerNeeded: number, girls: readonly PlaceGirl[]): PlaceGirl[] {
    let bestScore = 0;
    let chosen: PlaceGirl[] = [];
    for (let i = girls.length - 1; i >= 0; i--) {
        const team = fillPower(powerNeeded, girls.slice(0, i + 1));
        // An empty team scores NaN and so never wins.
        const score = scoreTeam(powerNeeded, team);
        if (score > bestScore) {
            bestScore = score;
            chosen = team;
        }
    }
    return chosen;
}

/** The needed power from a text like "0/1.5k". */
export function parsePowerNeeded(text: string): number {
    const needed = text.substring(text.indexOf("/") + 1);
    if (needed.includes("k") || needed.includes("K")) return Math.round(parseFloat(needed) * 1000);
    if (needed.includes("m") || needed.includes("M")) return Math.round(parseFloat(needed) * 1000000);
    return parseInt(needed);
}

/** More than 9 h 30 min remaining, or any days. */
export function isStayTooLong(remainingText: string): boolean {
    const hoursAt = remainingText.indexOf("h");
    const minutesAt = remainingText.indexOf("m");
    // A unit at position 0 counts as 9 h or 59 min; a missing one reads as NaN.
    const hours = hoursAt ? parseInt(remainingText.substring(hoursAt - 2, hoursAt)) : 9;
    const minutes = minutesAt ? parseInt(remainingText.substring(minutesAt - 2, minutesAt)) : 59;
    return remainingText.includes("d") || hours > 9 || (hours === 9 && minutes > 30);
}
