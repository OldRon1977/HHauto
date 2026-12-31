import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The loading of the inventory for the sell dialog, asked through the page
// handler. The market of these tests has pages of armor to give away and
// answers either its own scroll handler or a request of the script.

const KEY = "HHAuto_Temp_menuSellPrefs";
const store = (presets: unknown) => localStorage.setItem(KEY, JSON.stringify(presets));
const readStored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");

type Armor = { id_member_armor: number };
type Answer = { success: boolean; items: Armor[] };

const ANSWER_MS = 100;
// The script waits 0.8 to 1.6 s after an answer.
const PAGE_MS = ANSWER_MS + 1600;

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["jQuery", "shop", "shared", "player_inventory"];
const saved: Record<string, unknown> = {};

let tick: () => void;
let pages: number[][];
let requests: string[];
let isAnswering: boolean;
let startAnimation: jest.Mock;
let stopAnimation: jest.Mock;

function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const context: AutoLoopContext = {
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "shop",
    };
    tick = () => { void handlePageSpecific(context); };
}

const slot = (id: number, rarity = "rare") =>
    `<div class="slot-container"><div class="slot ${rarity}" id="piece${id}" data-d='{"id_member_armor":${id},"item":{"name_add":8,"rarity":"${rarity}","type":"armor"},"skin":{"subtype":1,"wearer":"hero"}}'></div></div>`;
const EMPTY = `<div class="slot-container"><div class="slot empty"></div></div>`;

const list = () => $("#player-inventory.armor");
const pieceIds = () => list().find(".slot:not(.empty):not(.mythic)").toArray().map(({ id }) => Number(id.replace("piece", "")));

/** The market answers the request for the page behind `cursor`. */
function answer(cursor: string, onAnswer: (data: Answer) => void) {
    requests.push(cursor);
    if (!isAnswering) return;
    setTimeout(() => {
        const data = { success: true, items: (pages.shift() ?? []).map((id) => ({ id_member_armor: id })) };
        onAnswer(data);
        $(document).trigger("ajaxComplete", [{ responseJSON: data }, { data: `action=market_get_armor&id_member_armor=${cursor}` }]);
    }, ANSWER_MS);
}

/** Two rare pieces (9 and 8) and five mythic ones come with the page. */
function showArmorTab() {
    MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
    MockHelper.mockPage("shop", `<section><div id="shops">
        <div id="tabs-switcher"><div class="market-menu-switch-tab active" type="armor"></div></div>
        <div id="player-inventory-armor">${slot(9)}${slot(8)}${EMPTY}</div>
        <div id="player-inventory" class="armor">${[21, 22, 23, 24, 25].map((id) => slot(id, "mythic")).join("")}${slot(9)}${slot(8)}${EMPTY}</div>
    </div></section>`);
    game.player_inventory = { armor: [{ id_member_armor: 9 }, { id_member_armor: 8 }] };
}

/** The game's own handler, which loads the next page at the end of the list. */
function letMarketLoadOnScroll() {
    list().on("scroll", () => {
        const { scrollTop, scrollHeight, offsetHeight } = list()[0];
        if (scrollTop < scrollHeight - offsetHeight) return;
        answer(String(pieceIds().pop()), ({ items }) => {
            list().append(items.map(({ id_member_armor }) => slot(id_member_armor)).join(""));
        });
    });
}

/** Gives the list 100 px per piece in a window of 200 px; like a browser, a changed scrollTop sends the event. */
function makeListScrollable() {
    const element = list()[0];
    let position = 0;
    Object.defineProperties(element, {
        offsetHeight: { get: () => 200 },
        scrollHeight: { get: () => 100 * pieceIds().length },
        scrollTop: {
            get: () => position,
            set: (value: number) => {
                if (value === position) return;
                position = value;
                setTimeout(() => element.dispatchEvent(new Event("scroll")), 0);
            },
        },
    });
}

const pass = (ms: number) => { jest.advanceTimersByTime(ms); };
const dialog = () => document.getElementById("SellDialog") as HTMLDialogElement;
const isShown = (id: string) => $("#" + id).css("display") !== "none";
const isLoading = () => isShown("menuSellStop");
const hasTable = () => isShown("menuSellHide") && $("#menuSellList .tItems").length === 1;
const tableCount = () => $("#menuSellList [menuSellFilter='c:8;t:1;r:rare']").text();

