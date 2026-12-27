import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The levels, the affection, the awakening and the grade quest of a girl, asked
// through the page handler, as on a page load, against a rebuilt girl's page and
// a rebuilt quest page.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const pageData = unsafeWindow as unknown as Record<string, unknown>;

const ALL_LEVELS_POPUP = "girl_max_out_all_levels_popup";
const SINGLE_POPUP = "girl_max_out_popup";

/** The girl's page. A popup opens some time after the click on its button. */
class GirlPage {
    /** What was clicked, in order. */
    clicks: string[] = [];
    popupAfterMs = 300;
    /** The buttons "Max out" and "Max Grade-up" / "Max Level-up", by tab. */
    maxOut: string[] = [];
    maxOutAll: string[] = [];
    /** The popup behind the button of all levels; "" when it never opens. */
    allPopup = ALL_LEVELS_POPUP;
    price = "7 020 000";
    gems = "2,000";
    isClosingAfterPayment = true;
    /** The game asks once more when the gems do not suffice. */
    isAskingAgain = false;
    questUrl = "";
    hasAwakenButton = false;
    isAwakeningRefused = false;

    show() {
        const tab = (name: string) => `<div id="${name}"><div class="girl-resource-section"><div class="bar-section"></div></div></div>`;
        MockHelper.mockPage("girl", `<div class="girl-leveler-panel"><div class="girl-section"></div></div>
            <div id="girl-leveler-tabs"></div>${tab("affection")}${tab("experience")}`);
        for (const name of this.maxOut) {
            this.addButton(`girl-leveler-max-out-${name}`, `max out ${name}`, () => this.openSinglePopup());
        }
        for (const name of this.maxOutAll) {
            this.addButton(`girl-leveler-max-out-all-levels-${name}`, `max out all ${name}`, () => this.openAllPopup());
        }
        if (this.questUrl) this.showQuestLink();
        if (this.hasAwakenButton) this.addButton("awaken", "awaken", () => this.openAwakening());
    }

    showQuestLink() {
        $("#affection").append(`<a class="upgrade_girl" href="${this.questUrl}"></a>`);
    }

    private addButton(id: string, name: string, open: () => void) {
        $(`<button id="${id}">${name}</button>`).appendTo("#hh_hentai").on("click", () => {
            this.clicks.push(name);
            setTimeout(open, this.popupAfterMs);
        });
    }

    private openAllPopup() {
        if (this.allPopup === "") return;
        if (this.allPopup === SINGLE_POPUP) return this.openSinglePopup();
        const popup = $(`<div id="${ALL_LEVELS_POPUP}">
            <div class="slot_soft_currency"><span class="amount">${this.price}</span></div>
            <div class="slot_gems"><span class="amount">${this.gems}</span></div>
            <button class="green_button_L" confirm_callback="1" currency="soft_currency">Pay</button>
            <button class="orange_button_L" currency="hard_currency">Pay</button>
            <button class="blue_button_L gems" confirm_callback="1">Yes</button>
            <button class="blue_button_L no">No</button></div>`).appendTo("#hh_hentai");
        const close = (name: string) => () => {
            this.clicks.push(name);
            if (name === "no" || this.isClosingAfterPayment) popup.remove();
            if (name === "gems" && this.isAskingAgain) this.openSinglePopup();
        };
        popup.find(".green_button_L").on("click", close("cash"));
        popup.find(".orange_button_L").on("click", close("kobans"));
        popup.find(".gems").on("click", close("gems"));
        popup.find(".no").on("click", close("no"));
    }

    /** Measured: this popup stays open after the game has answered. */
    private openSinglePopup() {
        $(`<div id="${SINGLE_POPUP}"><button class="blue_button_L" confirm_callback="1">Yes</button>
            <button class="blue_button_L">No</button></div>`).appendTo("#hh_hentai")
            .find("[confirm_callback]").on("click", () => { this.clicks.push("yes"); });
    }

    private openAwakening() {
        const popup = $(`<div class="popup_wrapper"><close class="closable"></close><div id="awakening_popup">
            You need 19 more Girls on level 350 in order to awaken
            <button class="awaken-btn green_button_L">Awaken</button></div></div>`).appendTo("#hh_hentai");
        popup.find(".awaken-btn").prop("disabled", this.isAwakeningRefused).on("click", () => { this.clicks.push("confirm awakening"); });
        popup.find("close").on("click", () => { this.clicks.push("close awakening"); popup.remove(); });
    }
}

function loadPage(currentPage: string) {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        currentPower: 0,
        canCollectCompetitionActive: true,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage,
    };
    return { context, tick: () => handlePageSpecific(context) };
}

