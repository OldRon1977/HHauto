import {
    isHaremSizeOlderThan,
    readGirlCount,
    readStoredHaremSize,
    updateHaremSize,
} from "../../src/mechanics/haremSize";
import { MockHelper } from "../testHelpers/MockHelpers";
import { storedHaremSize, storeHaremSize } from "../testHelpers/HaremSize";

/**
 * getHHVars reads unsafeWindow.<path> and returns null when a path segment is
 * missing. Leaving unsafeWindow without the keys below is therefore the "no
 * game data loaded" case.
 */
type GameWindow = {
    girlsDataList?: unknown;
    girls_data_list?: unknown;
    availableGirls?: unknown;
    shared?: unknown;
};
const game = () => unsafeWindow as unknown as GameWindow;

const HOUR = 60 * 60;

/** Full records of owned girls, as the waifu and the team-edit page list them. */
const ownedRecords = (n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) =>
        [String(i + 1), { id_girl: String(i + 1), shards: '100', level: '1', graded: '0' }]));
/** Catalogue records of known girls, as the harem page lists them. */
const knownRecords = (n: number) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) =>
        [String(i + 1), { id_girl: String(i + 1), nb_grades: '3', rarity: 'rare' }]));

function clearGame() {
    localStorage.clear();
    sessionStorage.clear();
    delete game().shared;
    delete game().girlsDataList;
    delete game().availableGirls;
    delete game().girls_data_list;
    document.body.innerHTML = "";
}

beforeEach(() => {
    MockHelper.mockDomain('www.hentaiheroes.com', '/home.html');
    clearGame();
});

afterEach(clearGame);

/**
 * Measured on a live account owning 9 girls:
 *
 *   /waifu.html      girls_data_list  9 entries, every one shards=100
 *   /characters.html girlsDataList   24 entries, no shards/level/graded
 *   /home.html       girlsDataList    9 entries of salary/pay_in only
 *
 * The harem page lists every *known* girl, and its records carry no field that
 * separates owned from known -- so counting them put the ten-girl condition at
 * 24 on an account that owns 9.
 */
describe("readGirlCount", () => {
    it("counts girls_data_list on the waifu page", () => {
        MockHelper.mockPage('waifu');
        game().girls_data_list = ownedRecords(9);

        expect(readGirlCount()).toBe(9);
    });

    it("counts availableGirls on the team-edit page", () => {
        MockHelper.mockPage('edit-team');
        game().availableGirls = ownedRecords(9);

        expect(readGirlCount()).toBe(9);
    });

    it("does not count the harem page's list of known girls", () => {
        MockHelper.mockPage('harem');
        game().girlsDataList = knownRecords(24);

        expect(readGirlCount()).toBe(0);
    });

    it("prefers the stored size over any page", () => {
        MockHelper.mockPage('waifu');
        game().girls_data_list = ownedRecords(13);
        storeHaremSize(9);

        expect(readGirlCount()).toBe(9);
    });

    it("falls back to the salary list when the page carries no owned records", () => {
        MockHelper.mockPage('harem');
        game().shared = { GirlSalaryManager: { girlsListSec: [1, 2, 3, 4, 5, 6, 7] } };

        expect(readGirlCount()).toBe(7);
    });

    it("is 0 instead of throwing when the salary list is null", () => {
        game().shared = { GirlSalaryManager: { girlsListSec: null } };

        expect(readGirlCount()).toBe(0);
    });

    it("is 0 with no game data loaded", () => {
        expect(readGirlCount()).toBe(0);
    });
});

describe("the stored size", () => {
    it("reads as 0 and as too old while nothing is stored", () => {
        expect(readStoredHaremSize()).toBe(0);
        expect(isHaremSizeOlderThan(7 * 24 * HOUR)).toBe(true);
    });

    it("is too old once the given time has passed", () => {
        storeHaremSize(13, 2 * HOUR);

        expect(readStoredHaremSize()).toBe(13);
        expect(isHaremSizeOlderThan(1 * HOUR)).toBe(true);
        expect(isHaremSizeOlderThan(3 * HOUR)).toBe(false);
    });
});

/**
 * The stored size is what readGirlCount reads first, so a stale one keeps the
 * ten-girl condition unmet. Measured: it held 3 from that morning while the
 * waifu page in front of it listed 13 girls, and the daily timer would have
 * kept it there until the next day.
 */
describe("updateHaremSize", () => {
    it("takes a bigger count at once, without waiting out the timer", () => {
        storeHaremSize(3);
        game().girls_data_list = ownedRecords(13);

        updateHaremSize();

        expect(storedHaremSize()).toBe(13);
    });

    it("leaves a fresh snapshot alone when a shorter list turns up (issue #1864)", () => {
        storeHaremSize(13);
        game().availableGirls = ownedRecords(4);

        updateHaremSize();

        expect(storedHaremSize()).toBe(13);
    });

    it("refreshes once the snapshot is a day old", () => {
        storeHaremSize(13, 25 * HOUR);
        game().girls_data_list = ownedRecords(4);

        updateHaremSize();

        expect(storedHaremSize()).toBe(4);
        expect(isHaremSizeOlderThan(1 * HOUR)).toBe(false);
    });

    it("writes nothing when the page carries no list", () => {
        storeHaremSize(13, 25 * HOUR);

        updateHaremSize();

        expect(storedHaremSize()).toBe(13);
    });
});