function openDialog() {
    tick();
    $("#menuSell").trigger("click");
}
function load(amount: string) {
    $("#menuSellMaxItems").val(amount);
    $("#menuSellLoad").trigger("click");
}

const restoreLocation = MockHelper.snapshotLocation();
const dialogPrototype = HTMLDialogElement.prototype;
const { showModal, close } = dialogPrototype;

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom has the element, not its methods.
    dialogPrototype.showModal = function () { this.open = true; };
    dialogPrototype.close = function () { this.open = false; };
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showMarketTools", "true");
    MockHelper.mockHeroLevel(321);
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    startAnimation = jest.fn();
    stopAnimation = jest.fn();
    game.jQuery = $;
    game.shared = {
        ...(saved.shared as object),
        animations: { loadingAnimation: { start: startAnimation, stop: stopAnimation } },
        general: { hh_ajax: ({ action, id_member_armor }: Record<string, string>, onAnswer: (data: Answer) => void) => {
            expect(action).toBe("market_get_armor");
            answer(id_member_armor, onAnswer);
        } },
    };
    game.shop = { MarketSlots: class { buildItemHtml(item: Armor) { return slot(item.id_member_armor); } } };
    pages = [[7, 6], [5, 4]];
    requests = [];
    isAnswering = true;
    loadPage();
    showArmorTab();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    dialogPrototype.showModal = showModal;
    dialogPrototype.close = close;
    GAME_KEYS.forEach((key) => { game[key] = saved[key]; });
    document.body.innerHTML = "";
    restoreLocation();
});

describe("Load", () => {
    beforeEach(() => {
        letMarketLoadOnScroll();
        openDialog();
    });

    it("with 'all' asks for pages until an empty one comes", () => {
        load("all");
        expect(requests).toEqual(["8"]);
        expect(isLoading()).toBe(true);
        expect(isShown("menuSellHide")).toBe(false);
        pass(3 * PAGE_MS);
        expect(requests).toEqual(["8", "6", "4"]);
        expect(isLoading()).toBe(false);
        expect(hasTable()).toBe(true);
        expect(tableCount()).toBe("6/6");
        expect($("#menuSellCurrentCount").text()).toBe("6");
    });

    it("waits 0.8 to 1.6 s after an answer", () => {
        load("all");
        pass(ANSWER_MS + 799);
        expect(requests).toHaveLength(1);
        pass(801);
        expect(requests).toHaveLength(2);
    });

    it("stops at the amount, which counts locked pieces but no mythic ones", () => {
        store({ lockOverrides: { 9: true } });
        // 2 pieces are there, 5 mythic ones do not make it 7.
        load("4");
        pass(3 * PAGE_MS);
        expect(requests).toEqual(["8"]);
        expect(isLoading()).toBe(false);
        expect(tableCount()).toBe("3/4");
    });

    it("asks for nothing when the amount is there already", () => {
        load("2");
        expect(requests).toEqual([]);
        expect(isLoading()).toBe(false);
        expect(hasTable()).toBe(true);
    });

    it("keeps the amount for the next visit", () => {
        load(" 4 ");
        expect(readStored().maxItems).toBe("4");
    });

    it("does nothing with an unreadable amount but go to the field", () => {
        (document.activeElement as HTMLElement).blur();
        load("many");
        expect(requests).toEqual([]);
        expect(readStored()).toBeNull();
        expect(document.activeElement!.id).toBe("menuSellMaxItems");
    });

    it("also starts with Enter in the field", () => {
        $("#menuSellMaxItems").val("all").trigger($.Event("keydown", { key: "Enter" }));
        expect(requests).toEqual(["8"]);
    });

    it("does not start twice", () => {
        load("all");
        load("3");
        expect(requests).toEqual(["8"]);
        expect(readStored().maxItems).toBe("all");
    });

    it("ends after the current page with the Stop button", () => {
        load("all");
        $("#menuSellStopButton")[0].click();
        expect(isLoading()).toBe(false);
        pass(3 * PAGE_MS);
        expect(requests).toEqual(["8"]);
        expect(hasTable()).toBe(true);
        expect(tableCount()).toBe("4/4");
    });

    it("goes on after a stop when it is started again", () => {
        load("all");
        $("#menuSellStopButton")[0].click();
        pass(PAGE_MS);
        load("all");
        pass(2 * PAGE_MS);
        expect(requests).toEqual(["8", "6", "4"]);
        expect(tableCount()).toBe("6/6");
    });

    it("ends when the dialog is closed", () => {
        load("all");
        $("#menuSellCancel").trigger("click");
        expect(dialog().open).toBe(false);
        pass(3 * PAGE_MS);
        expect(requests).toEqual(["8"]);
        expect(isShown("menuSellHide")).toBe(false);
    });

    it("asks for nothing once the whole inventory is loaded, but does in a new dialog", () => {
        load("all");
        pass(3 * PAGE_MS);
        load("all");
        expect(requests).toHaveLength(3);
        expect(isLoading()).toBe(false);

        $("#menuSellCancel").trigger("click");
        $(".market-menu-switch-tab").attr("type", "booster");
        tick();
        $(".market-menu-switch-tab").attr("type", "armor");
        openDialog();
        load("all");
        expect(requests).toHaveLength(4);
    });

    it("ends after 8 s without an answer, with what is there", () => {
        isAnswering = false;
        load("all");
        pass(7999);
        expect(isLoading()).toBe(true);
        pass(1);
        expect(isLoading()).toBe(false);
        expect(requests).toEqual(["8"]);
        expect(tableCount()).toBe("2/2");
    });

    it("can be started again after it got no answer", () => {
        isAnswering = false;
        load("all");
        pass(8000);
        isAnswering = true;
        load("all");
        pass(3 * PAGE_MS);
        expect(tableCount()).toBe("6/6");
    });

    it("silences the loading animation of the game until it ends", () => {
        const animation = () => (game.shared as { animations: { loadingAnimation: { start(): void; stop(): void } } }).animations.loadingAnimation;
        load("all");
        animation().start();
        animation().stop();
        expect(startAnimation).not.toHaveBeenCalled();
        expect(stopAnimation).not.toHaveBeenCalled();
        pass(3 * PAGE_MS);
        animation().start();
        animation().stop();
        expect(startAnimation).toHaveBeenCalledTimes(1);
        expect(stopAnimation).toHaveBeenCalledTimes(1);
    });
});

