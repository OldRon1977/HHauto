import { GIRL_GEAR_MAX_LEVEL, girlUpgradePageUrl, parseRequirement } from "../../src/game/gearUpgradePage";

// upgradePageUrl has no test here: that the page wants a worn item under
// id_member_item_equipped is a claim about the page, checked in
// scripts/live-check.

describe('parseRequirement', () => {
    it('reads both numbers the upgrade page prints', () => {
        expect(parseRequirement('Materials LVL. 1 Until lvl.2: 20 Until lvl.20: 1555'))
            .toEqual({ toNextLevel: 20, toMaxLevel: 1555 });
    });

    it('handles thousands separators', () => {
        expect(parseRequirement('Until lvl.3: 23 Until lvl.20: 1,535'))
            .toEqual({ toNextLevel: 23, toMaxLevel: 1535 });
    });

    // At level 19 the page prints "Until lvl.20: 204" twice, because the next
    // level and the cap are the same one. Reading only the cap out of that
    // left the next-level figure null and the log saying "?".
    it('reads a doubled line one level below the cap as both figures', () => {
        expect(parseRequirement('Until lvl.20: 204 Until lvl.20: 204'))
            .toEqual({ toNextLevel: 204, toMaxLevel: 204 });
    });

    it('returns nulls rather than guesses when the page says nothing', () => {
        expect(parseRequirement('nothing here')).toEqual({ toNextLevel: null, toMaxLevel: null });
    });

    // Measured on /girl-equipment-upgrade.html, a level 1 item.
    it('takes the level 10 line as the cap on the girl page', () => {
        expect(parseRequirement('Until lvl.2: 8 Until lvl.10: 216', GIRL_GEAR_MAX_LEVEL))
            .toEqual({ toNextLevel: 8, toMaxLevel: 216 });
    });
});

describe('girlUpgradePageUrl', () => {
    it('uses the parameter the game uses for a worn girl item', () => {
        expect(girlUpgradePageUrl(42)).toBe('/girl-equipment-upgrade.html?id_girl_armor_equipped=42');
    });
});
