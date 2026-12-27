import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "Stuff Team" on a girl's page: the best gear for each of her slots. Asked
// through the page handler, as on a page load, against a rebuilt gear view.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`HHAuto_Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const pageData = unsafeWindow as unknown as Record<string, unknown>;

interface Gear {
    id_girl_armor?: number;
    id_girl_armor_equipped?: number;
    slot_index: number;
    level: number;
    rarity: string;
    caracs?: Record<string, number>;
    resonance_bonuses: unknown;
}

const gear = (id: number, slot: number, caracs: Record<string, number>, resonance: unknown = []): Gear =>
    ({ id_girl_armor: id, slot_index: slot, level: 1, rarity: "epic", caracs, resonance_bonuses: resonance });

// The girl of the page is of class 1, element fire, figure 5.
const FIRE = { element: { identifier: "fire" } };
const FIRE_AND_FIGURE = { element: { identifier: "fire" }, figure: { identifier: "5" } };
const WATER = { element: { identifier: "water" } };

/** The gear view of a girl's page. */
class GearView {
    /** What the slots hold, from the first on; null for an empty one. */
    worn: (Gear | null)[] = [];
    inventory: Gear[] = [];
    /** How many pieces of a slot are there at once; the others come one by one on scrolling. */
    firstPage = 100;
    /** False: the game does not answer the equip button. */
    canEquip = true;
    /** How long the equip button stays disabled after a piece is selected. */
    enableAfterMs = 0;
    /** The ids of the pieces the equip button was pressed for. */
    pressedFor: number[] = [];
    private selected: Gear | null = null;
    private loaded = 0;
    private openSlot = 0;

    show() {
        MockHelper.mockPage("girl", `
            <div class="girl-leveler-panel"><div class="girl-section"></div></div>
            <div id="girl-leveler-tabs"><div class="switch-tab" data-tab="equipment"></div></div>
            <div id="equipment"></div>`);
        $("#girl-leveler-tabs .switch-tab").on("click", () => {
            $("#equipment").html(`<button id="girl-equip">Equip</button>`);
            $("#girl-equip").on("click", () => this.drawView());
        });
    }

    private drawView() {
        $("#equipment").html(`<div class="left-section"></div><div class="right-section"><div class="list"></div></div>
            <button id="girl-equipment-equip" class="hidden" hidden disabled>Equip</button>`);
        this.worn.forEach((_piece, i) => {
            $(".left-section").append(`<div class="equipment_slot" slot="${i + 1}"></div>`);
            this.drawWorn(i);
        });
        $(".equipment_slot").on("click", (event) => {
            this.openSlot = Number($(event.currentTarget).attr("slot"));
            this.loaded = this.firstPage;
            $(".list").empty();
            setTimeout(() => this.drawList(), 300);
        });
        // jsdom lays nothing out: the list is always longer than its box.
        Object.defineProperty($(".list")[0], "scrollHeight", { value: 1000 });
        Object.defineProperty($(".list")[0], "clientHeight", { value: 100 });
        $(".list").on("scroll", () => {
            if (this.loaded >= this.piecesOfOpenSlot().length) return;
            this.loaded++;
            this.drawList();
        });
        $("#girl-equipment-equip").on("click", (event) => {
            if (!this.selected || $(event.currentTarget).is(".hidden, [hidden]")) return;
            this.pressedFor.push(this.selected.id_girl_armor!);
            if (this.canEquip) this.equip(this.selected);
        });
    }

    private equip(piece: Gear) {
        const { id_girl_armor, ...rest } = piece;
        const before = this.worn[this.openSlot - 1];
        this.worn[this.openSlot - 1] = { ...rest, id_girl_armor_equipped: id_girl_armor! + 1000 };
        this.inventory = this.inventory.filter((other) => other !== piece);
        if (before) this.inventory.push({ ...before, id_girl_armor: 900 + this.openSlot });
        this.selected = null;
        this.drawWorn(this.openSlot - 1);
    }

    private drawWorn(index: number) {
        const box = $(".equipment_slot").eq(index).empty();
        const piece = this.worn[index];
        if (piece) box.append($(`<div class="slot"></div>`).attr("data-d", JSON.stringify(piece)));
    }

    private piecesOfOpenSlot() {
        return this.inventory.filter((piece) => piece.slot_index === this.openSlot);
    }

    /** Draws the list anew: the elements from before are no longer on the page. */
    drawList() {
        $(".list").empty();
        for (const piece of this.piecesOfOpenSlot().slice(0, this.loaded)) {
            $(`<div class="slot"></div>`).attr("data-d", JSON.stringify(piece)).appendTo(".list").on("click", () => {
                this.selected = piece;
                setTimeout(() => $("#girl-equipment-equip").prop("disabled", false), this.enableAfterMs);
            });
        }
    }

