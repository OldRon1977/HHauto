import {
    isAnyNormalBoosterActive,
    isBoosterEquipped,
    readEquippedBoosters,
    storeEquippedBoosters,
} from "../../src/mechanics/equippedBoosters";

const STORED_KEY = "HHAuto_Temp_boosterStatus";
const SERVER_NOW = 5000;

const RUNNING_B4 = { item: { identifier: "B4" }, endAt: 5001 };
const EXPIRED_B1 = { item: { identifier: "B1" }, endAt: 4999 };
const MB1 = { item: { identifier: "MB1" }, usages_remaining: 3 };

const store = (value: unknown) => sessionStorage.setItem(STORED_KEY, JSON.stringify(value));

let serverNowBefore: number | undefined;

beforeEach(() => {
    sessionStorage.clear();
    serverNowBefore = unsafeWindow.server_now_ts;
    unsafeWindow.server_now_ts = SERVER_NOW;
});

afterEach(() => {
    sessionStorage.clear();
    unsafeWindow.server_now_ts = serverNowBefore;
});

describe("the stored list", () => {
    it("is empty while nothing is stored", () => {
        expect(readEquippedBoosters()).toEqual({ normal: [], mythic: [] });
    });

    it("keeps expired boosters and every field of the game", () => {
        const stored = { normal: [EXPIRED_B1], mythic: [{ ...MB1, id_item: 632 }] };
        store(stored);

        expect(readEquippedBoosters()).toEqual(stored);
    });

    it("is stored as the text the script has always used", () => {
        storeEquippedBoosters({ normal: [RUNNING_B4], mythic: [MB1] });

        expect(sessionStorage.getItem(STORED_KEY)).toBe(
            '{"normal":[{"item":{"identifier":"B4"},"endAt":5001}],'
            + '"mythic":[{"item":{"identifier":"MB1"},"usages_remaining":3}]}');
    });

    it.each(["null", "5", "{}", '{"normal":[]}', "{broken"])("reads %s as empty", (text) => {
        sessionStorage.setItem(STORED_KEY, text);

        expect(readEquippedBoosters()).toEqual({ normal: [], mythic: [] });
    });

    it("does not pass a change on to the next reader until it is stored", () => {
        readEquippedBoosters().normal.push(RUNNING_B4);

        expect(readEquippedBoosters().normal).toEqual([]);
    });
});

describe("isAnyNormalBoosterActive", () => {
    it.each([
        ["nothing is stored", undefined, false],
        ["the list is empty", { normal: [], mythic: [] }, false],
        ["one runs", { normal: [RUNNING_B4], mythic: [] }, true],
        ["one runs next to an expired one", { normal: [EXPIRED_B1, RUNNING_B4], mythic: [] }, true],
        ["all are expired", { normal: [EXPIRED_B1], mythic: [] }, false],
        ["one ends this very second", { normal: [{ ...RUNNING_B4, endAt: SERVER_NOW }], mythic: [] }, false],
        ["only a mythic one is on", { normal: [], mythic: [MB1] }, false],
    ])("when %s", (_case, stored, expected) => {
        if (stored) store(stored);

        expect(isAnyNormalBoosterActive()).toBe(expected);
    });
});

describe("isBoosterEquipped", () => {
    it("is false for every booster while nothing is stored", () => {
        expect(isBoosterEquipped("B4")).toBe(false);
        expect(isBoosterEquipped("MB1")).toBe(false);
    });

    it("finds a running normal booster, not an expired or another one", () => {
        store({ normal: [EXPIRED_B1, RUNNING_B4], mythic: [] });

        expect(isBoosterEquipped("B4")).toBe(true);
        expect(isBoosterEquipped("B1")).toBe(false);
        expect(isBoosterEquipped("MB1")).toBe(false);
    });

    it("finds a mythic booster whatever its uses say", () => {
        store({ normal: [], mythic: [{ item: { identifier: "MB1" } }] });

        expect(isBoosterEquipped("MB1")).toBe(true);
        expect(isBoosterEquipped("B4")).toBe(false);
    });
});
