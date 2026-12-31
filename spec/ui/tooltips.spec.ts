import { showTooltips, tooltipsEnabled } from "../../src/ui/tooltips";

interface Box { left: number; top: number; width: number; height: number; }

// jsdom lays nothing out: the places and sizes are given by the tests.
let boxes: Record<string, Box>;
let plainWidths: Record<string, number>;
let textHeight: (tip: HTMLElement) => number;

const tip = () => document.getElementById("HHAutoTooltip") as HTMLElement;
const byId = (id: string) => document.getElementById(id) as HTMLElement;
const isShown = () => document.getElementById("HHAutoTooltip") !== null && tip().style.display === "block";

// jQuery delegates mouseenter and mouseleave as mouseover and mouseout.
function enter(id: string): void {
    byId(id).dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
}
function leave(id: string): void {
    byId(id).dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
}
function setText(id: string, text: string): void {
    (byId(id).querySelector(".tooltipHHtext") as HTMLElement).innerHTML = text;
}
function setWindow(width: number, height: number): void {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
}
const place = () => ({ left: tip().style.left, top: tip().style.top });

describe("tooltips", () => {
    const savedWindow = { width: window.innerWidth, height: window.innerHeight };

    beforeEach(() => {
        document.body.innerHTML = '<div id="sMenuButton"></div>'
            + '<div id="sMenu"><div id="sMenuPanes">'
            + '<div class="tooltipHH" id="row"><span class="tooltipHHtext">Hint</span></div>'
            + '</div></div>'
            + '<div class="tooltipHH" id="outside"><span class="tooltipHHtext">Hint</span></div>';
        localStorage.clear();
        sessionStorage.clear();
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        setWindow(1024, 768);
        boxes = {
            sMenu: { left: 400, top: 100, width: 500, height: 540 },
            outside: { left: 100, top: 200, width: 50, height: 20 },
        };
        plainWidths = {};
        textHeight = () => 0;
        jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
            // The tooltip is as wide as its style says and 100 high.
            const box = this.id === "HHAutoTooltip"
                ? { left: 0, top: 0, width: parseInt((this as HTMLElement).style.width, 10), height: 100 }
                : boxes[this.id] ?? { left: 0, top: 0, width: 0, height: 0 };
            return { ...box, right: box.left + box.width, bottom: box.top + box.height } as DOMRect;
        });
        Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
            configurable: true,
            get(this: HTMLElement) { return plainWidths[this.id] ?? 0; },
        });
        Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
            configurable: true,
            get(this: HTMLElement) { return textHeight(this); },
        });
        showTooltips(true);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetWidth;
        delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight;
        setWindow(savedWindow.width, savedWindow.height);
    });

    it("are on by default", () => {
        expect(tooltipsEnabled.read()).toBe(true);
    });

    it("show the hidden text when the pointer enters", () => {
        setText("row", "<p>Some <b>help</b></p>");
        enter("row");
        expect(isShown()).toBe(true);
        expect(tip().innerHTML).toBe("<p>Some <b>help</b></p>");
        expect(tip().parentElement).toBe(document.body);
        expect(document.querySelectorAll("#HHAutoTooltipStyle")).toHaveLength(1);
    });

    it("show nothing for an empty text, and hide what was shown", () => {
        enter("row");
        setText("outside", "   ");
        enter("outside");
        expect(isShown()).toBe(false);
    });

    it("show nothing while switched off", () => {
        showTooltips(false);
        enter("row");
        expect(document.getElementById("HHAutoTooltip")).toBeNull();
    });

    it("are hidden by switching them off", () => {
        enter("row");
        showTooltips(false);
        expect(tip().style.display).toBe("none");
    });

    it("are hidden when the pointer leaves", () => {
        enter("row");
        leave("row");
        expect(tip().style.display).toBe("none");
    });

    it("are hidden by a click on the menu button", () => {
        enter("row");
        $("#sMenuButton").trigger("click");
        expect(tip().style.display).toBe("none");
    });

    it("are hidden when the panes scroll", () => {
        enter("row");
        $("#sMenuPanes").trigger("scroll");
        expect(tip().style.display).toBe("none");
    });

    it("are bound once, however often they are switched on", () => {
        showTooltips(true);
        showTooltips(false);
        showTooltips(true);
        const read = jest.spyOn(byId("row"), "querySelector");
        enter("row");
        expect(read).toHaveBeenCalledTimes(1);
    });

    describe("beside the panel", () => {
        it("stand left of it, centred", () => {
            enter("row");
            // x = 400 - 240 - 8; y = 100 + (540 - 100) / 2
            expect(place()).toEqual({ left: "152px", top: "320px" });
            expect(tip().style.width).toBe("240px");
            expect(tip().style.fontSize).toBe("11px");
            // 768 - 2 * 8
            expect(tip().style.maxHeight).toBe("752px");
        });

        it("stand right of it when the left gap is too narrow", () => {
            // left room 100 - 8 = 92, right room 1024 - 600 - 8 = 416
            boxes.sMenu = { left: 100, top: 100, width: 500, height: 540 };
            enter("row");
            expect(place()).toEqual({ left: "608px", top: "320px" });
        });

        it.each([
            // rooms 92 and 66: x = 100 - 248 < 8
            { side: "left", left: 100, width: 850, expected: "8px" },
            // rooms 52 and 76: x = 948 > 1024 - 240 - 8
            { side: "right", left: 60, width: 880, expected: "776px" },
        ])("stay on screen on the roomier $side side when neither gap takes them", ({ left, width, expected }) => {
            boxes.sMenu = { left, top: 100, width, height: 540 };
            enter("row");
            expect(tip().style.left).toBe(expected);
        });

        it("stay below the top edge", () => {
            // 0 + (40 - 100) / 2 < 8
            boxes.sMenu = { left: 400, top: 0, width: 500, height: 40 };
            enter("row");
            expect(tip().style.top).toBe("8px");
        });
    });

    describe("outside the panel", () => {
        it.each([
            // y = 220 + 8
            { title: "below the anchor", left: 100, top: 200, expected: { left: "100px", top: "228px" } },
            // x = 1024 - 240 - 8
            { title: "pulled back from the right edge", left: 1000, top: 200, expected: { left: "776px", top: "228px" } },
            // 728 + 100 > 760, so y = 700 - 100 - 8
            { title: "flipped above the anchor at the bottom", left: 100, top: 700, expected: { left: "100px", top: "592px" } },
        ])("stand $title", ({ left, top, expected }) => {
            boxes.outside = { left, top, width: 50, height: 20 };
            enter("outside");
            expect(place()).toEqual(expected);
        });
    });

    describe("size", () => {
        it.each([
            // (380 - 160) / (600 - 160) = 0.5, so 240 * 1.5
            { length: 380, width: "360px" },
            // 600 and more: 240 * 2
            { length: 900, width: "480px" },
        ])("is $width wide for $length characters", ({ length, width }) => {
            setText("row", "x".repeat(length));
            enter("row");
            expect(tip().style.width).toBe(width);
        });

        it("follows the zoom of the panel", () => {
            // 500 drawn over 400 plain = 1.25: 240 * 1.25, round(11 * 1.25)
            plainWidths.sMenu = 400;
            enter("row");
            expect(tip().style.width).toBe("300px");
            expect(tip().style.fontSize).toBe("14px");
        });

        it("spends the width before the type when the text is too high", () => {
            plainWidths.sMenu = 400;
            // 14px * 60 = 840 > 752; 12px * 60 = 720 fits
            textHeight = (el) => parseInt(el.style.fontSize, 10) * 60;
            enter("row");
            // 240 * 2 * 1.25
            expect(tip().style.width).toBe("600px");
            expect(tip().style.fontSize).toBe("12px");
        });

        it("never goes below the base type", () => {
            plainWidths.sMenu = 400;
            textHeight = () => 5000;
            enter("row");
            expect(tip().style.fontSize).toBe("11px");
        });

        it("keeps a minimum height in a short window", () => {
            setWindow(1024, 100);
            enter("row");
            expect(tip().style.maxHeight).toBe("120px");
        });
    });
});
