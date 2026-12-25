// missionsPage.ts -- the elements and data of the missions page
// (activities.html?tab=missions).

/** What the game keeps for one mission. */
export interface MissionData {
    duration: number | string;
    /** Null for a mission that has not been started. */
    remaining_time: number | null;
    /** The price in kobans to finish at once; null for a finished mission. */
    remaining_cost: number | string | null;
}

export function findMissions(): JQuery<HTMLElement> {
    return $(".mission_object");
}

export function readMissionData(mission: HTMLElement): MissionData {
    // Not $(mission).data("d"): that reads the data attributes as well.
    return $.data(mission).d;
}

export function isProgressBarHidden(mission: HTMLElement): boolean {
    return $('.finish_in_bar[style*="display:none;"], .finish_in_bar[style*="display: none;"]', mission).length > 0;
}

export function findRewardSlots(mission: HTMLElement) {
    return mission.querySelectorAll(".slot");
}

export function readRewardItemData(slot: Element): unknown {
    return $.data(slot).d;
}

export function findMissionStartButton(mission: HTMLElement): JQuery<HTMLElement> {
    return $(mission).find("button:visible[rel='mission_start']").first();
}

export function findMissionClaimButtons(): JQuery<HTMLElement> {
    return $(".mission_button button:visible[rel='claim']");
}

export function hasEndGift(): boolean {
    return $("#missions .end_gift:visible").length > 0;
}

export function findEndGiftButtons(): JQuery<HTMLElement> {
    return $("#missions .end_gift button:visible");
}

/** The countdown to the next missions, "" when the page has none. */
export function readNewMissionsText(): string {
    return $('.end-gift-timer span[rel="expires"],.after_gift .new-missions-timer span[rel="expires"]').first().text();
}

/** The classes by which the game makes room for an ad above the missions. */
export function removeMissionsAdHeight(): void {
    if ($("#missions #ad_activities").length) {
        $("#missions .missions_wrap").removeClass("height-for-ad").removeClass("height-with-ad");
    }
}