    addToList(element: string) {
        $(".list").append(element);
    }

    readWornIds() {
        return this.worn.map((piece) => piece?.id_girl_armor_equipped ?? null);
    }
}

function loadPage() {
    jest.resetModules();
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

const savedMenuCommand = GM_registerMenuCommand;
const savedAddStyle = GM_addStyle;
const savedScrollIntoView = HTMLElement.prototype.scrollIntoView;
const restoreLocation = MockHelper.snapshotLocation();
let view: GearView;

async function runOnGirl() {
    MockHelper.mockDomain("www.hentaiheroes.com", "/girl/11", "?resource=equipment");
    view.show();
    const shown = loadPage()();
    await jest.advanceTimersByTimeAsync(120_000);
    await shown;
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("HHAuto_Setting_showHaremTools", "false");
    setTemp("haremGirlActions", "equipment");
    setTemp("haremGirlMode", "team");
    setTemp("haremTeam", { team: [{ id_girl: 11 }], girlIds: [11] });
    MockHelper.mockHeroLevel(100);
    pageData.girl = { name: "Player_1", id_girl: 11, level: 1, graded: 0, nb_grades: 3, class: 1, element: "fire", figure: 5, Xp: { cur: 0 } };
    window.GM_registerMenuCommand = (() => undefined) as unknown as typeof GM_registerMenuCommand;
    window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    view = new GearView();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("ajaxComplete");
    window.GM_registerMenuCommand = savedMenuCommand;
    window.GM_addStyle = savedAddStyle;
    HTMLElement.prototype.scrollIntoView = savedScrollIntoView;
    for (const name of ["shared", "girl"]) delete pageData[name];
    document.body.innerHTML = "";
    restoreLocation();
});

describe("the best gear for a girl", () => {
    it("equips in each slot the piece with the most stats", async () => {
        // Slot 1: 10 + 5 = 15 beats 12 and the worn 11. Slot 2 is empty.
        view.worn = [gear(1, 1, { carac1: 11 }), null];
        view.inventory = [
            gear(21, 1, { carac1: 12 }), gear(22, 1, { carac1: 10, ego: 5 }),
            gear(31, 2, { damage: 1 }), gear(32, 2, { defense: 2 }),
        ];
        await runOnGirl();
        expect(view.readWornIds()).toEqual([1022, 1032]);
        expect(view.pressedFor).toEqual([22, 32]);
    });

    it("keeps what she wears when nothing is better", async () => {
        view.worn = [gear(1, 1, { carac1: 12 }, FIRE), gear(2, 2, { carac1: 5 })];
        // The same sum with as many matches is not better.
        view.inventory = [gear(21, 1, { carac2: 12 }, FIRE), gear(22, 1, { carac1: 11 }, FIRE_AND_FIGURE), gear(23, 2, { carac1: 4 })];
        await runOnGirl();
        expect(view.pressedFor).toEqual([]);
        expect(readLog()).toContain("Slot 0: current item is optimal (L1 epic, score=12)");
    });

    it("takes more matches with her at the same sum", async () => {
        view.worn = [gear(1, 1, { carac1: 12 }, FIRE)];
        view.inventory = [gear(21, 1, { carac1: 12 }, WATER), gear(22, 1, { carac1: 12 }, FIRE_AND_FIGURE), gear(23, 1, { carac1: 12 }, FIRE)];
        await runOnGirl();
        expect(view.pressedFor).toEqual([22]);
    });

    it("takes the higher main stats at the same sum and matches", async () => {
        view.worn = [null];
        // Both 12 in all; main stats 4 and 9.
        view.inventory = [gear(21, 1, { carac1: 4, ego: 8 }), gear(22, 1, { carac3: 9, ego: 3 })];
        await runOnGirl();
        expect(view.pressedFor).toEqual([22]);
    });

    it("leaves a slot without a piece in the inventory", async () => {
        view.worn = [null, null];
        view.inventory = [gear(31, 2, { carac1: 1 })];
        await runOnGirl();
        expect(view.pressedFor).toEqual([31]);
        expect(readLog()).toContain("Slot 0: no inventory items for slot_index=1, skipping");
    });

    it("compares only pieces of the slot, and none without readable stats", async () => {
        view.worn = [gear(1, 1, { carac1: 5 })];
        view.inventory = [gear(21, 1, { carac1: 6 }), { ...gear(23, 1, {}), caracs: undefined }];
        const drawList = view.drawList.bind(view);
        view.drawList = () => {
            drawList();
            view.addToList(`<div class="slot" data-d='{"id_girl_armor":24,"slot_index":2,"caracs":{"carac1":99}}'></div>`);
            view.addToList(`<div class="slot" data-d="broken"></div>`);
        };
        await runOnGirl();
        expect(view.pressedFor).toEqual([21]);
    });

    it("goes on to the next girl of the team", async () => {
        setTemp("haremTeam", { team: [{ id_girl: 11 }, { id_girl: 12 }], girlIds: [11, 12] });
        view.worn = [null];
        view.inventory = [gear(21, 1, { carac1: 1 })];
        await runOnGirl();
        expect(view.pressedFor).toEqual([21]);
        expect($("#popup_message_harem").text().replace(/\s+/g, " ")).toContain("Give equipment : ");
        expect($("#popup_message_harem").text()).toContain("Player_1 : 1/2 (10sec)");
        expect(readLog()).toContain("GotoPage : /girl/12?resource=experience in");
    });
});

