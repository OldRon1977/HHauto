import { captureOpponentSnapshot, countOpenFights, readOpponentSnapshot } from "../../src/mechanics/leagueOpponents";
import { pageGlobals } from "../testHelpers/PageGlobals";

const STORED_KEY = "HHAuto_Temp_leagueOpponentSnapshot";
const NOW = 1_700_000_000_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const HERO_ID = 1;
const WON = { match_result: "won" };

// An entry of opponents_list. Stats arrive as text or number, both occur.
const listEntry = (id: number, history: unknown[]) => ({
    nickname: "Player_1",
    match_history: { [id]: history },
    player: {
        id_fighter: id,
        nickname: "Player_1",
        damage: "2000.5", defense: 300, remaining_ego: 40000, chance: 500,
        team: {
            theme_elements: [{ type: "darkness", ico_url: "theme.png" }],
            synergies: [
                { element: { type: "fire" }, bonus_multiplier: 0.1 },
                { element: { type: "stone" }, bonus_multiplier: 0.02 },
                { element: { type: "sun" }, bonus_multiplier: 0.03 },
                { element: { type: "water" }, bonus_multiplier: 0.04 },
                { element: { type: "darkness" }, bonus_multiplier: 0.05 },
                { element: { type: "nature" }, bonus_multiplier: 0.06 },
            ],
            girls: [{
                id_girl: 77,
                skill_tiers_info: {
                    1: { skill_points_used: 6 },
                    4: { skill_points_used: 5, icon: "tier4.png" },
                    5: { skill_points_used: 2 },
                },
                girl: { name: "Girl", element_data: { type: "light" } },
            }],
        },
    },
});

const showOpponents = (list: unknown) => { pageGlobals.opponents_list = list; };

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.useFakeTimers({ now: NOW });
    pageGlobals.shared = { Hero: { infos: { id: HERO_ID } } };
});

afterEach(() => {
    jest.useRealTimers();
    delete pageGlobals.opponents_list;
    delete unsafeWindow.shared;
    localStorage.clear();
    sessionStorage.clear();
});

describe("open fights against one opponent", () => {
    it.each<[string, unknown[] | undefined, number]>([
        ["none fought", [null, null, null], 3],
        ["one fought", [WON, null, null], 2],
        ["all fought", [WON, WON, WON], 0],
        ["no history", undefined, 0],
        ["more slots than a league week has fights", [null, null, null, null], 3],
    ])("%s", (_case, history, expected) => {
        expect(countOpenFights(history)).toBe(expected);
    });
});

describe("the snapshot of the league page", () => {
    it("keeps what the simulator reads and nothing that names a player", () => {
        showOpponents([listEntry(1000, [WON, null, null])]);

        expect(captureOpponentSnapshot(3600)).toBe(true);

        expect(JSON.parse(localStorage.getItem(STORED_KEY)!)).toEqual({
            timestamp: NOW,
            leagueEndsAt: NOW + HOUR_MS,
            opponents: [{
                openFights: 2,
                player: {
                    damage: 2000.5, defense: 300, remaining_ego: 40000, chance: 500,
                    team: {
                        theme_elements: [{ type: "darkness" }],
                        synergies: [
                            { element: { type: "fire" }, bonus_multiplier: 0.1 },
                            { element: { type: "stone" }, bonus_multiplier: 0.02 },
                            { element: { type: "sun" }, bonus_multiplier: 0.03 },
                            { element: { type: "water" }, bonus_multiplier: 0.04 },
                        ],
                        girls: [{
                            skill_tiers_info: { 4: { skill_points_used: 5 }, 5: { skill_points_used: 2 } },
                            girl: { element_data: { type: "light" } },
                        }],
                    },
                },
            }],
        });
    });

    it("leaves out the player and entries without a team", () => {
        showOpponents([
            listEntry(HERO_ID, [null, null, null]),
            { player: { id_fighter: 1001 } },
            {},
            listEntry(1002, [WON, WON, WON]),
        ]);

        captureOpponentSnapshot(3600);

        expect(readOpponentSnapshot()!.opponents.map((opponent) => opponent.openFights)).toEqual([0]);
    });

    it.each<[string, unknown]>([
        ["the list is missing", undefined],
        ["the list is empty", []],
        ["only the player is in it", [listEntry(HERO_ID, [])]],
    ])("keeps the stored one when %s", (_case, list) => {
        localStorage.setItem(STORED_KEY, "kept");
        showOpponents(list);

        expect(captureOpponentSnapshot(3600)).toBe(false);
        expect(localStorage.getItem(STORED_KEY)).toBe("kept");
    });
});

describe("reading the snapshot later", () => {
    it("is null while nothing is stored", () => {
        expect(readOpponentSnapshot()).toBeNull();
    });

    it("ends with the league", () => {
        showOpponents([listEntry(1000, [null, null, null])]);
        captureOpponentSnapshot(3600);

        jest.setSystemTime(NOW + HOUR_MS);
        expect(readOpponentSnapshot()).not.toBeNull();

        jest.setSystemTime(NOW + HOUR_MS + 1);
        expect(readOpponentSnapshot()).toBeNull();
    });

    it("lasts seven days when the end of the league is unknown", () => {
        showOpponents([listEntry(1000, [null, null, null])]);
        captureOpponentSnapshot(-1);

        jest.setSystemTime(NOW + 7 * DAY_MS);
        expect(readOpponentSnapshot()).not.toBeNull();

        jest.setSystemTime(NOW + 7 * DAY_MS + 1);
        expect(readOpponentSnapshot()).toBeNull();
    });

    it.each(["", "null", "5", "{broken", '{"timestamp":1700000000000}', '{"opponents":[]}'])(
        "reads the stored text %p as no snapshot", (text) => {
            localStorage.setItem(STORED_KEY, text);

            expect(readOpponentSnapshot()).toBeNull();
        });
});