const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const savedRects = HTMLElement.prototype.getClientRects;
const restoreLocation = MockHelper.snapshotLocation();
let page: GirlPage;

function setGirl(values: Record<string, unknown>) {
    pageData.girl = {
        name: "Player_1", id_girl: 11, level: 300, level_cap: 350, graded: 3, nb_grades: 3, awakening_costs: 80,
        class: 1, element: "sun", figure: 5, Xp: { cur: 0 }, ...values,
    };
}

function setMoney(amount: number) {
    (pageData.shared as { Hero: { currencies: unknown } }).Hero.currencies = { soft_currency: amount };
}

async function openGirl(forMs = 120_000) {
    MockHelper.mockDomain("www.hentaiheroes.com", "/girl/11", "?resource=experience");
    page.show();
    const { context, tick } = loadPage("girl");
    const done = tick();
    await jest.advanceTimersByTimeAsync(forMs);
    await done;
    return context;
}

function startRun(mode: "girl" | "list" | "team", action: string, girlIds = [11, 12]) {
    setTemp("haremGirlActions", action);
    setTemp("haremGirlMode", mode);
    if (mode === "list") {
        setTemp("filteredGirlsList", girlIds.map(String));
        setTemp("haremGirlEnd", "true");
    }
    if (mode === "team") setTeam(girlIds);
}

function setTeam(girlIds: number[], levelUpTrips?: Record<string, number>) {
    setTemp("haremTeam", { team: girlIds.map((id) => ({ id_girl: id })), girlIds, levelUpTrips });
}

const readTrips = () => (JSON.parse(readTemp("haremTeam") ?? "{}") as { levelUpTrips?: Record<string, number> }).levelUpTrips;

const TO_NEXT_GIRL = "GotoPage : /girl/12?resource=";
const TO_QUEST = "GotoPage : /quest/1234 in";

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showHaremTools", "false");
    localStorage.setItem("HHAuto_Setting_showHaremSkillsButtons", "false");
    MockHelper.mockHeroLevel(100);
    setMoney(10_000_000);
    setGirl({});
    pageData.player_gems_amount = { sun: { amount: 295 }, water: { amount: 0 } };
    window.GM_registerMenuCommand = (() => undefined) as unknown as typeof GM_registerMenuCommand;
    window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    // jsdom lays nothing out; :visible asks for the boxes of the element.
    HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    page = new GirlPage();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    HTMLElement.prototype.getClientRects = savedRects;
    for (const name of ["shared", "girl", "id_girl", "player_gems_amount"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("all levels of a girl", () => {
    beforeEach(() => {
        startRun("list", "experience");
        page.maxOutAll = ["experience"];
    });

    it("are paid with gems while an awakening is ahead", async () => {
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "gems"]);
        expect(readLog()).toContain("Max out all experience (for 2000 gems)");
    });

    it("are confirmed in the popup for books only after the last awakening", async () => {
        page.allPopup = SINGLE_POPUP;
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "yes"]);
        expect(readLog()).toContain(TO_NEXT_GIRL);
    });

    it("are confirmed once more when the gems do not suffice", async () => {
        page.isAskingAgain = true;
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "gems", "yes"]);
    });

    it("are paid however slow the popup opens", async () => {
        page.popupAfterMs = 8000;
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "gems"]);
    });

    it("are given up when the popup does not open, and the run goes on", async () => {
        page.allPopup = "";
        await openGirl();
        expect(readLog()).toContain("payment button did not appear");
        expect(readLog()).toContain(TO_NEXT_GIRL);
    });

    it("are left alone when the button is not enabled", async () => {
        page.maxOutAll = [];
        await openGirl();
        expect(page.clicks).toEqual([]);
        expect(readLog()).toContain("Girl level is already maxed out");
    });
});