describe("the inventory that loads on scrolling", () => {
    it("is scrolled until nothing more comes", async () => {
        view.worn = [null];
        view.firstPage = 1;
        view.inventory = [1, 2, 3, 4, 5, 6].map((n) => gear(20 + n, 1, { carac1: n }));
        await runOnGirl();
        expect(view.pressedFor).toEqual([26]);
        expect($(".list").prop("scrollTop")).toBe(0);
    });

    it("waits out two passes without a new piece", async () => {
        // A pass takes 650 ms then: the third ends after 1950 ms, with the piece there since 1700.
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        view.worn = [null];
        view.firstPage = 1;
        view.inventory = [gear(21, 1, { carac1: 1 }), gear(22, 1, { carac1: 2 })];
        const drawList = view.drawList.bind(view);
        let calls = 0;
        // First the list itself; the second piece only shows from the third pass on.
        view.drawList = () => {
            calls++;
            if (calls === 1) drawList();
            else setTimeout(drawList, 1700);
        };
        await runOnGirl();
        expect(view.pressedFor).toEqual([22]);
    });

    it("is given up after 20 passes", async () => {
        view.worn = [null];
        view.firstPage = 1;
        view.inventory = Array.from({ length: 40 }, (_, n) => gear(100 + n, 1, { carac1: n + 1 }));
        await runOnGirl();
        // 1 piece at first, 20 more: the best of them is the 21st.
        expect(view.pressedFor[0]).toBe(120);
    });
});

describe("a piece that does not go on", () => {
    it("is tried three times, then the next slot follows", async () => {
        view.worn = [gear(1, 1, { carac1: 1 }), gear(2, 2, { carac1: 1 })];
        view.inventory = [gear(21, 1, { carac1: 9 }), gear(22, 2, { carac1: 9 })];
        view.canEquip = false;
        await runOnGirl();
        expect(view.pressedFor).toEqual([21, 21, 21, 22, 22, 22]);
        expect(readLog()).toContain("Slot 0: equip failed after 3 attempts, skipping");
    });

    it("waits a moment for the button", async () => {
        view.worn = [null];
        view.inventory = [gear(21, 1, { carac1: 9 })];
        // 500 to 700 ms after the click on the piece, then up to 500 ms more.
        view.enableAfterMs = 900;
        await runOnGirl();
        expect(view.pressedFor).toEqual([21]);
        expect(readLog()).toContain("Slot 0: equip button clicked (attempt 1/3)");
        expect(readLog()).not.toContain("(attempt 2/3)");
    });

    it("is looked up again when the list was drawn anew", async () => {
        view.worn = [null];
        view.inventory = [gear(21, 1, { carac1: 1 }), gear(22, 1, { carac1: 9 })];
        let redraws = 0;
        HTMLElement.prototype.scrollIntoView = () => { if (redraws++ === 0) view.drawList(); };
        await runOnGirl();
        expect(view.pressedFor).toEqual([22]);
        expect(readLog()).not.toContain("(attempt 2/3)");
    });

    it("is given up when it has gone from the list", async () => {
        view.worn = [null, null];
        view.inventory = [gear(21, 1, { carac1: 1 }), gear(22, 1, { carac1: 9 }), gear(31, 2, { carac1: 1 })];
        HTMLElement.prototype.scrollIntoView = () => {
            view.inventory = view.inventory.filter((piece) => piece.id_girl_armor !== 22);
            view.drawList();
            HTMLElement.prototype.scrollIntoView = savedScrollIntoView;
        };
        await runOnGirl();
        expect(view.pressedFor).toEqual([31]);
        expect(readLog()).toContain("Slot 0: no connected candidate after re-query, aborting attempts");
    });

    it("is given up when it has gone and has no id", async () => {
        view.worn = [null];
        view.inventory = [{ ...gear(21, 1, { carac1: 1 }), id_girl_armor: undefined }];
        HTMLElement.prototype.scrollIntoView = () => view.drawList();
        await runOnGirl();
        expect(view.pressedFor).toEqual([]);
        expect(readLog()).toContain("Slot 0: detached and no id_girl_armor to re-query, aborting attempts");
    });
});
