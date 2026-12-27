import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The quests, asked through the pipeline: when the block starts, what its step
// does while a quest waits, and what it does on the quest pages.

const NOW = new Date("2026-12-26T12:00:00Z").getTime();
const DAY = 86_400;
const HOME = "/home.html";
const SIDE_QUESTS = "/side-quests.html";
const SPEND_QUEST_ENERGY = JSON.stringify({ dataType: "Map", value: [["quest", 1]] });

const setSettings = (settings: Record<string, string>) =>
    Object.entries(settings).forEach(([name, value]) => MockHelper.mockSetting(name, value));
const readSetting = (name: string) => localStorage.getItem(`HHAuto_Setting_${name}`);
const setTemps = (values: Record<string, string>) =>
    Object.entries(values).forEach(([name, value]) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value));
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
/** What the quest waits for. */
const need = (requirement: string) => setTemps({ questRequirement: requirement });
const readNeed = () => readTemp("questRequirement");
const hero = () => unsafeWindow.shared!.Hero!;
/** The points of quest energy the player has. */
const setEnergy = (energy: number) => MockHelper.mockEnergiesQuest(energy, 100);
const setFightEnergy = (energy: number) => MockHelper.mockEnergiesFight(energy, 20);
const setMoney = (money: number) => { hero().currencies = { soft_currency: money, hard_currency: 750 } as never; };
/** Where the game says the main adventure stands. */
const setMainQuest = (id_quest: number, current_url: string) =>
    Object.assign(hero().infos, { questing: { id_world: 5, choices_adventure: 0, id_quest, current_url } });

// A navigation can be scheduled once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../../src/config/HHStoredVars");
    const { registerEventKinds } = require("../../../src/app/eventKinds") as typeof import("../../../src/app/eventKinds");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    registerEventKinds();
    const kick = jest.fn();
    setAutoLoopKick(kick);
    const block = pipeline.find(({ name }) => name === "handleQuest")!;
    const makeContext = (changes: Partial<AutoLoopContext> = {}): AutoLoopContext => ({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: document.getElementById("hh_hentai")!.getAttribute("page")!, ...changes,
    });
    return {
        kick,
        canStart: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** Runs the step and what follows from it. */
        run: async (changes?: Partial<AutoLoopContext>) => {
            const context = makeContext(changes);
            const run = block.steps[0].fn(context);
            await jest.advanceTimersByTimeAsync(5000);
            expect(await run).toEqual({ ok: true });
            return { isBusy: context.busy };
        },
        setTimer: timers.setTimer,
        /** Seconds from the start of the test to the end of the timer, undefined when it is not set. */
        readTimer: (name: string) => {
            const end = timers.getTimer(name);
            return end === -1 ? undefined : (end - NOW) / 1000;
        },
    };
}

/** The addresses the script goes to; only the log has the whole ones. */
const readTargets = () => [...Object.values({ ...sessionStorage }).join("\n").matchAll(/GotoPage : (\S+) in/g)].map(([, url]) => url);

let clicks: string[] = [];
function showPage(page: string, path: string, body = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", path);
    MockHelper.mockPage(page, `<input type="checkbox" id="autoQuest" checked><input type="checkbox" id="autoSideQuest" checked>${body}`);
    document.querySelectorAll("button, close").forEach((element) => {
        element.addEventListener("click", () => { clicks.push(element.id || `${element.closest(".popup")!.id} ${element.className}`); });
    });
}
const showHome = () => { showPage("home", HOME); };
const showQuest = (body = "", id = 205) => { showPage("quest", `/quest/${id}`, body); };
const showSideQuests = (body = "") => { showPage("side-quests", SIDE_QUESTS, body); };

const controls = (body: string) => `<div id="controls">${body}</div>`;
const NEXT = `<button id="free" class="next-button">Continue</button>`;
// A koban price behind a confirmation, beside the next button.
const SKIP = `<button id="skip-quest" class="blue_text_button"><div class="hc-cost">30</div></button>`;
const pay = (price: string, icon: "energy_quest_icn" | "soft_currency_icn") => controls(`<button id="pay" class="next-button">
    <div class="action-cost"><span class="${icon}"></span><span class="price">${price}</span></div></button>`);
