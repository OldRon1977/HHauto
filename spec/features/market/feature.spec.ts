import "../../../src/app/stateSetup";
import { STATE_KEY_PREFIX as PREFIX } from "../../../src/core/state/stateRegistry";
import { getTimer, setTimers } from "../../../src/core/timers/timers";
import { market } from "../../../src/features/market/feature";
import { refreshInfoPanel } from "../../../src/app/infoPanel";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The purchases at the start of the script, from the offer the last visit of
// the market stored.

const NOW = new Date("2026-12-26T12:00:00Z").getTime();

const booster = (id_item: string, identifier: string, price_buy: string, rarity = "legendary", currency = "hc") =>
    ({ index: Number(id_item) - 300, id_item, price_buy, item: { currency, identifier, rarity } });
const goods = (id_item: string, price_buy: string, currency = "sc") =>
    ({ index: Number(id_item) - 300, id_item, price_buy, item: { currency } });

const GINSENG = booster("316", "B1", "1000");
const GIFTS = [goods("401", "500"), goods("402", "90", "hc"), goods("403", "200")]; // 700 for the two that cost money
const BOOKS = [goods("501", "300"), goods("502", "150")]; // 450 for both

interface Situation {
    boosters?: object[];
    gifts?: object[];
    books?: object[];
    money?: number;
    kobans?: number;
    owned?: Record<string, number>;
    affection?: number | null;
    experience?: number | null;
    settings?: Record<string, string>;
    /** The stored text of the offer; null for none. */
    offerText?: string | null;
}

/** The game refuses with its error popup and calls nothing back; null is no answer at all. */
type Answer = { success: true; changes: object } | "refused" | null;

const readTemp = (name: string) => sessionStorage.getItem(`${PREFIX}Temp_${name}`);
const setTemp = (name: string, value: unknown) => sessionStorage.setItem(`${PREFIX}Temp_${name}`, String(value));
/** 0 asks for a new visit of the market. */
const readLevelAtVisit = () => Number(readTemp("charLevel"));
/** The items left on the shelves for boosters, gifts and books. */
const readShelves = () => (JSON.parse(readTemp("storeContents")!) as { id_item: string }[][])
    .slice(1).map((shelf) => shelf.map(({ id_item }) => id_item));
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");

const heroUpdates = jest.fn();

/** Starts the script; the list gets each request and the address it came from. */
function start({ boosters = [], gifts = [], books = [], money = 0, kobans = 0, owned, affection = 0, experience = 0,
    settings = {}, offerText }: Situation, answer: Answer = { success: true, changes: { spent: 1 } }) {
    MockHelper.mockGameGlobals({
        heroLevel: 500,
        settings: {
            spendKobans0: "true", kobanBank: "0", autoBuyBoosters: "false", autoBuyBoostersFilter: "B1:10",
            autoAffW: "false", autoAff: "0", maxAff: "0", autoExpW: "false", autoExp: "0", maxExp: "0", ...settings,
        },
    });
    const requests: { params: object; from: string }[] = [];
    Object.assign(unsafeWindow.shared!, { general: {
        hh_ajax: (params: object, onAnswer: (answer: object) => void) => {
            requests.push({ params, from: window.location.pathname });
            if (answer === "refused") $("body").append(`<div id="simple_text_popup"></div>`);
            else if (answer) onAnswer(answer);
        },
    } });
    Object.assign(unsafeWindow.shared!.Hero!, { currencies: { soft_currency: money, hard_currency: kobans }, updates: heroUpdates });
    setTemp("charLevel", 500);
    if (offerText !== null) setTemp("storeContents", offerText ?? JSON.stringify([[], boosters, gifts, books]));
    if (affection !== null) setTemp("haveAff", affection);
    if (experience !== null) setTemp("haveExp", experience);
    if (owned) setTemp("haveBooster", JSON.stringify(owned));
    market.onActiveStart();
    return requests;
}

