import { blockLabel, rebuildOrder, setBlockOrderSource, showBlockOrder } from "../../src/ui/blockOrderPopup";
import { Block, BlockRegistry, OrderConstraint } from "../../src/core/scheduler/BlockTypes";
import { _resetPageNavigationServiceForTests } from "../../src/game/PageNavigationService";
import { isDisplayedHHPopUp } from "../../src/ui/HHPopup";

const ORDER_KEY = "HHAuto_Temp_pipelineOrder";
// safeReload switches the loop off before it schedules the reload.
const LOOP_KEY = "HHAuto_Temp_autoLoop";

function mkBlock(id: string, movable: boolean, constraints?: OrderConstraint[]): Block {
    return { id, precondition: () => true, steps: [], userMovable: movable, minIntervalMs: 0, constraints };
}
function reg(...defs: Array<[string, boolean]>): BlockRegistry {
    const r: BlockRegistry = {};
    for (const [id, m] of defs) r[id] = mkBlock(id, m);
    return r;
}

const DEFAULT_ORDER = ["handleEventParsing", "handleShop", "handleBossBang", "handleSalary", "handleGoHome"];

let logged: string[];
const wasLogged = (text: string) => logged.some((line) => line.endsWith(":" + text));

const rows = () => Array.from(document.querySelectorAll<HTMLElement>("#pipelineOrderList .pipeOrderRow"));
const ids = () => rows().map((row) => row.getAttribute("data-block-id"));
const row = (id: string) => document.querySelector(`.pipeOrderRow[data-block-id="${id}"]`) as HTMLElement;
const up = (id: string) => $(row(id)).find(".pipeUp").trigger("click");
const down = (id: string) => $(row(id)).find(".pipeDown").trigger("click");
const save = () => $("#pipeOrderSave").trigger("click");
const isReloading = () => sessionStorage.getItem(LOOP_KEY) === "false";

// jsdom has no DragEvent: the parts the popup reads are given by the test.
function fire(id: string, type: string, parts: object): JQuery.Event {
    const originalEvent = { preventDefault: () => undefined, ...parts };
    const event = $.Event(type, { originalEvent } as object);
    $(row(id)).trigger(event);
    return event;
}

/** The blocks of DEFAULT_ORDER; the first and the last are fixed, and one between. */
function wire(constraints?: OrderConstraint[]): void {
    const registry = reg(["handleEventParsing", false], ["handleShop", true], ["handleBossBang", false],
        ["handleSalary", true], ["handleGoHome", false]);
    registry.handleSalary.constraints = constraints;
    setBlockOrderSource(() => ({ registry, defaultOrder: [...DEFAULT_ORDER] }));
}

