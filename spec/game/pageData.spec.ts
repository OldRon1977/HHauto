import {
    readArenaHero,
    readArenaOpponents,
    readArmorInventory,
    readHasContestsData,
    readJQuery,
    readNutakuData,
    readGameTables,
    readGemsAmount,
    readGirlIdOnPage,
    readGirlOnPage,
    readItemToUpgrade,
    readMegaEventTheme,
    readTeams,
    readContestsTimer,
    readCurrentEvent,
    readDailyGoals,
    readEventData,
    readGirlSquad,
    readLeagueTier,
    readLoveRaids,
    readPentaDrillData,
    readPentaDrillOpponents,
    readPrices,
    readSeasonalEvent,
    readSeasonMojo,
    readSeasonSecondsLeft,
} from "../../src/game/pageData";

describe("pageData", () => {
    const page = unsafeWindow as unknown as Record<string, unknown>;

    const readers: [string, () => unknown, unknown, unknown][] = [
        ["season_sec_untill_event_end", readSeasonSecondsLeft, 7, 6],
        ["hero_data", readArenaHero, { current_season_mojo: 3 }, { current_season_mojo: 4 }],
        ["opponents", readArenaOpponents, [{}], []],
        ["season_mojo_s", readSeasonMojo, "5", "6"],
        ["penta_drill_data", readPentaDrillData, { cycle_data: {} }, {}],
        ["opponents_list", readPentaDrillOpponents, [{}], []],
        ["current_tier_number", readLeagueTier, 2, 3],
        ["hh_prices", readPrices, { kiss_cost_per_minute: 1 }, {}],
        ["event_data", readEventData, { girls: [] }, {}],
        ["current_event", readCurrentEvent, { girls: [] }, {}],
        ["love_raids", readLoveRaids, [{}], []],
        ["contests_timer", readContestsTimer, { duration: 9 }, {}],
        ["daily_goals_list", readDailyGoals, [{}], []],
        ["girl_squad", readGirlSquad, [{ remaining_ego_percent: 50 }], []],
        ["GT", readGameTables, { colors: { FF0: "Blond" } }, {}],
        ["teams_data", readTeams, { "1": { girls_ids: [1] } }, {}],
        ["item_to_upgrade", readItemToUpgrade, { level: 3 }, {}],
        ["girl", readGirlOnPage, { level: 5 }, {}],
        ["id_girl", readGirlIdOnPage, "7", 8],
        ["player_gems_amount", readGemsAmount, { fire: { amount: 2 } }, {}],
        ["mega_event_theme", readMegaEventTheme, "summer", "winter"],
        ["has_contests_datas", readHasContestsData, [{}], []],
        ["hh_nutaku", readNutakuData, {}, { id: 2 }],
    ];

    const seasonalGlobals = [
        "seasonal_event_active",
        "seasonal_time_remaining",
        "mega_event_active",
        "mega_event_time_remaining",
    ];

    afterEach(() => {
        for (const [name] of readers) delete page[name];
        for (const name of seasonalGlobals) delete page[name];
        delete page.player_inventory;
    });

    // Not in the table: afterEach would delete the jQuery of the test setup.
    it("reads jQuery on every call and gives undefined without it", () => {
        const jQueryOfSetup = page.jQuery;
        try {
            expect(readJQuery()).toBe(jQueryOfSetup);

            delete page.jQuery;
            expect(readJQuery()).toBeUndefined();
        } finally {
            page.jQuery = jQueryOfSetup;
        }
    });

    it("gives no armor inventory without player_inventory", () => {
        expect(readArmorInventory()).toBeUndefined();
    });

    it("gives no armor inventory without its armor list", () => {
        page.player_inventory = {};

        expect(readArmorInventory()).toBeUndefined();
    });

    it("hands back the armor list itself", () => {
        const armor = [{ id_member_armor: 1 }];
        page.player_inventory = { armor };

        expect(readArmorInventory()).toBe(armor);
    });

    it.each(readers)("hands back %s unchanged", (name, read, value) => {
        page[name] = value;

        expect(read()).toBe(value);
    });

    it.each(readers)("gives undefined without %s", (_name, read) => {
        expect(read()).toBeUndefined();
    });

    it.each(readers)("reads %s again on every call", (name, read, first, second) => {
        page[name] = first;
        read();
        page[name] = second;

        expect(read()).toBe(second);
    });

    it("collects the seasonal event globals", () => {
        page.seasonal_event_active = true;
        page.seasonal_time_remaining = 4;
        page.mega_event_active = false;
        page.mega_event_time_remaining = 0;

        expect(readSeasonalEvent()).toEqual({
            isEventActive: true,
            eventSecondsLeft: 4,
            isMegaEventActive: false,
            megaEventSecondsLeft: 0,
        });
    });

    it("gives undefined fields without the seasonal event globals", () => {
        expect(readSeasonalEvent()).toStrictEqual({
            isEventActive: undefined,
            eventSecondsLeft: undefined,
            isMegaEventActive: undefined,
            megaEventSecondsLeft: undefined,
        });
    });

    it("reads the seasonal event globals again on every call", () => {
        page.seasonal_time_remaining = 4;
        readSeasonalEvent();
        page.seasonal_time_remaining = 2;

        expect(readSeasonalEvent().eventSecondsLeft).toBe(2);
    });
});
