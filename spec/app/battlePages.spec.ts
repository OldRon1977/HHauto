import { MockHelper } from "../testHelpers/MockHelpers";
import { loadBlock, readNavigation } from "../testHelpers/PipelineBlock";

// Where the script goes from the page after a fight, asked through the block of
// the pipeline. What a troll fight for a girl brought is in
// spec/mechanics/trollRewards.spec.ts, the delays of league, season and penta
// drill are in the specs of these features.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
// World 6 is that of troll 5.
const LAST_TROLL = 5;

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));

function showPage(page: string, search = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", `${page}.html`, search);
    // The popup and the button of a fight; the popup is not shown yet.
    MockHelper.mockPage(page, `<div id="contains_all"><div id="new_battle"><div class="new-battle-buttons-container">
        <div class="new-battle-buttons-container"><button id="new-battle-skip-btn" class="blue_text_button"></button></div></div></div>
        <div id="rewards_popup" style="display: none"></div></div>`);
}

async function leave(page: string) {
    const block = loadBlock("handleGenericBattle");
    if (block.isReady({ currentPage: page }) !== true) return null;
    const { isBusy, isOk } = await block.run({ currentPage: page });
    return { isBusy, isOk };
}

describe("The page after a fight", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        MockHelper.mockGameGlobals({ heroLevel: 500 });
        unsafeWindow.shared!.Hero!.infos.questing = { id_world: LAST_TROLL + 1, choices_adventure: 0 };
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    interface Way { page: string; setting: string; target: string }
    const WAYS: Way[] = [
        { page: "league-battle", setting: "autoLeagues", target: "/leagues.html in 4000ms" },
        { page: "season-battle", setting: "autoSeason", target: "/season-arena.html in 2000ms" },
        { page: "pvp-arena", setting: "autoSeason", target: "/season-arena.html in 2000ms" },
        { page: "penta-drill-battle", setting: "autoPentaDrill", target: "/penta-drill-arena.html in 6000ms" },
        { page: "pantheon-battle", setting: "autoPantheon", target: "/pantheon.html in 2000ms" },
        { page: "labyrinth-battle", setting: "autoLabyrinth", target: "/labyrinth.html in 2000ms" },
    ];

    it.each(WAYS)("$page leads back to $target", async ({ page, setting, target }) => {
        setSetting(setting, "true");
        showPage(page);
        expect(await leave(page)).toEqual({ isBusy: true, isOk: true });
        expect(readNavigation()).toBe(target);
    });

    it.each(WAYS)("$page is not left while $setting is off, but keeps the loop busy", async ({ page }) => {
        showPage(page);
        expect(await leave(page)).toEqual({ isBusy: true, isOk: true });
        expect(readNavigation()).toBeNull();
    });

    it.each(["home", "troll-pre-battle", "pantheon-pre-battle"])("%s is none", async (page) => {
        showPage(page);
        expect(await leave(page)).toBeNull();
    });

    it.each([
        { title: "the slot is taken", changes: { busy: true } },
        { title: "a competition is about to end", changes: { canCollectCompetitionActive: false } },
    ])("waits while $title", ({ changes }) => {
        const block = loadBlock("handleGenericBattle");
        expect(block.isReady({ currentPage: "troll-battle" })).toBe(true);
        expect(block.isReady({ currentPage: "troll-battle", ...changes })).toBe(false);
    });

    it("waits while the loop is off", () => {
        setTemp("autoLoop", "false");
        expect(loadBlock("handleGenericBattle").isReady({ currentPage: "troll-battle" })).toBe(false);
    });

    it("comes after any action and leaves the last one as it was", async () => {
        showPage("league-battle");
        const block = loadBlock("handleGenericBattle");
        const changes = { currentPage: "league-battle", lastActionPerformed: "league" };
        expect(block.isReady(changes)).toBe(true);
        expect(await block.run(changes)).toEqual({ isOk: true, isBusy: true, lastAction: "league" });
    });

    it("pantheon-battle is left for a daily goal as well", async () => {
        setSetting("autoDailyGoals", "true");
        setTemp("dailyGoalsList", [{ anchor: "/pantheon.html", progress_data: { current: 0, max: 5 } }]);
        showPage("pantheon-battle");
        await leave("pantheon-battle");
        expect(readNavigation()).toBe("/pantheon.html in 2000ms");
    });

    describe("of a troll", () => {
        const TROLL_PAGE = (troll: number) => `/troll-pre-battle.html?id_opponent=${troll} in 2000ms`;
        const showBattle = (troll: number) => showPage("troll-battle", `id_opponent=${troll}`);
        const makeGirl = (is_mythic: boolean) => ({ girl_id: 1, event_id: "event_1", shards: 10, is_mythic, troll_id: 4 });
        /** The loop is off only while the script waits for the reward popup, before any navigation. */
        const LOOP_LOG = "to wait for troll rewards";
        const readLog = () => Object.values({ ...sessionStorage }).join("\n");

        it("leads back to the troll whatever the settings are", async () => {
            showBattle(4);
            expect(await leave("troll-battle")).toEqual({ isBusy: true, isOk: true });
            expect(readNavigation()).toBe(TROLL_PAGE(4));
            expect(readLog()).not.toContain(LOOP_LOG);
        });

        it("leads home when the address names no troll", async () => {
            showPage("troll-battle");
            await leave("troll-battle");
            expect(readNavigation()).toBe("/home.html in 2000ms");
        });

        it.each([
            { title: "the last troll", troll: LAST_TROLL, stored: "false" },
            { title: "another troll", troll: 4, stored: "true" },
        ])("a fight against $title leaves the battle the quest needs at $stored", async ({ troll, stored }) => {
            setTemp("autoTrollBattleSaveQuest", "true");
            showBattle(troll);
            await leave("troll-battle");
            expect(readTemp("autoTrollBattleSaveQuest")).toBe(stored);
        });

        it.each([
            { title: "the event girl", setting: "plusEvent", value: "eventGirl", isMythic: false },
            { title: "the mythic girl", setting: "plusEventMythic", value: "eventMythicGirl", isMythic: true },
        ])("waits for the reward of $title, unless her event is switched off", async ({ setting, value, isMythic }) => {
            setTemp(value, makeGirl(isMythic));
            showBattle(4);
            await leave("troll-battle");
            expect(readNavigation()).toBe(TROLL_PAGE(4));

            sessionStorage.clear();
            setTemp("autoLoop", "true");
            setTemp(value, makeGirl(isMythic));
            setSetting(setting, "true");
            await leave("troll-battle");
            expect(readNavigation()).toBeNull();
            expect(readLog()).toContain(LOOP_LOG);
        });

        it.each([
            { title: "reads the reward for a raid at this troll", trollId: 4, isRead: true },
            { title: "does not for a raid at another troll", trollId: 3, isRead: false },
        ])("$title and leads back to the troll", async ({ trollId, isRead }) => {
            setTemp("loveRaids", [{ id_girl: 3, trollId, girl_shards: 40 }]);
            showBattle(4);
            await leave("troll-battle");
            expect(readNavigation()).toBe(TROLL_PAGE(4));
            expect(readLog().includes(LOOP_LOG)).toBe(isRead);
        });
    });
});
