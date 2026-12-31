// timeUnitLabels.ts
//
// The letters the game puts behind the numbers of its timers ("2d 5h", in
// French "2j 5h"), from the texts of the page (Phoenix.__.DateTime). They are
// read once, while the script loads. Imports nothing, so that no other file
// can come first.
//
// Used by: timerText.ts (convertTimeToInt), features/placeOfPower (the stay)

export interface TimeUnitLabels {
    days: string;
    hours: string;
    minutes: string;
    seconds: string;
}

/** The labels of the page; the English ones on a page without Phoenix. */
export function readTimeUnitLabels(): TimeUnitLabels {
    const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    if (!page.Phoenix) {
        return { days: "d", hours: "h", minutes: "m", seconds: "s" };
    }
    const texts = page.Phoenix.__.DateTime;
    return {
        days: texts.time_short_days,
        hours: texts.time_short_hours,
        minutes: texts.time_short_min,
        seconds: texts.time_short_sec,
    };
}

export const timeUnitLabels = readTimeUnitLabels();
