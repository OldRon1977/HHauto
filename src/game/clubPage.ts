// clubPage.ts -- the elements of the club page (clubs.html).

/** Whether the champions tab is the one shown. */
export function isClubChampionTabOpen(): boolean {
    return $("div.club-champion-members-challenges:visible").length === 1;
}

export function findChampionsTab(): JQuery<HTMLElement> {
    return $("#club_champions_tab");
}

/** The row of the player in the challenges; there is none before the first fight. */
export function findPlayerRows(): JQuery<HTMLElement> {
    return $("div.club-champion-members-challenges .player-row");
}

/** The tickets the player has used on this champion; 0 without a row. */
export function readTicketsUsed(): number {
    const cells = $("div.club-champion-members-challenges .player-row .data-column:nth-of-type(3)");
    return cells.length > 0 ? Number(cells[0].innerText.replace(/[^0-9]/gi, "")) : 0;
}

function readCountdown(selector: string): string | undefined {
    const countdown = $(selector);
    return countdown.length > 0 ? countdown.text() : undefined;
}

/** The countdown while the team rests; undefined without one. */
export function readTeamRestTimeLeft(): string | undefined {
    return readCountdown('div.club_champions_details_container div.team_rest_timer span[rel="timer"]');
}

/** The countdown while the champion rests; undefined without one. */
export function readChampionRestTimeLeft(): string | undefined {
    return readCountdown('div.club_champions_details_container div.champion_rest_timer span[rel="expires"]');
}

export function hasGirlReward(): boolean {
    return $("#club_champions .club_champions_rewards_container .slot.slot_girl_shards").length > 0;
}

export function findTeamCooldownSkipButtons(): JQuery<HTMLElement> {
    return $("button.orange_button_L.btn_skip_team_cooldown");
}

export function findChampionCooldownSkipButtons(): JQuery<HTMLElement> {
    return $("button.orange_button_L.btn_skip_champion_cooldown");
}

export function findChallengeContainers(): JQuery<HTMLElement> {
    return $(".challenge_container");
}
