// clubPage.ts -- the elements of the club page (clubs.html).

/** Whether the champions tab is the one shown. */
export function isClubChampionTabOpen(): boolean {
    return $("div.club-champion-members-challenges:visible").length === 1;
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