describe("the grades of a girl", () => {
    beforeEach(() => {
        startRun("list", "affection");
        setGirl({ graded: 1, nb_grades: 5 });
        page.questUrl = "/quest/1234";
    });

    describe("when the last one is paid for, too", () => {
        beforeEach(() => {
            setTemp("haremGirlPayLast", "true");
            page.maxOutAll = ["affection"];
            page.maxOut = ["affection"];
        });

        it("are paid with cash, and the game goes to the quest by itself", async () => {
            page.popupAfterMs = 1500;
            await openGirl();
            expect(page.clicks).toEqual(["max out all affection", "cash"]);
            expect(readLog()).toContain("Max out all affection (for 7020000)");
            expect(readLog()).not.toContain("GotoPage");
        });

        it("are not paid when the money falls short: the gifts are given one grade at a time", async () => {
            page.price = "27,000,000";
            await openGirl();
            expect(page.clicks).toEqual(["max out all affection", "no", "max out affection", "yes"]);
            expect(readLog()).toContain(TO_QUEST);
        });

        it("count as not paid while the popup stays open", async () => {
            page.isClosingAfterPayment = false;
            page.maxOut = [];
            page.questUrl = "";
            await openGirl();
            expect(page.clicks).toEqual(["max out all affection", "cash"]);
            expect(readLog()).toContain("No affection to give and no grade to pay");
            expect(readLog()).toContain(TO_NEXT_GIRL);
        });

        it("include the last one", async () => {
            setGirl({ graded: 4, nb_grades: 5 });
            page.maxOutAll = [];
            await openGirl();
            expect(page.clicks).toEqual(["max out affection", "yes"]);
            expect(readLog()).toContain(TO_QUEST);
        });
    });

    it("go on at the quest once the gifts are given", async () => {
        page.maxOutAll = ["affection"];
        page.maxOut = ["affection"];
        page.popupAfterMs = 1500;
        await openGirl();
        expect(page.clicks).toEqual(["max out affection", "yes"]);
        expect(readLog()).toContain(TO_QUEST);
    });

    it("go on at the quest when the bar is already full", async () => {
        await openGirl();
        expect(page.clicks).toEqual([]);
        expect(readLog()).toContain(TO_QUEST);
    });

    it("go on at the quest when its link comes late", async () => {
        // The longest waits: the last of the three looks comes after the link.
        jest.spyOn(Math, "random").mockReturnValue(0.999);
        page.maxOut = ["affection"];
        page.questUrl = "";
        const context = await openGirl(4000);
        expect(context.busy).toBe(true);
        const logBeforeLink = readLog();
        expect(logBeforeLink).toContain("Can't upgrade girl 11");
        expect(logBeforeLink).not.toContain("GotoPage");
        page.questUrl = "/quest/1234";
        page.showQuestLink();
        await jest.advanceTimersByTimeAsync(5000);
        expect(readLog()).toContain(TO_QUEST);
    });

    it("stay there when the link does not come: three looks", async () => {
        page.maxOut = ["affection"];
        page.questUrl = "";
        await openGirl();
        expect(readLog().match(/Can't upgrade girl 11/g)).toHaveLength(3);
        expect(readLog()).not.toContain("GotoPage");
    });

    it("end before the last one, which the player buys", async () => {
        setGirl({ graded: 4, nb_grades: 5 });
        page.maxOut = ["affection"];
        await openGirl();
        expect(page.clicks).toEqual(["max out affection", "yes"]);
        expect(readLog()).toContain("keep last to buy manually");
        expect(readLog()).toContain(TO_NEXT_GIRL);
    });

    it("are left alone when she has them all", async () => {
        setGirl({ graded: 5, nb_grades: 5 });
        page.maxOut = ["affection"];
        await openGirl();
        expect(page.clicks).toEqual([]);
        expect(readLog()).toContain("Girl grade is already maxed out");
    });
});

describe("a girl in a level-up run of the team", () => {
    beforeEach(() => {
        startRun("team", "levelup");
        page.maxOutAll = ["experience"];
    });

    it("gets her grades first, and the trip to the quest is counted", async () => {
        setGirl({ graded: 1, nb_grades: 3 });
        page.questUrl = "/quest/1234";
        const context = await openGirl();
        expect(page.clicks).toEqual([]);
        expect(readTrips()).toEqual({ "11": 1 });
        expect(readLog()).toContain(TO_QUEST);
        expect(context.busy).toBe(true);
    });

    it("gets her levels when there is no grade to be had", async () => {
        setGirl({ graded: 1, nb_grades: 3 });
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "gems"]);
        expect(readLog()).toContain(TO_NEXT_GIRL);
    });

    it("gets her levels when her quest does not complete after more trips than she has grades", async () => {
        setTeam([11, 12], { "11": 4 });
        setGirl({ graded: 1, nb_grades: 3 });
        page.questUrl = "/quest/1234";
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "gems"]);
        expect(readLog()).toContain(TO_NEXT_GIRL);
    });

    it("is awakened first at her cap; the game then loads the page anew", async () => {
        setGirl({ level: 350 });
        page.hasAwakenButton = true;
        const context = await openGirl();
        expect(page.clicks).toEqual(["awaken", "confirm awakening"]);
        expect(readLog()).not.toContain("GotoPage");
        expect(context.busy).toBe(true);
    });

    it("goes on with her levels when the game refuses the awakening", async () => {
        setGirl({ level: 350 });
        page.hasAwakenButton = true;
        page.isAwakeningRefused = true;
        await openGirl();
        expect(page.clicks).toEqual(["awaken", "close awakening", "max out all experience", "gems"]);
        expect(readLog()).toContain("refused by the game: You need 19 more Girls on level 350");
        expect(readTemp("haremGirlMode")).toBe("team");
    });

    it("is not awakened without the gems of her element", async () => {
        setGirl({ level: 350, element: "water" });
        page.hasAwakenButton = true;
        await openGirl();
        expect(page.clicks).toEqual(["max out all experience", "gems"]);
        expect(readLog()).toContain("shown, not enough gems (0/80)");
    });

    it("ends the run when she is the last", async () => {
        setTeam([11]);
        await openGirl();
        expect(readLog()).toContain("GotoPage : /characters/11 in");
        expect(readTemp("haremGirlMode")).toBeNull();
        expect(readTemp("haremTeam")).toBeNull();
    });
});

