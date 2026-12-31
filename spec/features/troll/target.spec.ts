import { MockHelper } from "../../testHelpers/MockHelpers";
import { storeHaremSize } from "../../testHelpers/HaremSize";
import { MAIN_WORLD_KEY, openTrollPages, rememberTrollAnswers } from "../../testHelpers/TrollPages";
import type { TrollPages } from "../../testHelpers/TrollPages";

// Which troll the script fights, and the row of the status panel. Which trolls
// are open is in spec/mechanics/trolls.spec.ts, which raid is chosen in
// spec/mechanics/loveRaids.spec.ts.

const HOUR_MS = 3_600_000;
/** Settings of the menu's choice of the troll. */
const FIRST_WITH_GIRLS = "98";
const LAST_WITH_GIRLS = "99";

// The navigation runs once per page load, so each page loads the script anew.
function loadPage() {
    jest.resetModules();
    const { troll } = require("../../../src/features/troll/feature") as typeof import("../../../src/features/troll/feature");
    const { chooseTroll } = require("../../../src/features/troll/target") as typeof import("../../../src/features/troll/target");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { ConfigHelper } = require("../../../src/game/ConfigHelper") as typeof import("../../../src/game/ConfigHelper");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    return {
        chooseTroll,
        takeFightStep: troll.takeFightStep,
        /** The rows of the status panel that belong to the trolls, as [label, value]. */
        renderRows: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").toArray()
                .map((row) => [$(".pInfoLabel", row).text(), $(".pInfoValue", row).text()])
                .filter(([label]) => /^(Battle Troll|Next troll)/.test(label));
        },
        ConfigHelper,
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const storeSnapshot = (girlsLeft: number[]) => setTemp("trollWithGirls", JSON.stringify(girlsLeft));
const readSnapshot = () => JSON.parse(readTemp("trollWithGirls") ?? "null") as number[] | null;
const readTarget = () => (JSON.parse(readTemp("LastPageCalled") ?? "{}") as { page?: string }).page;

function setWorld(id_world: number, choices_adventure = 0) {
    unsafeWindow.shared!.Hero!.infos.questing = { id_world, choices_adventure };
}

function fightTrolls(selected?: string) {
    setSetting("autoTrollBattle", "true");
    if (selected !== undefined) setSetting("autoTrollSelectedIndex", selected);
}

type GirlRecord = { id_girl: number, shards: number };
const game = () => unsafeWindow as unknown as { girlsDataList?: unknown, girls_data_list?: unknown };
const owned = (...ids: number[]): GirlRecord[] => ids.map((id_girl) => ({ id_girl, shards: 100 }));
/** Girls that belong to no troll. */
const ownedElsewhere = (count: number) => owned(...Array.from({ length: count }, (_, i) => 5000 + i));

/** The home page with a list in which every girl of every troll is won, except those of these trolls. */
function showHomeWithGirlsLeftAt(trolls: number[], page: ReturnType<typeof loadPage>) {
    const girlsByTroll = page.ConfigHelper.getHHScriptVars("trollGirlsID");
    game().girlsDataList = girlsByTroll
        .filter((_, index) => !trolls.includes(index + 1))
        .flatMap((tiers) => owned(...tiers.flat().map(Number)));
}

describe("The troll to fight", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let trollPages: TrollPages;

    beforeEach(() => {
        // They run on by themselves; faked only so that no navigation outlives its test.
        jest.useFakeTimers({ advanceTimers: true });
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(500);
        MockHelper.mockEnergiesFight(15, 20);
        setWorld(5);
        trollPages = openTrollPages();
    });

    afterEach(async () => {
        await trollPages.close();
        jest.clearAllTimers();
        jest.useRealTimers();
        delete game().girlsDataList;
        delete game().girls_data_list;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("by the player's choice", () => {
        it.each([
            { title: "none while troll battles are off", isOn: "false", selected: undefined, troll: 0 },
            { title: "the last open one without a choice", isOn: "true", selected: undefined, troll: 4 },
            { title: "the last open one for 0", isOn: "true", selected: "0", troll: 4 },
            { title: "the last open one for an empty choice", isOn: "true", selected: "", troll: 4 },
            { title: "the last open one for an unreadable choice", isOn: "true", selected: "abc", troll: 4 },
            { title: "the chosen one", isOn: "true", selected: "3", troll: 3 },
            { title: "the last open one instead of a locked one", isOn: "true", selected: "7", troll: 4 },
        ])("is $title", ({ isOn, selected, troll }) => {
            setSetting("autoTrollBattle", isOn);
            if (selected !== undefined) setSetting("autoTrollSelectedIndex", selected);
            expect(loadPage().chooseTroll()).toBe(troll);
        });

        it("is the first one in a world whose troll the script does not know", () => {
            setWorld(999);
            fightTrolls();
            expect(loadPage().chooseTroll()).toBe(1);
        });
    });

    // In world 1 no troll is open. Troll 1 answers "Troll not available yet!"
    // on a page the script does not start on, so nothing leads away from it.
    describe("in world 1, before any troll is open", () => {
        it("is none", () => {
            setWorld(1);
            fightTrolls();
            expect(loadPage().chooseTroll()).toBe(0);
        });

        it("leads to no fight", async () => {
            setWorld(1);
            fightTrolls();
            await expect(loadPage().takeFightStep()).resolves.toBe(false);
            expect(readTarget()).toBeUndefined();
        });

        it("is troll 1 once world 2 has opened it", () => {
            setWorld(2);
            fightTrolls();
            expect(loadPage().chooseTroll()).toBe(1);
        });
    });

    // A quest step that demands a battle is a reason to fight of its own.
    describe("for a quest that needs a battle", () => {
        it.each([
            { title: "the last open one with troll battles off", isOn: "false", world: 5, troll: 4 },
            { title: "the last open one instead of the chosen one", isOn: "true", world: 5, troll: 4 },
            { title: "none in world 1", isOn: "false", world: 1, troll: 0 },
        ])("is $title", ({ isOn, world, troll }) => {
            setWorld(world);
            setSetting("autoTrollBattle", isOn);
            setSetting("autoTrollSelectedIndex", "2");
            setTemp("autoTrollBattleSaveQuest", "true");
            setTemp("questRequirement", "battle");
            expect(loadPage().chooseTroll()).toBe(troll);
            expect(readTemp("questRequirement")).toBe("none");
        });

        it("is none once the quest has its battle", () => {
            setSetting("autoTrollBattle", "false");
            setTemp("autoTrollBattleSaveQuest", "false");
            setTemp("questRequirement", "battle");
            expect(loadPage().chooseTroll()).toBe(0);
            expect(readTemp("questRequirement")).toBe("battle");
        });
    });

    describe("for the girl of an event", () => {
        const EVENT_GIRL = { girl_id: 11, is_mythic: false, shards: 50, troll_id: 3, event_id: "event_1" };
        const MYTHIC_GIRL = { girl_id: 22, is_mythic: true, shards: 30, troll_id: 2, event_id: "mythic_event_1" };

        function showEvents(...runningIds: string[]) {
            setSetting("plusEvent", "true");
            setSetting("plusEventMythic", "true");
            setTemp("eventGirl", JSON.stringify(EVENT_GIRL));
            setTemp("eventsList", JSON.stringify(Object.fromEntries(runningIds.map((id) =>
                [id, { id, type: "event", isCompleted: false, seconds_before_end: Date.now() + HOUR_MS }]))));
            const page = loadPage();
            page.setTimer("eventGoing", 3600);
            page.setTimer("eventMythicGoing", 3600);
            return page;
        }

        it("is hers", () => {
            expect(showEvents("event_1").chooseTroll()).toBe(3);
        });

        it("is that of the mythic girl first", () => {
            setTemp("eventMythicGirl", JSON.stringify(MYTHIC_GIRL));
            expect(showEvents("event_1", "mythic_event_1").chooseTroll()).toBe(2);
        });

        it("is that of the other girl when the mythic event is over, and the mythic girl is forgotten", () => {
            setTemp("eventMythicGirl", JSON.stringify(MYTHIC_GIRL));
            expect(showEvents("event_1").chooseTroll()).toBe(3);
            expect(readTemp("eventMythicGirl")).toBeNull();
        });

        it("waits for the answer about the chosen side troll when the event is over", () => {
            setWorld(24);
            fightTrolls("23");
            expect(showEvents().chooseTroll()).toBe(-1);
            expect(trollPages.askedFor()).toEqual(["/troll-pre-battle.html?id_opponent=23"]);
        });

        it("is not looked up by the status row in a way that forgets her or leaves the page", () => {
            setTemp("Debug", "true");
            fightTrolls(FIRST_WITH_GIRLS);
            const page = showEvents();
            const events = readTemp("eventsList");
            expect(page.renderRows()[1]).toEqual(["Next troll: Latest (0)", ""]);
            expect(JSON.parse(readTemp("eventGirl")!)).toEqual(EVENT_GIRL);
            expect(readTemp("eventsList")).toBe(events);
            expect(page.checkTimer("eventGoing")).toBe(false);
            expect(readTemp("autoLoop")).not.toBe("false");
            expect(readTarget()).toBeUndefined();
        });

        it("is that of the other girl in the status row, too, when the mythic event is over", () => {
            setTemp("Debug", "true");
            fightTrolls();
            setTemp("eventMythicGirl", JSON.stringify(MYTHIC_GIRL));
            const [, [label]] = showEvents("event_1").renderRows();
            expect(label).toMatch(/\(3\)$/);
            expect(JSON.parse(readTemp("eventMythicGirl")!)).toEqual(MYTHIC_GIRL);
        });

        it("is none while the timer of the event does not run", () => {
            const page = showEvents("event_1");
            page.clearTimer("eventGoing");
            expect(page.chooseTroll()).toBe(0);
        });
    });

    // Raids come before the chosen troll, they do not replace it.
    describe("with a raid at troll 3 and troll 2 chosen", () => {
        it.each([
            { title: "that of the raid the player chose", isOn: "true", raid: "3_33", troll: 3 },
            { title: "that of the first raid when the player wants that", isOn: "true", raid: "first", troll: 3 },
            { title: "the chosen troll without a chosen raid", isOn: "true", raid: "0", troll: 2 },
            { title: "the chosen troll when the chosen raid is over", isOn: "true", raid: "4_44", troll: 2 },
            { title: "none without a chosen raid and with troll battles off", isOn: "false", raid: "0", troll: 0 },
        ])("is $title", ({ isOn, raid, troll }) => {
            fightTrolls("2");
            setSetting("autoTrollBattle", isOn);
            setSetting("plusLoveRaid", "true");
            setSetting("autoLoveRaidSelectedIndex", raid);
            setTemp("loveRaids", JSON.stringify([{ trollId: 3, id_girl: 33, girl_shards: 50, girlGrade: 3 }]));
            expect(loadPage().chooseTroll()).toBe(troll);
        });
    });

    describe("with a raid of the wanted stars at troll 3, whose girl is won and has a skin left", () => {
        it.each([
            { title: "the chosen troll when skins are not wanted", skins: "false", raid: "0", troll: 2 },
            { title: "that of the chosen raid when skins are not wanted", skins: "false", raid: "1_11", troll: 1 },
            { title: "hers when skins are wanted", skins: "true", raid: "1_11", troll: 3 },
        ])("is $title", ({ skins, raid, troll }) => {
            fightTrolls("2");
            setSetting("plusGirlSkins", skins);
            setSetting("plusLoveRaid", "true");
            setSetting("autoLoveRaidSelectedIndex", raid);
            setSetting("autoLoveRaidMythicOnly", "min3");
            setTemp("loveRaids", JSON.stringify([
                { trollId: 3, id_girl: 33, girl_shards: 100, girlGrade: 3, skin_to_win: true },
                { trollId: 1, id_girl: 11, girl_shards: 50, girlGrade: 1 },
            ]));
            expect(loadPage().chooseTroll()).toBe(troll);
        });
    });

    describe("with girls left to win", () => {
        it.each([
            { title: "the first one", selected: FIRST_WITH_GIRLS, left: [2, 3], troll: 2 },
            { title: "the last one", selected: LAST_WITH_GIRLS, left: [2, 3], troll: 3 },
            { title: "the last open one", selected: LAST_WITH_GIRLS, left: [2, 6], troll: 2 },
            { title: "none when every girl is won", selected: LAST_WITH_GIRLS, left: [], troll: 0 },
        ])("is $title", ({ selected, left, troll }) => {
            fightTrolls(selected);
            // What an earlier page left behind: girls everywhere (#1780).
            storeSnapshot([1, 1, 1, 1, 1]);
            const page = loadPage();
            showHomeWithGirlsLeftAt(left, page);
            expect(page.chooseTroll()).toBe(troll);
        });

        it("is that of the raid the player chose when no troll has girls", () => {
            fightTrolls(LAST_WITH_GIRLS);
            setSetting("plusLoveRaid", "true");
            setSetting("autoLoveRaidSelectedIndex", "3_33");
            setTemp("loveRaids", JSON.stringify([{ trollId: 3, id_girl: 33, girl_shards: 50, girlGrade: 3 }]));
            const page = loadPage();
            showHomeWithGirlsLeftAt([], page);
            expect(page.chooseTroll()).toBe(3);
        });

        it("goes by the stored counts on a page without a list", () => {
            fightTrolls(LAST_WITH_GIRLS);
            storeSnapshot([0, 2, 0, 0]);
            expect(loadPage().chooseTroll()).toBe(2);
            expect(readTarget()).toBeUndefined();
        });

        it("fetches the list from the waifu page when nothing is stored", () => {
            fightTrolls(FIRST_WITH_GIRLS);
            expect(loadPage().chooseTroll()).toBe(-1);
            expect(readTarget()).toBe("/waifu.html");
            expect(readTemp("autoLoop")).toBe("false");
        });

        // Going there again would only reload it, every four seconds, and going
        // home would lead straight back.
        it("stays away from the waifu page for ten minutes when that had no list", () => {
            fightTrolls(FIRST_WITH_GIRLS);
            MockHelper.mockPage("waifu");
            const page = loadPage();
            expect(page.chooseTroll()).toBe(0);
            expect(page.getSecondsLeft("nextTrollWaifuListAttempt")).toBe(600);

            MockHelper.mockPage("home");
            expect(page.chooseTroll()).toBe(0);
            expect(readTarget()).toBeUndefined();

            page.clearTimer("nextTrollWaifuListAttempt");
            expect(page.chooseTroll()).toBe(-1);
            expect(readTarget()).toBe("/waifu.html");
        });
    });

    // Every girl missing in the list counts as still to be won, so a list that
    // is not the whole harem would report the maximum for every troll (#1864).
    describe("counting the girls left", () => {
        /** The counts by troll, null when the list was refused. */
        function count() {
            fightTrolls(LAST_WITH_GIRLS);
            loadPage().chooseTroll();
            return readSnapshot();
        }

        it("refuses a list shorter than the harem", () => {
            storeHaremSize(680);
            game().girlsDataList = ownedElsewhere(6);
            expect(count()).toBeNull();
        });

        it("counts with a list as long as the harem", () => {
            storeHaremSize(10);
            game().girlsDataList = [...owned(8, 9, 10), ...ownedElsewhere(7)];
            // Troll 1 has five girls: 8, 9, 10 and two more.
            expect(count()![0]).toBe(2);
        });

        it("counts with any list while the size of the harem is unknown", () => {
            game().girlsDataList = ownedElsewhere(6);
            expect(count()![0]).toBe(5);
        });

        it("counts a girl with too few shards as left", () => {
            game().girlsDataList = [...owned(8, 9), { id_girl: 10, shards: 99 }];
            expect(count()![0]).toBe(3);
        });

        it("counts with a list the game keyed by girl", () => {
            game().girlsDataList = Object.fromEntries(owned(8, 9, 10).map((girl) => [girl.id_girl, girl]));
            expect(count()![0]).toBe(2);
        });

        it("prefers the list another script keeps over that of the home page", () => {
            localStorage.setItem("HHS.HHPNMap", JSON.stringify(owned(8, 9, 10).map((girl) => [girl.id_girl, girl])));
            game().girlsDataList = ownedElsewhere(6);
            expect(count()![0]).toBe(2);
        });

        it("takes the page's list when that of the other script is unreadable", () => {
            localStorage.setItem("HHS.HHPNMap", "{");
            game().girlsDataList = owned(8, 9, 10);
            expect(count()![0]).toBe(2);
        });

        it("takes the waifu page's own list, however long it is", () => {
            MockHelper.mockPage("waifu");
            storeHaremSize(30);
            localStorage.setItem("HHS.HHPNMap", JSON.stringify(ownedElsewhere(6).map((girl) => [girl.id_girl, girl])));
            game().girls_data_list = [...owned(8, 9, 10), ...ownedElsewhere(21)];
            expect(count()![0]).toBe(2);
        });

        // Trolls 20 and 21 of hentaiheroes belong to a side adventure (#1875).
        it("counts the girls of side trolls only on a side adventure", () => {
            game().girlsDataList = ownedElsewhere(6);
            expect(count()!.slice(19, 21)).toEqual([0, 0]);
            setWorld(22, 1);
            expect(count()!.slice(19, 21)).toEqual([4, 3]);
        });

        it.each([
            { name: "Stheno", domain: "www.hentaiheroes.com", world: 25, troll: 23, girls: 3 },
            { name: "Cunt City Police", domain: "www.hentaiheroes.com", world: 27, troll: 25, girls: 3 },
            { name: "Assaka Middle Management", domain: "www.hentaiheroes.com", world: 28, troll: 26, girls: 3 },
            { name: "Rex & Kate", domain: "www.transpornstarharem.com", world: 15, troll: 11, girls: 4 },
        ])("knows the $girls girls of $name", ({ domain, world, troll, girls }) => {
            MockHelper.mockDomain(domain, "home.html");
            setWorld(world);
            game().girlsDataList = ownedElsewhere(1);
            expect(count()![troll - 1]).toBe(girls);
        });

        it("knows nine trolls on Gay Pornstar Harem", () => {
            MockHelper.mockDomain("www.gaypornstarharem.com", "home.html");
            setWorld(18);
            fightTrolls(LAST_WITH_GIRLS);
            game().girlsDataList = ownedElsewhere(1);
            expect(loadPage().chooseTroll()).toBe(9);
            expect(readSnapshot()).toHaveLength(9);
        });
    });

    // A side troll the game has not opened answers "Troll not available yet!",
    // and the script would go there again and again (#1875).
    describe("when that is a side troll", () => {
        it("skips one that is not open among those with girls left", () => {
            setWorld(24);
            fightTrolls(LAST_WITH_GIRLS);
            storeSnapshot([0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 1, 3, 0]);
            expect(loadPage().chooseTroll()).toBe(18);
        });

        it.each([
            { title: "the last main troll while the chosen one is closed", world: [24, 0], selected: "23", answers: { 23: false }, troll: 22 },
            { title: "the chosen one once the game has opened it", world: [24, 0], selected: "23", answers: { 23: true }, troll: 23 },
            { title: "the chosen one from another side adventure", world: [25, 0], selected: "20", answers: { 20: true }, troll: 20 },
            { title: "the chosen one on its own adventure", world: [23, 1], selected: "21", answers: {}, troll: 21 },
        ])("is $title", ({ world: [world, choices], selected, answers, troll }) => {
            setWorld(world, choices);
            rememberTrollAnswers(answers as Record<number, boolean>);
            fightTrolls(selected);
            expect(loadPage().chooseTroll()).toBe(troll);
            expect(trollPages.askedFor()).toEqual([]);
        });

        it.each([23, 25])("asks the game about troll %i and waits instead of fighting another one", (troll) => {
            setWorld(24);
            fightTrolls(String(troll));
            expect(loadPage().chooseTroll()).toBe(-1);
            expect(trollPages.askedFor()).toEqual([`/troll-pre-battle.html?id_opponent=${troll}`]);
        });

        it("bounds the main trolls by the stored main world", () => {
            setWorld(25);
            localStorage.setItem(MAIN_WORLD_KEY, "5");
            fightTrolls(FIRST_WITH_GIRLS);
            // Troll 6 has girls left, but world 5 opens only trolls 1 to 4.
            storeSnapshot([0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]);
            expect(loadPage().chooseTroll()).toBe(23);
        });
    });

    describe("without a choice, the last one", () => {
        it.each([
            { where: "world 25", domain: "www.hentaiheroes.com", world: 25, troll: 23 },
            { where: "world 27", domain: "www.hentaiheroes.com", world: 27, troll: 25 },
            { where: "world 28", domain: "www.hentaiheroes.com", world: 28, troll: 26 },
            { where: "world 18 of Gay Pornstar Harem", domain: "www.gaypornstarharem.com", world: 18, troll: 9 },
            { where: "its side world 15", domain: "www.gaypornstarharem.com", world: 15, mainWorld: "18", troll: 9 },
            { where: "side world 12 of Trans Pornstar Harem", domain: "www.transpornstarharem.com", world: 12, mainWorld: "15", troll: 11 },
            { where: "side world 21 of Pornstar Harem", domain: "www.pornstarharem.com", world: 21, mainWorld: "29", troll: 20 },
            { where: "its world 24", domain: "www.pornstarharem.com", world: 24, troll: 15 },
        ])("is $troll in $where", ({ domain, world, mainWorld, troll }) => {
            MockHelper.mockDomain(domain, "home.html");
            setWorld(world);
            if (mainWorld) localStorage.setItem(MAIN_WORLD_KEY, mainWorld);
            fightTrolls();
            expect(loadPage().chooseTroll()).toBe(troll);
        });

        it("is none while the game is asked, whatever the old key for the main world says", () => {
            MockHelper.mockDomain("www.gaypornstarharem.com", "home.html");
            setWorld(15);
            localStorage.setItem("HHAuto_Temp_MainAdventureWorldID", "15");
            fightTrolls();
            expect(loadPage().chooseTroll()).toBe(0);
            expect(trollPages.askedFor()).toEqual(["/troll-pre-battle.html?id_opponent=5"]);
        });

        it("is the last one the game says is open without a stored main world", () => {
            MockHelper.mockDomain("www.gaypornstarharem.com", "home.html");
            setWorld(15);
            rememberTrollAnswers({ 5: true, 7: true, 8: true, 9: true });
            fightTrolls();
            expect(loadPage().chooseTroll()).toBe(9);
        });
    });

    describe("the status rows", () => {
        beforeEach(() => {
            setSetting("showInfo", "true");
            setSetting("waitforContest", "false");
            fightTrolls();
        });

        it("show the energy", () => {
            expect(loadPage().renderRows()).toEqual([["Battle Troll 15/20", ""]]);
        });

        it.each([
            { amount: 15, value: "Wait run threshold" },
            { amount: 18, value: "" },
        ])("show the thresholds at $amount", ({ amount, value }) => {
            MockHelper.mockEnergiesFight(amount, 20);
            setSetting("autoTrollThreshold", "5");
            setSetting("autoTrollRunThreshold", "18");
            expect(loadPage().renderRows()).toEqual([[`Battle Troll ${amount}/20 (5<${amount}<=18)`, value]]);
        });

        it("say that the script waits for the next contest", () => {
            setSetting("waitforContest", "true");
            const page = loadPage();
            page.setTimer("nextContestTime", 600);
            expect(page.renderRows()).toEqual([["Battle Troll 15/20 : Wait for contest", ""]]);
        });

        it("are not there while troll battles are off", () => {
            setSetting("autoTrollBattle", "false");
            expect(loadPage().renderRows()).toEqual([]);
        });

        it("name the next troll in debug mode", () => {
            setTemp("Debug", "true");
            expect(loadPage().renderRows()).toEqual([["Battle Troll 15/20", ""], ["Next troll: Edwarda (4)", ""]]);
        });

        it("change nothing while they look for the next troll", () => {
            setTemp("Debug", "true");
            setTemp("questRequirement", "battle");
            setTemp("autoTrollBattleSaveQuest", "true");
            fightTrolls(LAST_WITH_GIRLS);
            expect(loadPage().renderRows()[1]).toEqual(["Next troll: Latest (0)", ""]);
            expect(readTarget()).toBeUndefined();

            game().girlsDataList = ownedElsewhere(6);
            expect(loadPage().renderRows()[1]).toEqual(["Next troll: Edwarda (4)", ""]);
            expect(readSnapshot()).toBeNull();
            expect(readTemp("questRequirement")).toBe("battle");
        });
    });
});
