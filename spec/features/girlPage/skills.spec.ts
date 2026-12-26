import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The tabs and the skills of a girl's page, asked through the page handler, as
// on a page load, against a rebuilt skills tab. Only the network is replaced.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const pageData = unsafeWindow as unknown as Record<string, unknown>;

/** A request that is answered after the given time. */
class FakeXhr {
    status = 200;
    private listeners: (() => void)[] = [];
    constructor(private answerAfterMs: number, private onAnswer: () => void) {}
    addEventListener(_name: string, listener: () => void) { this.listeners.push(listener); }
    open(_method: string, _url: string) { /* the script counts the requests here */ }
    send() {
        setTimeout(() => {
            this.onAnswer();
            this.listeners.forEach((listener) => listener());
        }, this.answerAfterMs);
    }
}

/** The skills tab of a girl's page. */
class SkillsTab {
    /** Levels that can still be bought, by skill id, in the order of the page. */
    openLevels: [id: number, levels: number][] = [];
    answerAfterMs = 300;
    /** False: the list of the skills never arrives. */
    isAnswering = true;
    isShown = false;
    tabClicks = 0;
    /** The skills bought, in order. */
    bought: number[] = [];
    /** Clicks on a skill while the one before was not answered yet. */
    overlapping = 0;
    private isBuying = false;

    show() {
        MockHelper.mockPage("girl", `
            <div class="girl-leveler-panel"><div class="girl-section"></div></div>
            <div id="girl-leveler-tabs"><div class="switch-tab" data-tab="skills"></div></div>
            <div id="skills"><div class="main-skill-block"><div class="available-resources">
                <span class="resource-value"></span></div></div><div class="skill-upgrade"></div></div>`);
        if (this.isShown) this.load();
        $("#girl-leveler-tabs .switch-tab").on("click", () => {
            this.tabClicks++;
            this.isShown = true;
            this.load();
        });
    }

    private request(onAnswer: () => void) {
        const Xhr = window.XMLHttpRequest as unknown as typeof FakeXhr;
        const xhr = new Xhr(this.answerAfterMs, onAnswer);
        xhr.open("POST", "/ajax.php");
        xhr.send();
    }

    private load() {
        if (!this.isAnswering) return;
        this.request(() => {
            $(".resource-value").text("25");
            this.draw();
        });
    }

    draw() {
        $(".skill-upgrade").empty();
        for (const [id, levels] of this.openLevels) {
            const row = $(`<div class="skill-upgrade-row" skill-id="${id}"><button class="blue_button_L">+</button></div>`);
            row.appendTo(".skill-upgrade").find("button").prop("disabled", levels === 0).on("click", () => this.buy(id));
        }
    }

    private buy(id: number) {
        if (this.isBuying) this.overlapping++;
        this.isBuying = true;
        this.bought.push(id);
        this.request(() => {
            this.isBuying = false;
            const skill = this.openLevels.find(([other]) => other === id)!;
            skill[1]--;
            $(`[skill-id="${id}"] button`).prop("disabled", skill[1] === 0);
        });
    }
}

function loadPage() {
    jest.resetModules();
    const { installAjaxTracker } = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    installAjaxTracker();
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        currentPower: 0,
        canCollectCompetitionActive: true,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage: "girl",
    };
    return () => handlePageSpecific(context);
}

const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

const savedXhr = window.XMLHttpRequest;
const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const savedRects = HTMLElement.prototype.getClientRects;
const restoreLocation = MockHelper.snapshotLocation();
let tab: SkillsTab;

async function openGirl() {
    MockHelper.mockDomain("www.hentaiheroes.com", "/girl/11", "?resource=skills");
    tab.show();
    const shown = loadPage()();
    await jest.advanceTimersByTimeAsync(120_000);
    await shown;
}

function startTeamRun(girlIds: number[]) {
    setTemp("haremGirlActions", "skills");
    setTemp("haremGirlMode", "team");
    setTemp("haremTeam", { team: girlIds.map((id) => ({ id_girl: id })), girlIds });
}

