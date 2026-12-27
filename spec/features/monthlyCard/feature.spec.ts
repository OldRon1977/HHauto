// These declare the settings behind the inputs.
import "../../../src/features/league/state";
import "../../../src/features/pantheon/state";
import "../../../src/features/pentaDrill/state";
import "../../../src/features/season/state";
import "../../../src/features/troll/state";
import "../../../src/mechanics/questNeeds";
import { monthlyCard } from "../../../src/features/monthlyCard/feature";
import { findFieldPattern } from "../../../src/ui/menu/menuValues";
import { MockHelper } from "../../testHelpers/MockHelpers";

// Every energy as a diamond card has it.
const DIAMOND = {
    fight: { amount: 20, max: 60 },
    kiss: { amount: 20, max: 50 },
    drill: { amount: 20, max: 50 },
    quest: { amount: 20, max: 300 },
    challenge: { amount: 20, max: 30 },
    worship: { amount: 20, max: 30 },
};

describe("monthlyCard.readInputPatterns", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        MockHelper.mockDomain("www.hentaiheroes.com");
        MockHelper.mockHeroLevel(500);
    });

    afterEach(restoreLocation);

    it("is empty while the page has no energies", () => {
        expect(monthlyCard.readInputPatterns()).toEqual({});
    });

    it("reads each energy for its own thresholds", () => {
        MockHelper.mockGameGlobals({ heroLevel: 500, energies: DIAMOND });

        expect(monthlyCard.readInputPatterns()).toEqual({
            autoTrollThreshold: "[1-5]?[0-9]",
            autoTrollRunThreshold: "60|[1-5]?[0-9]",
            autoSeasonThreshold: "[1-4]?[0-9]",
            autoSeasonRunThreshold: "50|[1-4]?[0-9]",
            autoPentaDrillThreshold: "[1-4]?[0-9]",
            autoPentaDrillRunThreshold: "50|[1-4]?[0-9]",
            autoQuestThreshold: "[1-2][0-9][0-9]|[1-9]?[0-9]",
            autoLeaguesThreshold: "2[0-9]|1[0-9]|[0-9]",
            autoLeaguesRunThreshold: "30|[1-2][0-9]|[0-9]",
            autoPantheonThreshold: "[1-2][0-9]|[0-9]",
            autoPantheonRunThreshold: "30|[1-2][0-9]|[0-9]",
        });
    });

    it("names only inputs the menu has a pattern for", () => {
        MockHelper.mockGameGlobals({ heroLevel: 500, energies: DIAMOND });

        const withoutPattern = Object.keys(monthlyCard.readInputPatterns())
            .filter((input) => findFieldPattern(input) === undefined);
        expect(withoutPattern).toEqual([]);
    });

    it("leaves out an activity the game does not have", () => {
        // Horny Heroes has no pantheon.
        MockHelper.mockDomain("www.hornyheroes.com");
        MockHelper.mockGameGlobals({ heroLevel: 500, energies: { fight: DIAMOND.fight, worship: DIAMOND.worship } });

        expect(monthlyCard.readInputPatterns()).toEqual({
            autoTrollThreshold: "[1-5]?[0-9]",
            autoTrollRunThreshold: "60|[1-5]?[0-9]",
        });
    });

    it("keeps what it has read before the hero data breaks off", () => {
        MockHelper.mockGameGlobals({ heroLevel: 500, energies: { fight: DIAMOND.fight, quest: DIAMOND.quest } });
        unsafeWindow.shared!.Hero!.energies.kiss = null as never;

        expect(monthlyCard.readInputPatterns()).toEqual({
            autoTrollThreshold: "[1-5]?[0-9]",
            autoTrollRunThreshold: "60|[1-5]?[0-9]",
        });
    });
});