describe("The stored locks", () => {
    beforeEach(() => { letMarketLoadOnScroll(); });

    it("reach a loaded piece with the answer", () => {
        store({ lockOverrides: { 7: true } });
        openDialog();
        load("all");
        pass(ANSWER_MS);
        expect($("#piece7").is("[menuSellLocked]")).toBe(true);
        expect($("#piece6").is("[menuSellLocked]")).toBe(false);
    });

    it("lose the exceptions of pieces that are gone, once everything is loaded", () => {
        store({ lockOverrides: { 5: true, 99: true } });
        openDialog();
        load("4");
        pass(PAGE_MS);
        expect(readStored().lockOverrides).toEqual({ 5: true, 99: true });
        load("all");
        pass(2 * PAGE_MS);
        expect(readStored().lockOverrides).toEqual({ 5: true });
    });
});

describe("A list that scrolls", () => {
    beforeEach(() => {
        makeListScrollable();
        letMarketLoadOnScroll();
        openDialog();
    });

    it("is scrolled down for each page, which is loaded once, and up at the end", () => {
        load("all");
        pass(3 * PAGE_MS + 100);
        // 2 pieces fill the window: the first event is sent by the script, the next by the browser.
        expect(requests).toEqual(["8", "6", "4"]);
        expect(tableCount()).toBe("6/6");
        expect(list()[0].scrollTop).toBe(0);
    });

    it("loads one page when it is at its end already", () => {
        list().append(slot(3));
        list()[0].scrollTop = 100;
        isAnswering = false;
        pass(1);
        requests = [];
        load("all");
        pass(1);
        expect(requests).toEqual(["3"]);
    });
});

