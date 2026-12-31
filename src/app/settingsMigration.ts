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
import { defineState } from "../core/state/defineState";
import { playerDefaults } from "../core/state/playerDefaults";
import { booleanType, numberType } from "../core/state/stateTypes";
import { pathStrategy } from "../features/labyrinth/state";
import { migratedLabyPath } from "../features/labyrinth/plannedPath";
import { migrateBuyList, migrateSavedDefaults } from "../features/market/buyList";
import { boosterBuyList } from "../features/market/state";
import { girlFocus } from "../features/season/state";
import { wantedStars } from "../mechanics/loveRaids";

// The two retired settings are declared only so that their stored text can be
// read and deleted: storage.ts ignores a key that is not declared. They have no
// default on purpose. setDefaults creates every missing value that has one, so
// the key would be back right after its deletion, on every page load.

/** "Max Booster", replaced by the amounts in the buy list (#1844). */
const retiredMaxBooster = defineState({
    key: "Setting_maxBooster",
    kind: "setting",
    type: { ...numberType, valueType: "Long Integer" },
});

/** "Hard mode" of the labyrinth, replaced by the "Most red" path (#1581). */
const retiredHardMode = defineState({ key: "Setting_autoLabyHard", kind: "setting", type: booleanType });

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

/**
 * "Filter" said which boosters and "Max Booster" how many of each; the buy list
 * holds both. An entry that already has an amount is left alone.
 *
 * The player's own defaults are converted as well. A missing value is filled
 * from them, so an old "Max Booster" there would come back after every
 * deletion, and a reset would put a list without amounts into the field, which
 * buys nothing.
 */
function migrateBoosterAmounts(): void {
    const defaults = playerDefaults.read();
    const savedMax = defaults?.[retiredMaxBooster.key];
    const oldMax = retiredMaxBooster.readText();
    if (oldMax === undefined && savedMax === undefined) return;

    const max = oldMax ?? savedMax;
    const oldList = boosterBuyList.readText();
    // A missing list stays missing: setDefaults fills it from the player's
    // defaults, which an empty one written here would keep out.
    if (oldList !== undefined) {
        const list = migrateBuyList(oldList, max);
        if (list !== oldList) {
            boosterBuyList.write(list);
            logHHAuto(`Migrated boosters to buy: '${oldList}' + max ${max} -> '${list}'`);
        }
    }
    const newDefaults = migrateSavedDefaults(defaults, boosterBuyList.key, retiredMaxBooster.key);
    if (newDefaults !== null) {
        playerDefaults.write(newDefaults);
        logHHAuto("Migrated boosters to buy in the saved defaults too.");
    }
    retiredMaxBooster.clear();
}

function migrateHardMode(): void {
    const hardMode = retiredHardMode.readText();
    if (hardMode === undefined) return;
    const path = migratedLabyPath(hardMode, pathStrategy.readText());
    if (path !== null) {
        pathStrategy.write(path);
        logHHAuto(`Migrated Labyrinth Hard mode -> path '${path}'`);
    }
    retiredHardMode.clear();
}

export function migrateOldSettings(): void {
    migrateWantedStars();
    migrateGirlFocus();
    migrateBoosterAmounts();
    migrateHardMode();
}
