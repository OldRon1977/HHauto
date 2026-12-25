// contestPage.ts -- the elements of the contests page (activities.html?tab=contests).

/** The claim buttons of the ended contests, one per contest. */
export function findContestClaimButtons(): JQuery<HTMLElement> {
    return $(".contest .ended button[rel='claim']");
}

/** The text of the first match, undefined when the page has none. */
function readFirstText(selector: string): string | undefined {
    const matches = $(selector);
    return matches.length > 0 ? matches.first().text() : undefined;
}

export function readNextContestText(): string | undefined {
    return readFirstText("#contests .next_contest .contest_timer span");
}

export function readContestRemainingText(): string | undefined {
    return readFirstText("#contests .contest .in_progress .contest_timer .text span");
}