// The French Hentai Heroes: shop.js breaks off before it binds its handler (#1966).
describe("A market without a scroll handler", () => {
    it("is asked for the pages by the script, into both lists and the game's inventory", () => {
        openDialog();
        load("all");
        pass(3 * PAGE_MS);
        expect(requests).toEqual(["8", "6", "4"]);
        expect(pieceIds()).toEqual([9, 8, 7, 6, 5, 4]);
        expect($("#player-inventory-armor .slot")).toHaveLength(6);
        expect(list().find(".empty")).toHaveLength(0);
        expect((game.player_inventory as { armor: Armor[] }).armor.map((item) => item.id_member_armor)).toEqual([9, 8, 7, 6, 5, 4]);
        expect(isLoading()).toBe(false);
        expect(tableCount()).toBe("6/6");
    });

    it("keeps its empty slots when there is nothing more", () => {
        pages = [];
        openDialog();
        load("all");
        pass(PAGE_MS);
        expect(requests).toEqual(["8"]);
        expect(list().find(".slot.empty")).toHaveLength(1);
        expect(isLoading()).toBe(false);
    });

    it.each([
        { title: "the inventory of the game is empty", change: () => { game.player_inventory = { armor: [] }; } },
        { title: "the game has no slot builder", change: () => { game.shop = undefined; } },
        { title: "it cannot be told whether there is one", change: () => { game.jQuery = undefined; } },
    ])("is not asked when $title", ({ change }) => {
        change();
        openDialog();
        load("all");
        pass(7999);
        expect(requests).toEqual([]);
        expect(isLoading()).toBe(true);
        pass(1);
        expect(isLoading()).toBe(false);
        expect(tableCount()).toBe("2/2");
    });
});

describe("Leaving the armor tab", () => {
    const savedRegister = GM_registerMenuCommand;
    const savedUnregister = GM_unregisterMenuCommand;
    const savedAddStyle = GM_addStyle;
    let live: Map<number, string>;
    let styles: string[];

    const showTab = (type: string) => {
        $(".market-menu-switch-tab").attr("type", type);
        tick();
    };
    const liveNames = () => [...live.values()].sort();

    beforeEach(() => {
        live = new Map();
        styles = [];
        let lastHandle = 0;
        window.GM_registerMenuCommand = ((name: string) => {
            live.set(++lastHandle, name);
            return lastHandle;
        }) as unknown as typeof GM_registerMenuCommand;
        window.GM_unregisterMenuCommand = ((handle: number) => { live.delete(handle); }) as unknown as typeof GM_unregisterMenuCommand;
        window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
        // jQuery's handlers survive a new body, and the handles above start anew.
        loadPage();
        letMarketLoadOnScroll();
    });

    afterEach(() => {
        window.GM_registerMenuCommand = savedRegister;
        window.GM_unregisterMenuCommand = savedUnregister;
        window.GM_addStyle = savedAddStyle;
    });

    it("takes its menu entries along, and the tools come back with one each", () => {
        tick();
        const sellNames = liveNames();
        expect(sellNames).toHaveLength(3);
        for (let visit = 0; visit < 2; visit++) {
            showTab("booster");
            expect(liveNames()).toEqual([]);
            showTab("armor");
            expect(liveNames()).toEqual(sellNames);
        }
        expect(styles.filter((css) => css.includes("#SellDialog"))).toHaveLength(1);
    });

    const dropTools = () => { $("#SellDialog, #menuSell, #menuSellLock, #menuSellMaskLocked").remove(); };

    it("keeps one menu entry each when a redrawn armor tab has lost the dialog", () => {
        tick();
        const sellNames = liveNames();
        dropTools();
        tick();
        expect(liveNames()).toHaveLength(3);
        expect(liveNames()).toEqual(sellNames);
    });

    it("takes its menu entries along when the dialog is already gone", () => {
        tick();
        expect(liveNames()).toHaveLength(3);
        dropTools();
        showTab("booster");
        expect(liveNames()).toEqual([]);
    });

    it("ends a running loading and leaves other listeners bound", () => {
        pages = [[7, 6], [5, 4], [3, 2], [1]];
        // Every pause is 1.2 s, so one page takes 1.3 s.
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        const onePage = ANSWER_MS + 1200;
        const foreign = jest.fn();
        $(document).on("ajaxComplete", foreign);
        openDialog();
        load("all");
        // The answer is in, the next page is scheduled.
        pass(ANSWER_MS);
        showTab("booster");
        const animation = (game.shared as { animations: { loadingAnimation: { start: unknown; stop: unknown } } })
            .animations.loadingAnimation;
        expect(animation.start).toBe(startAnimation);
        expect(animation.stop).toBe(stopAnimation);
        pass(3 * PAGE_MS);
        expect(requests).toEqual(["8"]);
        expect(foreign).toHaveBeenCalledTimes(1);
        $(document).trigger("ajaxComplete", [{}, {}]);
        expect(foreign).toHaveBeenCalledTimes(2);

        showTab("armor");
        $("#menuSell").trigger("click");
        load("all");
        expect(requests).toHaveLength(2);
        pass(onePage);
        expect(requests).toHaveLength(3);
        pass(onePage);
        expect(requests).toHaveLength(4);
    });
});