const readButtonRows = () => $(".hhsingleskill").toArray().map((button) => $(button).closest(".skill-upgrade-row").attr("skill-id"));

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showHaremTools", "false");
    localStorage.setItem("HHAuto_Setting_showHaremSkillsButtons", "false");
    MockHelper.mockHeroLevel(100);
    pageData.girl = { name: "Player_1", id_girl: 11, level: 1, graded: 0, nb_grades: 3, class: 1, element: "fire", figure: 5, Xp: { cur: 0 } };
    // A class of its own per test: the script hooks its prototype.
    window.XMLHttpRequest = class extends FakeXhr {
        open(method: string, url: string) { super.open(method, url); }
        send() { super.send(); }
    } as unknown as typeof XMLHttpRequest;
    window.GM_registerMenuCommand = (() => undefined) as unknown as typeof GM_registerMenuCommand;
    window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    // jsdom lays nothing out; :visible asks for the boxes of the element.
    HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
        return (this.closest("#skills") && !tab.isShown ? [] : [{}]) as unknown as DOMRectList;
    };
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    tab = new SkillsTab();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.XMLHttpRequest = savedXhr;
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    HTMLElement.prototype.getClientRects = savedRects;
    for (const name of ["shared", "girl"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("the skills of a girl in a team run", () => {
    it("are bought by priority 2, 5, 4, 8, then in the order of the page", async () => {
        startTeamRun([11]);
        tab.openLevels = [[1, 1], [2, 2], [4, 1], [5, 1], [8, 1], [9, 1]];
        await openGirl();
        expect(tab.bought).toEqual([2, 2, 5, 4, 8, 1, 9]);
    });

    it("are bought one after the other, however slow the game answers", async () => {
        startTeamRun([11]);
        tab.answerAfterMs = 4000;
        tab.openLevels = [[2, 3]];
        await openGirl();
        expect(tab.bought).toEqual([2, 2, 2]);
        expect(tab.overlapping).toBe(0);
    });

    it("include the fifth tier for the main girl", async () => {
        startTeamRun([11, 12]);
        tab.openLevels = [[10, 1], [11, 2]];
        await openGirl();
        expect(tab.bought).toEqual([10, 11, 11]);
    });

    it("end with the fourth tier for the others", async () => {
        startTeamRun([12, 11]);
        tab.openLevels = [[10, 1], [11, 2]];
        await openGirl();
        expect(tab.bought).toEqual([10]);
    });

    it("include the fifth tier in a run over the list of girls", async () => {
        setTemp("haremGirlActions", "skills");
        setTemp("haremGirlMode", "list");
        setTemp("filteredGirlsList", ["12", "11"]);
        tab.openLevels = [[10, 1], [11, 2]];
        await openGirl();
        expect(tab.bought).toEqual([10, 11, 11]);
    });
});

describe("the tabs of the gifts and the books", () => {
    it.each(["affection", "experience"])("%s: is read once its bar is drawn", async (name) => {
        setTemp("haremGirlActions", name);
        setTemp("haremGirlMode", "list");
        setTemp("filteredGirlsList", ["11"]);
        let tabClicks = 0;
        let maxOutClicks = 0;
        const show = tab.show.bind(tab);
        tab.show = () => {
            show();
            $("#girl-leveler-tabs").html(`<div class="switch-tab" data-tab="${name}"></div>`);
            // The bar comes with the inventory, which also enables the button.
            $(".girl-leveler-panel").append(`<div id="${name}" style="display: none"><div class="girl-resource-section"></div>
                <button id="girl-leveler-max-out-${name}" disabled>Max</button></div>`);
            $(`#girl-leveler-max-out-${name}`).on("click", () => { maxOutClicks++; });
            $("#girl-leveler-tabs .switch-tab").on("click", () => {
                tabClicks++;
                setTimeout(() => {
                    $(".girl-resource-section").append(`<div class="bar-section"></div>`);
                    $(`#girl-leveler-max-out-${name}`).prop("disabled", false);
                }, 5000);
            });
        };
        const boxes = HTMLElement.prototype.getClientRects;
        HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
            return this.id === name ? [] as unknown as DOMRectList : boxes.call(this);
        };
        await openGirl();
        expect(tabClicks).toBe(1);
        expect(maxOutClicks).toBe(1);
    });
});

describe("the skills tab", () => {
    it("is clicked once when it is hidden", async () => {
        startTeamRun([11]);
        tab.openLevels = [[2, 1]];
        await openGirl();
        expect(tab.tabClicks).toBe(1);
        expect(readLog()).toContain("Upgrade skills, Scroll available: 25");
    });

    it("is not clicked while it is shown and still loading", async () => {
        startTeamRun([11]);
        tab.isShown = true;
        tab.answerAfterMs = 2000;
        tab.openLevels = [[2, 1]];
        await openGirl();
        expect(tab.tabClicks).toBe(0);
        expect(tab.bought).toEqual([2]);
    });

    it("is given up after 15 seconds without its data", async () => {
        startTeamRun([11, 12]);
        tab.isAnswering = false;
        await openGirl();
        expect(tab.bought).toEqual([]);
        expect(readLog()).toContain("Tab skills still loading after 15000ms");
        expect(readLog()).toContain("GotoPage : /girl/12?resource=experience in");
    });
});

describe("the button for a single skill", () => {
    beforeEach(() => {
        localStorage.setItem("HHAuto_Setting_showHaremSkillsButtons", "true");
        tab.isShown = true;
        tab.openLevels = [[1, 2], [2, 0], [5, 1]];
        // Drawn before the script looks at the page.
        const show = tab.show.bind(tab);
        tab.show = () => { show(); tab.draw(); };
        tab.isAnswering = false;
    });

    it("is beside each skill that can be raised", async () => {
        await openGirl();
        expect(readButtonRows()).toEqual(["1", "5"]);
    });

    it("is not there when the setting is off", async () => {
        localStorage.setItem("HHAuto_Setting_showHaremSkillsButtons", "false");
        await openGirl();
        expect(readButtonRows()).toEqual([]);
    });

    it("raises this skill as far as it goes, and no other", async () => {
        await openGirl();
        $('[skill-id="1"] .hhsingleskill').trigger("click");
        await jest.advanceTimersByTimeAsync(20_000);
        expect(tab.bought).toEqual([1, 1]);
        expect(tab.overlapping).toBe(0);
    });

    it("comes back after the game has drawn the skills anew", async () => {
        await openGirl();
        $('[skill-id="5"] button.blue_button_L').trigger("click");
        // The answer after 300 ms draws the list without the buttons.
        setTimeout(() => tab.draw(), 350);
        await jest.advanceTimersByTimeAsync(400);
        expect(readButtonRows()).toEqual([]);
        await jest.advanceTimersByTimeAsync(200);
        expect(readButtonRows()).toEqual(["1"]);
    });
});