const LEVEL_UP = `<div id="level_up" class="popup"><button class="blue_button_L">Ok</button></div>`;
const NO_MONEY = `<div id="not_enough_SC_popup" class="popup">You lack <span rel="money">5,928</span><close class="closable"></close></div>`;
// A finished quest shows the two arrows and no .next-button.
const ARCHIVE = controls(`<button id="archive-back" class="finished"></button><button id="archive-next" class="finished"></button>`);

describe("the block of the quests", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;
    const savedFetch = globalThis.fetch;
    let fetchPage: jest.Mock;
    /** What the game answers for the page of the next world. */
    const answerWorld = (html: string, ok = true) => { fetchPage.mockResolvedValue({ ok, text: () => Promise.resolve(html) }); };

    beforeAll(() => { showHome(); loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        clicks = [];
        fetchPage = jest.fn();
        globalThis.fetch = fetchPage;
        answerWorld(`<div id="msg_bunny"><p>You can't access this world yet.</p></div>`);
        MockHelper.mockGameGlobals({
            heroLevel: 500, energies: { fight: { amount: 9, max: 20 } },
            settings: { autoQuest: "true", autoSideQuest: "false", autoQuestThreshold: "10", autoTrollBattle: "false" },
        });
        setTemps({ autoLoop: "true", questRequirement: "none", autoTrollBattleSaveQuest: "false" });
        setMainQuest(205, "/quest/205");
        setEnergy(50);
        setMoney(50_000);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        HTMLElement.prototype.getClientRects = savedRects;
        globalThis.fetch = savedFetch;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("starts", () => {
        beforeEach(showHome);

        it.each<{ title: string, needs?: string, energy?: number, money?: number, power?: number, temps?: Record<string, string>,
            settings?: Record<string, string>, expected: boolean }>([
            { title: "above the energy to keep", energy: 11, expected: true },
            { title: "not at the energy to keep", energy: 10, expected: false },
            { title: "below it when energy is to be spent before the rest", energy: 1, temps: { paranoiaSpendings: SPEND_QUEST_ENERGY }, expected: true },
            { title: "with the energy a step needs", needs: "*20", energy: 20, expected: true },
            { title: "not with less energy than a step needs", needs: "*20", energy: 19, expected: false },
            { title: "not with the energy for a step at the energy to keep", needs: "*5", energy: 10, expected: false },
            { title: "with more money than a step needs", needs: "$12000", money: 12_001, expected: true },
            { title: "not with just the money a step needs", needs: "$12000", money: 12_000, expected: false },
            { title: "with the fight energy a step needs", needs: "P10", power: 10, expected: true },
            { title: "not with less fight energy", needs: "P10", power: 9, expected: false },
            { title: "for a battle nobody else fights", needs: "battle", temps: { autoTrollBattleSaveQuest: "true" }, expected: true },
            { title: "to save a battle for the quest", needs: "battle", settings: { autoTrollBattle: "true" }, expected: true },
            { title: "not for a battle the troll block fights", needs: "battle", settings: { autoTrollBattle: "true" },
                temps: { autoTrollBattleSaveQuest: "true" }, expected: false },
            { title: "for side quests alone", settings: { autoQuest: "false", autoSideQuest: "true" }, expected: true },
            { title: "not with both kinds off", settings: { autoQuest: "false" }, expected: false },
            { title: "not while the loop is held", temps: { autoLoop: "false" }, expected: false },
            ...["outfit", "unknownQuestButton", "garbage", "$garbage"]
                .map((needs) => ({ title: `to deal with "${needs}"`, needs, energy: 0, expected: true })),
        ])("$title", ({ needs, energy, money, power, temps = {}, settings = {}, expected }) => {
            if (needs !== undefined) need(needs);
            if (energy !== undefined) setEnergy(energy);
            if (money !== undefined) setMoney(money);
            if (power !== undefined) setFightEnergy(power);
            setTemps(temps);
            setSettings(settings);
            expect(loadPage().canStart()).toBe(expected);
        });

        it.each<{ title: string, changes: Partial<AutoLoopContext>, expected: boolean }>([
            { title: "not while the script is busy", changes: { busy: true }, expected: false },
            { title: "not while it waits for a contest", changes: { canCollectCompetitionActive: false }, expected: false },
            { title: "not while something else is going on", changes: { lastActionPerformed: "troll" }, expected: false },
            { title: "after its own step", changes: { lastActionPerformed: "quest" }, expected: true },
        ])("$title", ({ changes, expected }) => {
            expect(loadPage().canStart(changes)).toBe(expected);
        });

        it("on a quest page while the quest waits, to leave it", () => {
            need("*60");
            showQuest();
            expect(loadPage().canStart()).toBe(true);
            showSideQuests();
            expect(loadPage().canStart()).toBe(true);
        });

        it.each([
            { needs: "*60", blocked: "true" }, { needs: "$60000", blocked: "true" }, { needs: "P10", blocked: "true" }, { needs: "*5", blocked: null },
        ])("not for $needs, and the rest does not wait for its energy: $blocked", ({ needs, blocked }) => {
            need(needs);
            setEnergy(needs === "*5" ? 10 : 50);
            expect(loadPage().canStart()).toBe(false);
            expect(readTemp("paranoiaQuestBlocked")).toBe(blocked);
        });

        it("only 2 seconds after it had nothing to do", () => {
            setEnergy(0);
            const { canStart } = loadPage();
            expect(canStart()).toBe(false);
            setEnergy(50);
            jest.advanceTimersByTime(1999);
            expect(canStart()).toBe(false);
            jest.advanceTimersByTime(1);
            expect(canStart()).toBe(true);
        });
    });

    describe("while a quest waits", () => {
        it.each([
            { title: "for energy", needs: "*60" },
            { title: "for money", needs: "$60000" },
            { title: "for fight energy", needs: "P10" },
            { title: "for energy above the one to keep", needs: "none", energy: 0 },
        ])("$title goes home from the quest page, and stays elsewhere", async ({ needs, energy = 50 }) => {
            need(needs);
            setEnergy(energy);
            showHome();
            expect(await loadPage().run()).toEqual({ isBusy: false });
            expect(readTargets()).toEqual([]);

            showQuest(controls(NEXT));
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect(readTargets()).toEqual([HOME]);
            expect([readNeed(), clicks]).toEqual([needs, []]);
        });

        it.each([
            { title: "energy", needs: "*20" }, { title: "money", needs: "$12000" }, { title: "fight energy", needs: "P10" },
        ])("goes on once it has the $title", async ({ needs }) => {
            need(needs);
            setFightEnergy(10);
            showHome();
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect([readNeed(), readTargets()]).toEqual(["none", ["/quest/205"]]);
        });

        // Else the blocks after this one never get their turn (#1752).
        it("is not busy when it cannot go anywhere", async () => {
            Object.assign(hero().infos, { questing: undefined });
            showHome();
            expect(await loadPage().run()).toEqual({ isBusy: false });
            expect(readTargets()).toEqual([]);
        });

        // The balance that let the refused click through may still be the stale one.
        it("does not trust the money while the game has just refused it", async () => {
            need("$12000");
            showQuest();
            const page = loadPage();
            page.setTimer("nextQuestMoneyAttempt", 60);
            await page.run();
            expect([readNeed(), readTargets()]).toEqual(["$12000", [HOME]]);
        });

        it.each(["$garbage", "garbage"])("blocks the energy for the rest on an unreadable need: %s", async (needs) => {
            need(needs);
            showHome();
            await loadPage().run();
            expect([readNeed(), readTemp("paranoiaQuestBlocked")]).toEqual([needs === "garbage" ? "garbage" : "none", "true"]);
        });
    });

    describe("a step that needs a battle", () => {
        beforeEach(() => {
            need("battle");
            showHome();
        });

        // The mark alone must not end the attempts: no one else fights with troll battles off.
        it.each(["false", "true"])("is fought with troll battles off, whether it is marked or not: %s", async (marked) => {
            setTemps({ autoTrollBattleSaveQuest: marked });
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect(readTargets()).toEqual(["/troll-pre-battle.html?id_opponent=4"]);
            expect(readTemp("autoTrollBattleSaveQuest")).toBe("true");
        });

        it("is left to the troll block with troll battles on", async () => {
            setSettings({ autoTrollBattle: "true" });
            expect(await loadPage().run()).toEqual({ isBusy: false });
            expect([readTargets(), readTemp("autoTrollBattleSaveQuest")]).toEqual([[], "true"]);
        });
    });

    describe("a step only the player can do", () => {
        it.each(["outfit", "unknownQuestButton"])("switches the quests off and stays on the page: %s", async (needs) => {
            need(needs);
            setSettings({ autoSideQuest: "true" });
            showQuest();
            expect(await loadPage().run()).toEqual({ isBusy: false });
            const boxes = ["autoQuest", "autoSideQuest"].map((id) => (document.getElementById(id) as HTMLInputElement).checked);
            expect(boxes).toEqual([false, false]);
            expect([readSetting("autoQuest"), readSetting("autoSideQuest"), readNeed()]).toEqual(["false", "false", "none"]);
            expect([readTemp("paranoiaQuestBlocked"), readTargets()]).toEqual(["true", []]);
        });
    });

    describe("on the page of the quest", () => {
        it.each([
            { title: "the free button", body: controls(NEXT), clicked: "free" },
            { title: "the next button behind the skip button", body: controls(SKIP + NEXT), clicked: "free" },
            { title: "the next button before the skip button", body: controls(NEXT + SKIP), clicked: "free" },
            { title: "the next button beside an ad", body: controls(`<button class="ad_quest" id="ad"></button>${NEXT}`), clicked: "free" },
            { title: "a step for the energy there is", body: pay("50", "energy_quest_icn"), clicked: "pay" },
            { title: "a step for the money there is", body: pay("50.0K", "soft_currency_icn"), clicked: "pay" },
            { title: "the first of several choices", clicked: "free",
                body: `${controls("")}<div class="buttons-container"><button id="free"></button><button id="other"></button></div>` },
            ...["use_item", "finish", "end_archive", "end_play"]
                .map((id) => ({ title: `the button ${id}`, body: controls(`<button id="${id}" class="next-button"></button>`), clicked: id })),
        ])("clicks $title and then goes on", async ({ body, clicked }) => {
            showQuest(body);
            const page = loadPage();
            expect(await page.run()).toEqual({ isBusy: true });
            expect(clicks).toEqual([clicked]);
            expect(page.kick).toHaveBeenCalledTimes(1);
            expect([readNeed(), readTemp("autoLoop"), readTargets()]).toEqual(["none", "true", []]);
        });

        it("holds the loop until the click", async () => {
            showQuest(controls(NEXT));
            const page = loadPage();
            const atClick: unknown[] = [];
            document.getElementById("free")!.addEventListener("click", () => {
                atClick.push(Date.now() - NOW >= 500, readTemp("autoLoop"), page.canStart(), page.kick.mock.calls.length);
            });
            await page.run();
            expect(atClick).toEqual([true, "false", false, 0]);
        });

        it.each([
            { title: "more energy", body: pay("51", "energy_quest_icn"), needs: "*51" },
            { title: "more money", body: pay("50.1K", "soft_currency_icn"), needs: "$50100" },
            { title: "an unknown button", body: controls(`<button id="new-kind" class="next-button"></button>`), needs: "unknownQuestButton" },
        ])("clicks nothing and notes the need for $title", async ({ body, needs }) => {
            showQuest(body);
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect([readNeed(), clicks]).toEqual([needs, []]);
        });

        it.each(["battle", "outfit"])("notes the need and clicks the button: %s", async (needs) => {
            showQuest(controls(`<button id="${needs}" class="next-button troll-button"></button>`));
            const page = loadPage();
            await page.run();
            expect([readNeed(), clicks]).toEqual([needs, [needs]]);
            expect(page.readTimer("nextMainQuestAttempt")).toBeUndefined();
        });

        it.each([
            { title: "there is no button", body: controls("") },
            { title: "the button is greyed out", body: controls(`<button id="free" disabled></button>`) },
        ])("waits while $title", async ({ body }) => {
            showQuest(body);
            const page = loadPage();
            expect(await page.run()).toEqual({ isBusy: true });
            expect([clicks, readTargets(), readTemp("autoLoop")]).toEqual([[], [], "true"]);
            expect(page.kick).not.toHaveBeenCalled();
        });

        it.each([
            { title: "another page", show: showHome },
            { title: "another quest", show: () => { showQuest(controls(NEXT), 204); } },
        ])("comes there from $title", async ({ show }) => {
            show();
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect([readTargets(), clicks]).toEqual([["/quest/205"], []]);
        });
    });

    describe("a popup over the quest", () => {
        // It has no close element; its Ok button is the only control.
        it("for a new level is confirmed", async () => {
            showQuest(LEVEL_UP + controls(""));
            await loadPage().run();
            expect(clicks).toEqual(["level_up blue_button_L"]);
        });

        it.each(["blue_button_L", "purple_button_L"])("with rewards is closed before the next step: %s", async (button) => {
            showQuest(`<div id="rewards_popup" class="popup"><button class="${button}"></button></div>${controls(NEXT)}`);
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect(clicks).toEqual([`rewards_popup ${button}`]);
        });

        it("with rewards at the end of a play is closed over the greyed button", async () => {
            showQuest(`<div id="popups" style="display: block;"><div id="rewards_popup" class="popup" style="display: block;">
                <button class="blue_button_L" confirm_blue_button disabled></button></div></div>
                ${controls(`<button id="end_play" disabled></button>`)}`);
            // A disabled button gets the click only through a handler bound with jQuery.
            $("#rewards_popup button").on("click", () => { clicks.push("reward"); });
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect(clicks).toEqual(["reward"]);
        });

        it.each([
            { title: "the cost on the button", body: pay("12.0K", "soft_currency_icn"), needs: "$12000" },
            // 50,000 there + 5,928 missing
            { title: "the money and what is missing", body: "", needs: "$55928" },
        ])("for missing money is closed, and the quest rests for 20 minutes until it has $title", async ({ body, needs }) => {
            showQuest(body + NO_MONEY);
            const page = loadPage();
            // Leaves the page: the button stays grey until then.
            expect(await page.run()).toEqual({ isBusy: true });
            expect([clicks, readNeed(), readTargets()]).toEqual([["not_enough_SC_popup closable"], needs, [HOME]]);
            expect(page.readTimer("nextQuestMoneyAttempt")).toBe(1200);
        });
    });

    describe("side quests", () => {
        const sideQuest = (id: number, isOpen: boolean) =>
            `<div class="side-quest">${isOpen ? `<div class="slot"></div>` : ""}<a class="side-quest-button" href="/quest/${id}"></a></div>`;

        beforeEach(() => { setSettings({ autoQuest: "false", autoSideQuest: "true" }); });

        it("are looked for on their page", async () => {
            showHome();
            await loadPage().run();
            expect(readTargets()).toEqual([SIDE_QUESTS]);
        });

        it("are opened from the list when they still have a reward", async () => {
            showSideQuests(sideQuest(1000001, false) + sideQuest(1000002, true) + sideQuest(1000003, true));
            expect(await loadPage().run()).toEqual({ isBusy: true });
            expect(readTargets()).toEqual(["/quest/1000002"]);
        });

        it("are played on whatever quest page they lead to", async () => {
            showQuest(controls(NEXT), 1000002);
            await loadPage().run();
            expect(clicks).toEqual(["free"]);
        });

        it("rest for a day once all are done, the main quests do not", async () => {
            showSideQuests(sideQuest(1000001, false));
            const page = loadPage();
            await page.run();
            expect(readTargets()).toEqual([HOME]);
            expect([page.readTimer("nextSideQuestAttempt"), page.readTimer("nextMainQuestAttempt")]).toEqual([DAY, undefined]);
        });

        it("lead back to the list from a finished one", async () => {
            showQuest(ARCHIVE, 1000001);
            const page = loadPage();
            await page.run();
            expect([readTargets(), page.readTimer("nextSideQuestAttempt")]).toEqual([[SIDE_QUESTS], undefined]);
        });

        it("come after the main quests", async () => {
            setSettings({ autoQuest: "true" });
            showSideQuests(sideQuest(1000002, true));
            await loadPage().run();
            expect(readTargets()).toEqual(["/quest/205"]);
        });
    });

    // The game keeps id_quest on the last quest and names the world instead (#1909, #1921).
    describe("the end of the main quests", () => {
        const LAST_QUEST = 2436;
        const NEW_WORLD = `<a href="/quest/2512"></a><a class="ico-quest" href="/quest/2509"></a><a class="ico-quest" href="/quest/2510"></a>`;
        const END = { id_quest: LAST_QUEST, current_url: "/world/24" };

        beforeEach(() => {
            setMainQuest(LAST_QUEST, "/world/24");
            showQuest(ARCHIVE, LAST_QUEST);
        });

        it("pauses them for a day when the next world is closed", async () => {
            const page = loadPage();
            expect(await page.run()).toEqual({ isBusy: true });
            expect(fetchPage.mock.calls.map(([url]: [string]) => url)).toEqual(["/world/25"]);
            expect(page.readTimer("nextMainQuestAttempt")).toBe(DAY);
            expect(JSON.parse(readTemp("questEndSeen")!)).toEqual(END);
            expect(readTargets()).toEqual([HOME]);
            // The arrows are no unknown button, which would switch the quests off (#1773).
            expect([readNeed(), readSetting("autoQuest"), clicks]).toEqual(["none", "true", []]);
        });

        it("goes on with the side quests", async () => {
            setSettings({ autoSideQuest: "true" });
            const page = loadPage();
            await page.run();
            expect([readTargets(), page.readTimer("nextSideQuestAttempt")]).toEqual([[SIDE_QUESTS], undefined]);
        });

        it("goes to the last quest of a new world instead", async () => {
            answerWorld(NEW_WORLD);
            const page = loadPage();
            await page.run();
            expect([readTargets(), readTemp("questNextWorld")]).toEqual([["/quest/2510"], "2510"]);
            expect(page.readTimer("nextMainQuestAttempt")).toBeUndefined();
        });

        it.each([
            { title: "is refused", answer: () => { answerWorld(NEW_WORLD, false); } },
            { title: "fails", answer: () => { fetchPage.mockRejectedValue(new Error("offline")); } },
        ])("pauses them when the request $title", async ({ answer }) => {
            answer();
            const page = loadPage();
            await page.run();
            expect(page.readTimer("nextMainQuestAttempt")).toBe(DAY);
        });

        it("stays and asks only once while the answer is out", async () => {
            fetchPage.mockReturnValue(new Promise(() => undefined));
            const page = loadPage();
            expect(await page.run()).toEqual({ isBusy: true });
            expect(await page.run()).toEqual({ isBusy: true });
            expect([fetchPage.mock.calls.length, readTargets()]).toEqual([1, []]);
        });

        it("pauses them when the quest of the new world is done too", async () => {
            setTemps({ questNextWorld: "2510" });
            answerWorld(NEW_WORLD);
            showQuest(ARCHIVE, 2510);
            const page = loadPage();
            await page.run();
            expect([page.readTimer("nextMainQuestAttempt"), readTargets()]).toEqual([DAY, [HOME]]);
        });

        it("asks for no world while the game names a quest", async () => {
            setMainQuest(LAST_QUEST, "/quest/2436");
            const page = loadPage();
            await page.run();
            expect(fetchPage).not.toHaveBeenCalled();
            expect(page.readTimer("nextMainQuestAttempt")).toBe(DAY);
        });

        it.each([
            { title: "to the quest of the new world until the game is there", quest: LAST_QUEST, target: "/quest/2510", stored: "2510" },
            { title: "to the quest the game names from then on", quest: 2511, target: "/quest/2511", stored: null },
        ])("goes $title", async ({ quest, target, stored }) => {
            setTemps({ questNextWorld: "2510" });
            setMainQuest(quest, "/world/24");
            showHome();
            await loadPage().run();
            expect([readTargets(), readTemp("questNextWorld")]).toEqual([[target], stored]);
        });

        describe("during the pause", () => {
            it.each<{ title: string, prepare: () => void, secondsLeft?: number, expected: boolean }>([
                { title: "nothing starts while the game names the same quest", prepare: () => {}, expected: false },
                { title: "nothing starts on a page without quest data", prepare: () => { Object.assign(hero().infos, { questing: undefined }); }, expected: false },
                { title: "a higher quest ends it", prepare: () => { setMainQuest(2437, "/world/24"); }, expected: true },
                { title: "a quest in place of the world ends it", prepare: () => { setMainQuest(LAST_QUEST, "/quest/2436"); }, expected: true },
                { title: "a week set by an old version ends", prepare: () => {}, secondsLeft: 6 * DAY, expected: true },
            ])("$title", ({ prepare, secondsLeft = DAY - 60, expected }) => {
                showHome();
                const page = loadPage();
                page.setTimer("nextMainQuestAttempt", secondsLeft);
                setTemps({ questEndSeen: JSON.stringify(END) });
                prepare();
                expect(page.canStart()).toBe(expected);
                expect(page.readTimer("nextMainQuestAttempt")).toBe(expected ? undefined : secondsLeft);
            });
        });
    });
});