describe("the Block Order popup", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        document.body.innerHTML = "";
        localStorage.clear();
        sessionStorage.clear();
        _resetPageNavigationServiceForTests();
        logged = [];
        jest.spyOn(console, "log").mockImplementation((line: string) => { logged.push(line); });
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    // First: no source has been handed in yet.
    it("only writes a log line without a source", () => {
        showBlockOrder();
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(wasLogged("Block order: registry provider not wired yet.")).toBe(true);
    });

    describe("labels", () => {
        it("strip the handle prefix and space camelCase words", () => {
            expect(blockLabel("handleSeasonCollect")).toBe("Season Collect");
            expect(blockLabel("handleShop")).toBe("Shop");
            expect(blockLabel("handleAutoEquipBoosters")).toBe("Auto Equip Boosters");
            expect(blockLabel("handleGoHome")).toBe("Go Home");
        });
        it("fall back to the id when empty", () => {
            expect(blockLabel("handle")).toBe("handle");
        });
    });

    describe("rebuilding the order", () => {
        const registry = reg(["ep", false], ["a", true], ["b", true], ["c", true], ["home", false]);

        it("permutes only movable blocks, keeps pinned at their indices", () => {
            expect(rebuildOrder(["ep", "a", "b", "c", "home"], registry, ["c", "a", "b"]))
                .toEqual(["ep", "c", "a", "b", "home"]);
        });

        it("is identity when the movable sequence is unchanged", () => {
            const effective = ["ep", "a", "b", "c", "home"];
            expect(rebuildOrder(effective, registry, ["a", "b", "c"])).toEqual(effective);
        });

        it("keeps a pinned block fixed even if it sits between movable ones", () => {
            const registry2 = reg(["a", true], ["pin", false], ["b", true]);
            expect(rebuildOrder(["a", "pin", "b"], registry2, ["b", "a"])).toEqual(["b", "pin", "a"]);
        });
    });

    it("lists the blocks in the stored order, fixed ones without arrows", () => {
        wire();
        localStorage.setItem(ORDER_KEY, JSON.stringify(
            ["handleEventParsing", "handleSalary", "handleBossBang", "handleShop", "handleGoHome"]));
        showBlockOrder();

        expect(isDisplayedHHPopUp()).toBe("pipelineOrderPopup");
        expect(document.getElementById("HHAutoPopupGlobalTitle")?.textContent).toBe("Block Order");
        expect(ids()).toEqual(
            ["handleEventParsing", "handleSalary", "handleBossBang", "handleShop", "handleGoHome"]);
        expect(rows().map((r) => r.getAttribute("data-movable"))).toEqual(["0", "1", "0", "1", "0"]);
        expect(rows().map((r) => r.querySelectorAll(".pipeUp, .pipeDown").length)).toEqual([0, 2, 0, 2, 0]);
        expect(row("handleBossBang").textContent).toContain("Boss Bang");
        expect($("#pipeOrderError").css("display")).toBe("none");
    });

    it("lets the arrows jump over fixed blocks", () => {
        wire();
        showBlockOrder();
        down("handleShop");
        expect(ids()).toEqual(
            ["handleEventParsing", "handleBossBang", "handleSalary", "handleShop", "handleGoHome"]);
        up("handleShop");
        expect(ids()).toEqual(
            ["handleEventParsing", "handleBossBang", "handleShop", "handleSalary", "handleGoHome"]);
    });

    it("leaves the outermost movable block where it is", () => {
        wire();
        showBlockOrder();
        up("handleShop");
        down("handleSalary");
        expect(ids()).toEqual(DEFAULT_ORDER);
    });

    it("moves a dragged row behind or before the row under the pointer", () => {
        wire();
        showBlockOrder();
        // The row under the pointer reaches from 100 to 120.
        jest.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ top: 100, height: 20 } as DOMRect);
        const dataTransfer = { effectAllowed: "all" };
        fire("handleShop", "dragstart", { dataTransfer });
        expect(dataTransfer.effectAllowed).toBe("move");

        const over = fire("handleSalary", "dragover", { clientY: 111 });
        expect(over.isDefaultPrevented()).toBe(true);
        expect(ids()).toEqual(
            ["handleEventParsing", "handleBossBang", "handleSalary", "handleShop", "handleGoHome"]);

        fire("handleSalary", "dragover", { clientY: 109 });
        expect(ids()).toEqual(
            ["handleEventParsing", "handleBossBang", "handleShop", "handleSalary", "handleGoHome"]);

        expect(fire("handleSalary", "drop", {}).isDefaultPrevented()).toBe(true);
        fire("handleSalary", "dragover", { clientY: 111 });
        expect(ids()).toEqual(
            ["handleEventParsing", "handleBossBang", "handleShop", "handleSalary", "handleGoHome"]);
    });

    it("saves the new order, fixed blocks at their places, and reloads", () => {
        wire();
        showBlockOrder();
        down("handleShop");
        save();
        expect(JSON.parse(localStorage.getItem(ORDER_KEY) as string)).toEqual(
            ["handleEventParsing", "handleSalary", "handleBossBang", "handleShop", "handleGoHome"]);
        expect(wasLogged("Block order saved.")).toBe(true);
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(isReloading()).toBe(true);
    });

    it("stores nothing for the default order", () => {
        wire();
        localStorage.setItem(ORDER_KEY, JSON.stringify(
            ["handleEventParsing", "handleSalary", "handleBossBang", "handleShop", "handleGoHome"]));
        showBlockOrder();
        down("handleSalary");
        save();
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(isReloading()).toBe(true);
    });

    it("refuses an order that breaks a hard constraint", () => {
        wire([{ kind: "runsAfter", block: "handleShop", hard: true }]);
        showBlockOrder();
        down("handleShop");
        save();
        const error = document.getElementById("pipeOrderError") as HTMLElement;
        expect(error.style.display).toBe("block");
        expect(error.textContent).toBe("This order is not allowed:"
            + "\u2022 hard constraint violated: 'handleShop' must run before 'handleSalary'");
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(isDisplayedHHPopUp()).toBe("pipelineOrderPopup");
        expect(isReloading()).toBe(false);
    });

    it("restores the default order and reloads", () => {
        wire();
        localStorage.setItem(ORDER_KEY, JSON.stringify(
            ["handleEventParsing", "handleSalary", "handleBossBang", "handleShop", "handleGoHome"]));
        showBlockOrder();
        $("#pipeOrderReset").trigger("click");
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(wasLogged("Block order reset to default.")).toBe(true);
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(isReloading()).toBe(true);
    });

    it("changes nothing on Cancel", () => {
        wire();
        showBlockOrder();
        down("handleShop");
        $("#pipeOrderCancel").trigger("click");
        expect(isDisplayedHHPopUp()).toBe(false);
        expect(localStorage.getItem(ORDER_KEY)).toBeNull();
        expect(isReloading()).toBe(false);
    });
});
