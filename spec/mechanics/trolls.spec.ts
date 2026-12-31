// Which trolls are open. The worlds and trolls named here are the game's own;
// where they were measured is said at each group.
import {
    findLastTroll, getMainTrollOfWorld, getTrollName, isMainAdventure, isSideTroll, isTrollAvailable,
    readReachedSideTrolls, readTrollAnswer,
} from "../../src/mechanics/trolls";
import type { KKHero } from "../../src/game/types/KKHero";
import { MockHelper } from "../testHelpers/MockHelpers";
import { MAIN_WORLD_KEY, openTrollPages, rememberTrollAnswers } from "../testHelpers/TrollPages";
import type { TrollPages } from "../testHelpers/TrollPages";

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

const OPEN_PAGE = '<script>var opponent_fighter = {"player":{}};</script>';
const CLOSED_PAGE = "<body>Troll not available yet!</body>";

function enterWorld(world: number, choices = 0): void {
    unsafeWindow.shared!.Hero = {
        infos: { questing: { id_world: world, choices_adventure: choices } },
    } as unknown as KKHero;
}

describe("trolls", () => {
    let pages: TrollPages;

    beforeEach(() => {
        MockHelper.mockDomain("www.hentaiheroes.com");
        enterWorld(5);
        pages = openTrollPages();
    });

    afterEach(async () => {
        await pages.close();
        localStorage.clear();
        sessionStorage.clear();
        jest.restoreAllMocks();
    });

    describe("on the main adventure", () => {
        it.each([[1, 0], [2, 1], [5, 4], [10, 9], [21, 19], [24, 22]])("world %i opens the trolls up to %i", (world, troll) => {
            enterWorld(world);

            expect(isMainAdventure()).toBe(true);
            expect(findLastTroll()).toBe(troll);
            expect(getMainTrollOfWorld(world)).toBe(troll);
        });

        it("opens every troll up to the last one", () => {
            expect(isTrollAvailable(0)).toBe(false);
            expect(isTrollAvailable(4)).toBe(true);
            expect(isTrollAvailable(5)).toBe(false);
            expect(pages.askedFor()).toEqual([]);
        });

        it("has reached no side troll", () => {
            expect(readReachedSideTrolls()).toEqual([]);
        });
    });

    // Questing in worlds 25 and 27 reads choices_adventure 0, as on the main
    // adventure (#1940, #1947; measured). World 28 is with_choices 0 as well
    // (#1964). Worlds 22 and 23 belong to an adventure with choices.
    describe("on a side adventure of hentaiheroes", () => {
        it.each([
            [22, 1, [20], 20],
            [23, 1, [20, 21], 21],
            [25, 0, [23], 23],
            [27, 0, [25], 25],
            [28, 0, [26], 26],
        ])("world %i has reached its own trolls", (world, choices, reached, last) => {
            enterWorld(world, choices);

            expect(isMainAdventure()).toBe(false);
            expect(readReachedSideTrolls()).toEqual(reached);
            expect(findLastTroll()).toBe(last);
            expect(isTrollAvailable(last)).toBe(true);
            expect(pages.askedFor()).toEqual([]);
        });

        it("bounds the main trolls by the stored main world", () => {
            enterWorld(25);
            localStorage.setItem(MAIN_WORLD_KEY, "5");

            expect(isTrollAvailable(4)).toBe(true);
            expect(isTrollAvailable(5)).toBe(false);
        });

        it("takes the last main troll in world 20, which has no troll", () => {
            enterWorld(20, 1);
            localStorage.setItem(MAIN_WORLD_KEY, "24");

            expect(findLastTroll()).toBe(22);
        });
    });

    it("tells side trolls from main trolls and names both", () => {
        expect([19, 20, 21, 22, 23, 24, 25, 26].filter(isSideTroll)).toEqual([20, 21, 23, 25, 26]);
        expect(getTrollName(25)).toBe("Cunt City Police");
        expect(getTrollName(26)).toBe("Assaka Middle Management");
    });

    // Stheno (23) seen from the main adventure (#1940).
    describe("a side troll of another adventure", () => {
        it("is asked for once and counts as closed until the answer is there", async () => {
            pages.answerWith(OPEN_PAGE);

            expect(isTrollAvailable(23)).toBe(false);
            expect(isTrollAvailable(23)).toBe(false);
            await pages.settled();

            expect(pages.askedFor()).toEqual(["/troll-pre-battle.html?id_opponent=23"]);
            expect(isTrollAvailable(23)).toBe(true);
        });

        it("waits with the next troll until the first has its answer", () => {
            isTrollAvailable(23);
            isTrollAvailable(25);

            expect(pages.askedFor()).toEqual(["/troll-pre-battle.html?id_opponent=23"]);
        });

        it("stays closed when the game says so", async () => {
            pages.answerWith(CLOSED_PAGE);

            isTrollAvailable(23);
            await pages.settled();

            expect(isTrollAvailable(23)).toBe(false);
            expect(pages.askedFor()).toHaveLength(1);
        });

        it("is asked for again an hour after a no, never after a yes", () => {
            rememberTrollAnswers({ 23: false }, Date.now() - HOUR_MS + MINUTE_MS);
            expect(readTrollAnswer(23)).toBe(false);

            rememberTrollAnswers({ 23: false }, Date.now() - HOUR_MS - MINUTE_MS);
            expect(readTrollAnswer(23)).toBeUndefined();

            rememberTrollAnswers({ 23: true }, Date.now() - 24 * HOUR_MS);
            expect(readTrollAnswer(23)).toBe(true);
        });

        it("counts as closed when the answer comes from the future", () => {
            rememberTrollAnswers({ 23: true }, Date.now() + HOUR_MS);

            expect(readTrollAnswer(23)).toBe(false);
        });

        it("is asked for again a minute after a question without an answer", async () => {
            const askedAt = Date.now();
            pages.answerWith(new Error("offline"));
            isTrollAvailable(23);
            await pages.settled();
            expect(readTrollAnswer(23)).toBe(false);

            const now = jest.spyOn(Date, "now");
            now.mockReturnValue(askedAt + 50_000);
            expect(readTrollAnswer(23)).toBe(false);
            now.mockReturnValue(askedAt + 70_000);
            expect(readTrollAnswer(23)).toBeUndefined();
        });
    });

    // #1964, measured on a player's account: the girls of trolls 1 to 9 come
    // from worlds 2, 6, 7, 10, 11, 13, 16, 17 and 18; the worlds between are
    // side adventures without a troll.
    describe("on Gay Pornstar Harem", () => {
        beforeEach(() => MockHelper.mockDomain("www.gaypornstarharem.com"));

        it.each([[10, 4], [13, 6], [18, 9]])("main world %i opens the trolls up to %i", (world, troll) => {
            enterWorld(world);

            expect(findLastTroll()).toBe(troll);
        });

        it("takes the last main troll from the stored main world inside world 15", () => {
            enterWorld(15);
            localStorage.setItem(MAIN_WORLD_KEY, "18");

            expect(isMainAdventure()).toBe(false);
            expect(findLastTroll()).toBe(9);
        });

        it("searches the last open main troll page by page without a stored main world", () => {
            enterWorld(15);

            // Nine trolls: the middle one first.
            expect(findLastTroll()).toBe(0);
            expect(pages.askedFor()).toEqual(["/troll-pre-battle.html?id_opponent=5"]);
        });

        it("goes on above a troll that is open", () => {
            enterWorld(15);
            rememberTrollAnswers({ 5: true });

            expect(findLastTroll()).toBe(5);
            expect(pages.askedFor()).toEqual(["/troll-pre-battle.html?id_opponent=7"]);
        });

        it("stops below the first closed main troll", () => {
            enterWorld(15);
            rememberTrollAnswers({ 5: false, 2: true, 3: true, 4: false });

            expect(findLastTroll()).toBe(3);
            expect(isTrollAvailable(3)).toBe(true);
            expect(isTrollAvailable(4)).toBe(false);
        });
    });

    // Worlds 4, 10 and 12 are side adventures without a troll (#1964).
    it("takes Rex & Kate from the stored main world inside world 12 of Trans Pornstar Harem", () => {
        MockHelper.mockDomain("www.transpornstarharem.com");
        enterWorld(12);
        localStorage.setItem(MAIN_WORLD_KEY, "15");

        expect(isMainAdventure()).toBe(false);
        expect(findLastTroll()).toBe(11);
    });

    // Worlds 11, 12, 13, 15, 17, 19, 21, 22 and 25 are side adventures without
    // a troll (adventures_data); there are no trolls 10 and 16, and no troll's
    // girls come from world 24.
    describe("on Pornstar Harem", () => {
        beforeEach(() => MockHelper.mockDomain("www.pornstarharem.com"));

        it("keeps troll 15 as the last one in world 24", () => {
            enterWorld(24);

            expect(isMainAdventure()).toBe(true);
            expect(findLastTroll()).toBe(15);
        });

        it("takes the last main troll from the stored main world inside world 21", () => {
            enterWorld(21);
            localStorage.setItem(MAIN_WORLD_KEY, "29");

            expect(isMainAdventure()).toBe(false);
            expect(findLastTroll()).toBe(20);
        });

        it("skips trolls 10 and 16 when asking the game", () => {
            enterWorld(11);
            rememberTrollAnswers(Object.fromEntries(Array.from({ length: 20 }, (_, i) => i + 1)
                .filter((id) => id !== 10 && id !== 16)
                .map((id) => [id, true])));

            expect(findLastTroll()).toBe(20);
            expect(pages.askedFor()).toEqual([]);
        });
    });
});