const boughtOne = (type: string, { index, id_item }: { index: number; id_item: string }) =>
    ({ params: { index, action: "market_buy", id_item, type }, from: "/shop.html" });
const boughtAll = (type: string) => ({ params: { action: "market_auto_buy", type }, from: "/shop.html" });

const restoreLocation = MockHelper.snapshotLocation();

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.spyOn(console, "log").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    setTimers({ nextShopTime: NOW + 3_600_000 });
    heroUpdates.mockClear();
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.body.innerHTML = "";
    restoreLocation();
});

const ALL_ON = { autoBuyBoosters: "true", autoAffW: "true", autoExpW: "true" };

describe("Without a usable offer", () => {
    it.each<{ title: string; situation: Situation }>([
        { title: "the market was never visited", situation: { offerText: null } },
        { title: "the owned affection is unknown", situation: { affection: null } },
        { title: "the owned experience is unknown", situation: { experience: null } },
    ])("asks for a visit and logs nothing when $title", ({ situation }) => {
        const requests = start({ boosters: [GINSENG], gifts: GIFTS, books: BOOKS, money: 10_000, kobans: 10_000, settings: ALL_ON, ...situation });
        expect(requests).toEqual([]);
        expect(readLevelAtVisit()).toBe(0);
        expect(readLog()).toBe("");
    });

    it("asks for a visit when the stored offer cannot be read", () => {
        expect(start({ offerText: "not json {{{", settings: ALL_ON, money: 10_000, kobans: 10_000 })).toEqual([]);
        expect(readLevelAtVisit()).toBe(0);
    });

    it("asks for a visit after an error", () => {
        start({ offerText: "[[]]", settings: ALL_ON });
        expect(readLevelAtVisit()).toBe(0);
        expect(readLog()).toContain("Catched error : Could not buy : ");
    });
});

describe("A request", () => {
    const situation = { gifts: GIFTS, money: 10_000, settings: { autoAffW: "true" } };

    it("hands the answer to the game and leaves the address of the market", () => {
        start(situation);
        expect(heroUpdates.mock.calls).toEqual([[{ spent: 1 }, false]]);
        expect(window.location.pathname).toBe("/home.html");
        expect(getTimer("nextShopTime")).toBe(NOW + 3_600_000);
    });

    it("keeps the address of the market until the answer is there", () => {
        start(situation, null);
        expect(window.location.pathname).toBe("/shop.html");
        expect(heroUpdates).not.toHaveBeenCalled();
    });

    it.each<{ title: string; refused: Situation }>([
        { title: "all gifts", refused: situation },
        { title: "one gift", refused: { ...situation, money: 250 } },
        { title: "all books", refused: { books: BOOKS, money: 10_000, settings: { autoExpW: "true" } } },
        { title: "one book", refused: { books: BOOKS, money: 200, settings: { autoExpW: "true" } } },
        { title: "a booster", refused: { boosters: [GINSENG], kobans: 1000, settings: { autoBuyBoosters: "true" } } },
    ])("stops buying for half an hour when $title is refused", ({ refused }) => {
        const requests = start(refused, "refused");
        jest.advanceTimersByTime(5_000);
        expect(requests).toHaveLength(1);
        expect(readShelves()).toEqual([[], [], []]);
        expect(getTimer("nextShopTime")).toBeGreaterThanOrEqual(NOW + 30 * 60_000);
        expect(getTimer("nextShopTime")).toBeLessThan(NOW + 36 * 60_000);
        expect(readLevelAtVisit()).toBe(500);
        expect(window.location.pathname).toBe("/home.html");
        expect(readTemp("haveBooster")).toBeNull();
    });

    it("counts no answer in 20 s as a refusal", () => {
        start(situation, null);
        jest.advanceTimersByTime(19_900);
        expect(window.location.pathname).toBe("/shop.html");
        jest.advanceTimersByTime(100);
        expect(window.location.pathname).toBe("/home.html");
        expect(readShelves()).toEqual([[], [], []]);
    });

    it("keeps an earlier visit after a refusal", () => {
        setTimers({ nextShopTime: NOW + 300_000 });
        start(situation, "refused");
        jest.advanceTimersByTime(5_000);
        expect(getTimer("nextShopTime")).toBe(NOW + 300_000);
    });
});

