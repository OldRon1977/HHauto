// settingsMigration.ts -- turns settings of older versions into today's.
//
// Runs on every page load and before the defaults are set: an old text fails
// the check there and would be reset, and with it the player's choice. An
// imported settings file can bring an old text back at any time, so nothing
// remembers that a migration is done; each one leaves today's texts alone.
//
// Every old text is read with readText(), because read() gives the default for a
// text it does not know.
import { logHHAuto } from "../core/log/log";
import { girlFocus } from "../features/season/state";
import { wantedStars } from "../mechanics/loveRaids";

type WantedStars = ReturnType<typeof wantedStars.read>;
type GirlFocus = ReturnType<typeof girlFocus.read>;

const STARS_BY_OLD_TEXT = new Map<string | undefined, WantedStars>([
    // The switch "mythic only".
    ["true", "exact5"], ["false", "off"],
    // The place in the list.
    ["1", "exact3"], ["2", "exact5"], ["4", "exact5"],
    // The number of stars.
    ["0", "off"], ["3", "exact3"], ["5", "exact5"], ["6", "exact5"],
]);

// The switch "ignore if no event girls" fought for girls and skins.
const FOCUS_BY_OLD_TEXT = new Map<string | undefined, GirlFocus>([["true", "girlAndSkin"], ["false", "off"]]);

function migrateWantedStars(): void {
    const oldText = wantedStars.readText();
    const stars = STARS_BY_OLD_TEXT.get(oldText);
    if (stars === undefined) return;
    wantedStars.write(stars);
    logHHAuto(`Migrated +Raid Stars value '${oldText}' → '${stars}'`);
}

function migrateGirlFocus(): void {
    const oldText = girlFocus.readText();
    const focus = FOCUS_BY_OLD_TEXT.get(oldText);
    if (focus === undefined) return;
    girlFocus.write(focus);
    logHHAuto(`Migrated Season focus value '${oldText}' → '${focus}'`);
}

export function migrateOldSettings(): void {
    migrateWantedStars();
    migrateGirlFocus();
}
