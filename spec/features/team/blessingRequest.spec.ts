import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The request for the blessings of the week that the script sends on the home
// page, and what it keeps of the answer, through the page handler that calls it.

const CACHE = "HHAuto_Temp_blessingsCache";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const HOUR_MS = 3_600_000;

const blessing = (condition: string, bonus: number, where = "") => ({
    title: "Title",
    description: `All girls with <span class="blessing-condition">${condition}</span> gain <span class="blessing-bonus">+ ${bonus}%</span> bonus on all attributes${where}.`,
    remaining_time: 86400,
    starts_in: -1,
});

// Each test loads the script anew, some handlers run once per page load only.
function openHomePage(): () => Promise<void> {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    return async () => {
        await handlePageSpecific({ currentPage: "home", lastActionPerformed: "none" } as unknown as AutoLoopContext);
    };
}

describe("The blessings of the week on the home page", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let sent: Record<string, unknown>[];
    /** What the game answers; undefined for a request that is still running. */
    let answer: object | undefined;
    let gameAjax: unknown;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockHeroLevel(500);
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        sent = [];
        answer = { active: [blessing("Eye Color Golden", 30)], upcoming: [], success: true };
        gameAjax = unsafeWindow.shared!.general!.hh_ajax;
        unsafeWindow.shared!.general!.hh_ajax = (...args: unknown[]) => {
            sent.push(args[0] as Record<string, unknown>);
            if (answer) (args[1] as (data: object) => void)(answer);
        };
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        unsafeWindow.shared!.general!.hh_ajax = gameAjax as never;
        document.body.innerHTML = "";
        restoreLocation();
    });

    const readCache = () => JSON.parse(localStorage.getItem(CACHE)!);

    it("asks the game once and keeps the answer with its time", async () => {
        const tick = openHomePage();
        await tick();
        await tick();

        expect(sent).toEqual([{ action: "get_girls_blessings" }]);
        expect(readCache()).toEqual({
            timestamp: NOW,
            raw: answer,
            blessedTraits: ["eyeColor"],
            blessedValues: { eyeColor: "golden" },
        });
    });

    it.each([
        ["a minute before 12 hours", 12 * HOUR_MS - 60_000, 0],
        ["after 12 hours", 12 * HOUR_MS, 1],
    ])("asks again only when the answer is 12 hours old: %s", async (_name, ageMs, requests) => {
        localStorage.setItem(CACHE, JSON.stringify({ timestamp: NOW - ageMs, raw: {}, blessedTraits: [], blessedValues: {} }));

        await openHomePage()();

        expect(sent).toHaveLength(requests);
    });

    it.each(["{broken", "null", "5", "{}"])("asks when the stored text is %s", async (stored) => {
        localStorage.setItem(CACHE, stored);

        await openHomePage()();

        expect(sent).toHaveLength(1);
        expect(readCache().timestamp).toBe(NOW);
    });

    // The page handler runs every few seconds as long as the page is open.
    it.each([
        ["refused", { success: false }],
        ["not answered", undefined],
    ])("keeps nothing of a request that is %s and asks again after 10 minutes", async (_name, given) => {
        answer = given;
        const tick = openHomePage();
        await tick();
        await tick();
        jest.setSystemTime(NOW + 10 * 60_000 - 1);
        await tick();
        expect(sent).toHaveLength(1);
        expect(localStorage.getItem(CACHE)).toBeNull();

        jest.setSystemTime(NOW + 10 * 60_000);
        await tick();
        expect(sent).toHaveLength(2);
    });

    it("asks as soon as the game has its hh_ajax", async () => {
        const ajax = unsafeWindow.shared!.general!.hh_ajax;
        unsafeWindow.shared!.general!.hh_ajax = undefined as never;
        const tick = openHomePage();
        await tick();
        unsafeWindow.shared!.general!.hh_ajax = ajax;
        await tick();

        expect(sent).toHaveLength(1);
    });

    it("does nothing while the game has no hh_ajax", async () => {
        unsafeWindow.shared!.general!.hh_ajax = undefined as never;

        await openHomePage()();

        expect(localStorage.getItem(CACHE)).toBeNull();
    });

    describe("reads the blessings out of the text", () => {
        const LABYRINTH = " in Love Labyrinth";
        const read = async (...active: object[]) => {
            answer = { active, upcoming: [blessing("Hair Color Blond", 50), blessing("Element Voyeur", 35)], success: true };
            await openHomePage()();
            return readCache();
        };

        it("knows every kind of trait", async () => {
            expect(await read(
                blessing("Hair Color Dark Pink", 25), blessing("Zodiac sign Pisces", 20),
                blessing("Favorite position 69", 25), blessing("Rarity Legendary", 25),
            )).toMatchObject({
                blessedTraits: ["hairColor", "zodiac", "position", "rarity"],
                blessedValues: { hairColor: "dark pink", zodiac: "pisces", position: "69", rarity: "legendary" },
            });
        });

        // The names of the game's element_data.flavor.
        it.each([["Submissive", "light"], ["Voyeur", "psychic"], ["Dominatrix", "darkness"]])(
            "names the element of %s girls %s", async (name, element) => {
                expect((await read(blessing(`Element ${name}`, 20))).blessedElement).toBe(element);
            });

        // The Role blessing names no kind the script knows; a hair colour in the
        // same place shows that the labyrinth wording alone keeps it out.
        it.each(["Role Beta", "Hair Color Black"])("leaves out %s of the Love Labyrinth and the coming week", async (condition) => {
            const cache = await read(blessing("Favorite position Doggie", 40), blessing(condition, 20, LABYRINTH));

            expect(cache.blessedTraits).toEqual(["position"]);
            expect(cache.blessedValues).toEqual({ position: "doggie" });
            expect(cache.blessedElement).toBeUndefined();
        });
    });
});