describe("Gifts", () => {
    const show = (situation: Situation) =>
        start({ gifts: GIFTS, ...situation, settings: { autoAffW: "true", ...situation.settings } });

    it.each<{ title: string; situation: Situation; expected: object[]; left: string[] }>([
        { title: "buys all when the money just covers them", situation: { money: 700 }, expected: [boughtAll("gift")], left: ["402"] },
        { title: "buys the last one the money covers", situation: { money: 699 }, expected: [boughtOne("gift", GIFTS[2])], left: ["401", "402"] },
        { title: "buys none below the cheapest", situation: { money: 199 }, expected: [], left: ["401", "402", "403"] },
        { title: "keeps the reserve of the gifts for a single one", situation: { money: 299, settings: { autoAff: "100" } }, expected: [],
            left: ["401", "402", "403"] },
        { title: "goes down to exactly that reserve", situation: { money: 300, settings: { autoAff: "100" } },
            expected: [boughtOne("gift", GIFTS[2])], left: ["401", "402"] },
        { title: "keeps the reserve of the gifts when the money would cover all", situation: { money: 799, settings: { autoAff: "100" } },
            expected: [boughtOne("gift", GIFTS[2])], left: ["401", "402"] },
        { title: "buys all down to exactly that reserve, whatever the books keep",
            situation: { money: 800, settings: { autoAff: "100", autoExp: "9000" } }, expected: [boughtAll("gift")], left: ["402"] },
        { title: "counts an emptied reserve as none", situation: { money: 700, settings: { autoExp: "", autoAff: "" } },
            expected: [boughtAll("gift")], left: ["402"] },
        { title: "stops at the limit", situation: { money: 700, affection: 500, settings: { maxAff: "500" } }, expected: [], left: ["401", "402", "403"] },
        { title: "buys below the limit", situation: { money: 700, affection: 499, settings: { maxAff: "500" } }, expected: [boughtAll("gift")],
            left: ["402"] },
        { title: "takes an emptied limit as none", situation: { money: 700, affection: 9_000_000, settings: { maxAff: "" } },
            expected: [boughtAll("gift")], left: ["402"] },
        { title: "buys none while switched off", situation: { money: 700, settings: { autoAffW: "false" } }, expected: [],
            left: ["401", "402", "403"] },
    ])("$title", ({ situation, expected, left }) => {
        expect(show(situation)).toEqual(expected);
        expect(readShelves()[1]).toEqual(left);
    });

    it("asks for a visit when the shelf is empty afterwards", () => {
        show({ gifts: [GIFTS[0]], money: 500 });
        expect(readLevelAtVisit()).toBe(0);
    });

    it("asks for none while a gift for kobans is left", () => {
        show({ money: 700 });
        expect(readLevelAtVisit()).toBe(500);
    });
});