describe("a run for the levels of one girl", () => {
    beforeEach(() => {
        startRun("girl", "experience");
        setTemp("haremGirlLimit", "500");
        page.maxOut = ["experience"];
        page.hasAwakenButton = true;
    });

    it("gives the books, then awakens her", async () => {
        await openGirl();
        expect(page.clicks).toEqual(["max out experience", "yes", "awaken", "confirm awakening"]);
        expect(readTemp("haremGirlMode")).toBe("girl");
    });

    it("ends when the game refuses the awakening", async () => {
        page.isAwakeningRefused = true;
        await openGirl();
        expect(page.clicks).toEqual(["max out experience", "yes", "awaken"]);
        expect(readTemp("haremGirlMode")).toBeNull();
    });
});

describe("the quest of a grade", () => {
    let paid: number;

    async function openQuest(controls: string) {
        MockHelper.mockDomain("www.hentaiheroes.com", "/quest/1234");
        MockHelper.mockPage("quest", `<div id="controls">${controls}</div>`);
        // jsdom has no innerText; the price is read through it.
        for (const price of document.querySelectorAll(".price")) {
            Object.defineProperty(price, "innerText", { value: price.textContent });
        }
        $(".grade-complete-button").on("click", () => { paid++; });
        const { context, tick } = loadPage("quest");
        await tick();
        const isBusy = context.busy;
        await tick();
        await jest.advanceTimersByTimeAsync(20_000);
        return isBusy;
    }

    const button = (price: string) => `<button class="grade-complete-button">${price}</button>`;

    beforeEach(() => {
        paid = 0;
        pageData.id_girl = 11;
        startRun("list", "affection");
    });

    it("is paid once per page load", async () => {
        expect(await openQuest(button(`<span class="price">6.5M</span>`))).toBe(true);
        expect(paid).toBe(1);
        expect(readTemp("haremGirlMode")).toBe("list");
    });

    it("ends the run when the money falls short", async () => {
        setMoney(1_000_000);
        expect(await openQuest(button(`<span class="price">6,500,000</span>`))).toBe(false);
        expect(paid).toBe(0);
        expect(readTemp("haremGirlMode")).toBeNull();
    });

    it("is skipped in a level-up run when the money falls short: back to her levels", async () => {
        startRun("team", "levelup");
        setMoney(1_000_000);
        expect(await openQuest(button(`<span class="price">6,500,000</span>`))).toBe(true);
        expect(paid).toBe(0);
        expect(readTrips()).toEqual({ "11": Number.MAX_SAFE_INTEGER });
        expect(readTemp("haremGirlMode")).toBe("team");
        expect(readLog()).toContain("GotoPage : /girl/11?resource=experience in");
    });

    it("ends the run when the button shows no price", async () => {
        expect(await openQuest(button(""))).toBe(false);
        expect(paid).toBe(0);
        expect(readTemp("haremGirlMode")).toBeNull();
    });

    it("leads back to the girl when it is already paid and the last grade is wanted, too", async () => {
        setTemp("haremGirlPayLast", "true");
        const hidden = `<button class="grade-complete-button" style="display: none"><span class="price">1</span></button>`;
        expect(await openQuest(hidden)).toBe(true);
        expect(paid).toBe(0);
        expect(readLog()).toContain("GotoPage : /girl/11?resource=affection in");
    });

    it("ends the run when there is nothing to pay", async () => {
        expect(await openQuest("")).toBe(false);
        expect(readTemp("haremGirlMode")).toBeNull();
    });

    it("is not touched without a run", async () => {
        sessionStorage.clear();
        await openQuest(button(`<span class="price">1</span>`));
        expect(paid).toBe(0);
    });
});