describe("Books", () => {
    const show = (situation: Situation) =>
        start({ books: BOOKS, ...situation, settings: { autoExpW: "true", ...situation.settings } });

    it.each<{ title: string; situation: Situation; expected: object[]; left: string[] }>([
        { title: "buys all when the money just covers them", situation: { money: 450 }, expected: [boughtAll("potion")], left: [] },
        { title: "buys the last one the money covers", situation: { money: 449 }, expected: [boughtOne("potion", BOOKS[1])], left: ["501"] },
        { title: "keeps the reserve of the books", situation: { money: 249, settings: { autoExp: "100" } }, expected: [], left: ["501", "502"] },
        { title: "goes down to exactly that reserve", situation: { money: 550, settings: { autoExp: "100" } }, expected: [boughtAll("potion")], left: [] },
        { title: "stops at the limit", situation: { money: 450, experience: 500, settings: { maxExp: "500" } }, expected: [], left: ["501", "502"] },
        { title: "buys below the limit", situation: { money: 450, experience: 499, settings: { maxExp: "500" } },
            expected: [boughtAll("potion")], left: [] },
        { title: "buys none while switched off", situation: { money: 450, settings: { autoExpW: "false" } }, expected: [], left: ["501", "502"] },
    ])("$title", ({ situation, expected, left }) => {
        expect(show(situation)).toEqual(expected);
        expect(readShelves()[2]).toEqual(left);
    });

    it("asks for a visit when the shelf is empty afterwards", () => {
        show({ money: 450 });
        expect(readLevelAtVisit()).toBe(0);
    });

    it.each([
        { money: 1150, expected: [boughtAll("gift"), boughtAll("potion")] }, // 700 + 450
        { money: 1149, expected: [boughtAll("gift"), boughtOne("potion", BOOKS[1])] }, // 449 left
    ])("gets what is left of $money after the gifts", ({ money, expected }) => {
        expect(show({ gifts: GIFTS, money, settings: { autoAffW: "true" } })).toEqual(expected);
    });
});

describe("Boosters", () => {
    const CORDYCEPS = booster("317", "B2", "50");
    const show = (situation: Situation) =>
        start({ boosters: [GINSENG], kobans: 10_000, ...situation, settings: { autoBuyBoosters: "true", ...situation.settings } });

    it("counts the bought one as owned", () => {
        expect(show({ owned: { B1: 2, MB1: 4 } })).toEqual([boughtOne("booster", GINSENG)]);
        expect(JSON.parse(readTemp("haveBooster")!)).toEqual({ B1: 3, MB1: 4 });
        expect(readShelves()[0]).toEqual([]);
    });

    it("counts none as owned before the answer", () => {
        start({ boosters: [GINSENG], kobans: 1000, settings: { autoBuyBoosters: "true" } }, null);
        expect(readTemp("haveBooster")).toBeNull();
        expect(readShelves()[0]).toEqual([]);
    });

    it.each<{ title: string; situation: Situation; expected: object[] }>([
        { title: "goes down to exactly the reserve", situation: { settings: { kobanBank: "9000" } }, expected: [boughtOne("booster", GINSENG)] },
        { title: "keeps the reserve", situation: { settings: { kobanBank: "9001" } }, expected: [] },
        { title: "buys none that is not in the list", situation: { settings: { autoBuyBoostersFilter: "MB5:10" } }, expected: [] },
        { title: "stops at the amount in the list", situation: { owned: { B1: 2 }, settings: { autoBuyBoostersFilter: "B1:2" } }, expected: [] },
        { title: "buys below that amount", situation: { owned: { B1: 1 }, settings: { autoBuyBoostersFilter: "B1:2" } },
            expected: [boughtOne("booster", GINSENG)] },
        { title: "takes 0 as no limit", situation: { owned: { B1: 500 }, settings: { autoBuyBoostersFilter: "B1:0" } },
            expected: [boughtOne("booster", GINSENG)] },
        { title: "reads the list in lower case", situation: { settings: { autoBuyBoostersFilter: "b1:10" } }, expected: [boughtOne("booster", GINSENG)] },
        { title: "follows the order of the list", situation: { boosters: [GINSENG, CORDYCEPS], settings: { autoBuyBoostersFilter: "B1:5;B2:5" } },
            expected: [boughtOne("booster", GINSENG)] },
        { title: "goes on in the list when one is owned often enough",
            situation: { boosters: [CORDYCEPS, GINSENG], owned: { B1: 1 }, settings: { autoBuyBoostersFilter: "B1:1;B2:5" } },
            expected: [boughtOne("booster", CORDYCEPS)] },
        { title: "goes on in the list when one is too expensive",
            situation: { boosters: [CORDYCEPS, GINSENG], kobans: 999, settings: { autoBuyBoostersFilter: "B1:5;B2:5" } },
            expected: [boughtOne("booster", CORDYCEPS)] },
        { title: "buys a mythic one", situation: { boosters: [booster("700", "MB1", "10", "mythic")], settings: { autoBuyBoostersFilter: "MB1:5" } },
            expected: [boughtOne("booster", { index: 400, id_item: "700" })] },
        { title: "buys no rare one", situation: { boosters: [booster("316", "B1", "10", "rare")] }, expected: [] },
        { title: "buys none for money", situation: { boosters: [booster("316", "B1", "10", "legendary", "sc")], money: 10_000 }, expected: [] },
        { title: "buys none with an empty list", situation: { settings: { autoBuyBoostersFilter: "" } }, expected: [] },
        { title: "buys none while switched off", situation: { settings: { autoBuyBoosters: "false" } }, expected: [] },
        { title: "buys none while no kobans may be spent", situation: { settings: { spendKobans0: "false" } }, expected: [] },
    ])("$title", ({ situation, expected }) => {
        expect(show(situation)).toEqual(expected);
    });

    // An unreadable list must not spend kobans on a guess (#1844).
    it.each([
        { list: "B1:10;nonsense", reason: "syntax" },
        { list: "B1:10;B1:2", reason: "listed twice: B1" },
    ])("buys none for '$list' and names the reason", ({ list, reason }) => {
        expect(show({ settings: { autoBuyBoostersFilter: list } })).toEqual([]);
        expect(readLog()).toContain(`Boosters to buy: '${list}' is not a valid list (${reason}), buying no boosters until it is corrected.`);
    });

    it("buys the gifts all the same when the list cannot be read", () => {
        expect(show({ gifts: GIFTS, money: 700, settings: { autoBuyBoostersFilter: "nonsense", autoAffW: "true" } })).toEqual([boughtAll("gift")]);
    });
});

describe("The next purchase", () => {
    it.each([
        { random: 0, delayMs: 600 },
        { random: 0.9999, delayMs: 1200 },
    ])("follows after 0.6 to 1.2 s, here $delayMs ms, boosters first, until nothing is left to buy", ({ random, delayMs }) => {
        jest.spyOn(Math, "random").mockReturnValue(random);
        // The money of the game stays at 250 here: enough for the gift of 200 and the book of 150, one at a time.
        const requests = start({ boosters: [GINSENG], gifts: GIFTS, books: BOOKS, money: 250, kobans: 1000, settings: ALL_ON });
        const expected = [boughtOne("booster", GINSENG), boughtOne("gift", GIFTS[2]), boughtOne("potion", BOOKS[1])];
        for (let count = 1; count <= 3; count++) {
            expect(requests).toEqual(expected.slice(0, count));
            jest.advanceTimersByTime(delayMs - 1);
            expect(requests).toHaveLength(count);
            jest.advanceTimersByTime(1);
        }
        expect(requests).toEqual(expected);
        expect(readShelves()).toEqual([[], ["401", "402"], ["501"]]);
    });
});

describe("The status panel", () => {
    /** Label and value of the rows for affection and experience. */
    const readRows = () => {
        MockHelper.mockGameGlobals({ heroLevel: 500, settings: { showInfo: "true" } });
        document.body.innerHTML = `<div id="pInfo"></div>`;
        refreshInfoPanel();
        return $("#pInfo li").toArray().map((row) => [$(".pInfoLabel", row).text(), $(".pInfoValue", row).text()])
            .filter(([label]) => label.endsWith("owned"));
    };

    it("shows what the owned gifts and books give, also 0", () => {
        setTemp("haveAff", 1234567);
        setTemp("haveExp", 0);
        const separator = (11111).toLocaleString().replace(/1/g, "");
        expect(readRows()).toEqual([["Gifts owned", ["1", "234", "567"].join(separator)], ["Books owned", "0"]]);
    });

    it("shows nothing before the market was visited", () => {
        expect(readRows()).toEqual([]);
    });
});
