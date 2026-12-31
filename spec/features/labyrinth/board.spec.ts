import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);

function makeContext(): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "labyrinth",
    };
}

// The board is asked through the page handler, the relics also through the block.
function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const block = pipeline.find(({ name }) => name === "handleLabyrinth")!;
    return {
        showPage: async () => {
            const done = handlePageSpecific(makeContext());
            await jest.advanceTimersByTimeAsync(5_000);
            await done;
        },
        runBlock: async () => {
            const done = block.steps[0].fn(makeContext());
            await jest.advanceTimersByTimeAsync(60_000);
            await done;
        },
    };
}

/**
 * One floor, start row first. A hex is its type, "o:" for "opponent_",
 * "/<power>" when it can be entered, "/next" when it can without a power.
 */
const FLOOR = [
    ["hero"],
    ["o:super_easy/468338", "o:super_easy/602046"],
    ["o:hard", "treasure", "o:easy"],
    ["o:easy", "o:medium"],
    ["o:easy", "shrine", "o:hard"],
    ["shrine", "o:medium"],
    ["o:easy", "treasure", "o:easy"],
    ["o:medium", "o:easy"],
    ["o:easy", "o:medium", "shrine"],
    ["o:medium", "treasure"],
    ["o:boss"],
];

const withRow = (index: number, row: string[]) => FLOOR.map((old, i) => i === index ? row : old);

/** The page draws the boss at the top. */
function showFloor(rows: string[][], { floor = 1, extra = "" } = {}) {
    const drawHex = (spec: string, index: number) => {
        const [name, flag] = spec.split("/");
        const type = name.replace("o:", "opponent_");
        const id = index + 1;
        return `<div id="hex_${id}" class="hex-container">
            ${flag ? `<div class="clickable-hex" hex_id="${id}" hex_type="${type}"></div>` : ""}
            <img class="hex-type ${type} ${flag || type === "hero" ? "" : "upcoming-hex"}" hex_id="${id}">
            ${Number(flag) ? `<div class="opponent-power"><div class="opponent-power-text" data-power="${flag}"></div></div>` : ""}
        </div>`;
    };
    const drawn = rows.map((row, index) =>
        `<div id="row_${index + 1}" key="${index + 1}" class="row-hex-container">${row.map(drawHex).join("")}</div>`);
    MockHelper.mockPage("labyrinth", `
        <div id="labyrinth-tabs"><div class="tab-switcher-fade-in"><span class="floor-number-text">${floor}</span></div></div>
        <div class="floor-container">${drawn.reverse().join("")}</div>${extra}`);
}

const nameHex = (element: Element) =>
    `${$(element).closest(".row-hex-container").attr("key")}/${$(element).closest(".hex-container").attr("id")!.replace("hex_", "")}`;
const readArrows = () => $(".clickable-hex .labChosen").toArray().map(nameHex);
/** From the start upwards. */
const readPath = () => $(".pathChosen").toArray().map(nameHex).reverse();

const relic = (id: string, rarity: string, content = "") =>
    `<div class="relic-container ${rarity}-relic"><div class="relic-card-buttons">
        <button class="claim-relic-btn blue_button_L" relic-id="${id}"></button></div>${content}</div>`;
const relicPopup = (...relics: string[]) =>
    `<div id="labyrinth_reward_popup"><div id="reward_holder">${relics.join("")}</div></div>`;
const readMarkedRelics = () => $(".relicChosen").closest(".relic-container").find("button").toArray().map((b) => b.getAttribute("relic-id"));

describe("the labyrinth board", () => {
    const savedRects = HTMLElement.prototype.getClientRects;

    beforeEach(() => {
        jest.useFakeTimers();
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "labyrinth.html");
        MockHelper.mockHeroLevel(100);
        unsafeWindow.girl_squad = [{ remaining_ego_percent: 100 }];
        setSetting("showCalculatePower", "true");
    });

    afterEach(() => {
        HTMLElement.prototype.getClientRects = savedRects;
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        unsafeWindow.girl_squad = undefined;
    });

    it("marks the weaker opponent of the next row and draws the easiest path with a treasure", async () => {
        showFloor(withRow(1, ["o:super_easy/602046", "o:super_easy/468338"]));
        await loadPage().showPage();
        expect(readArrows()).toEqual(["2/2"]);
        // Difficulties: super easy 0, easy 1, medium 2, hard 3, boss 4,
        // treasure -3, shrine 0. The best sum is
        // 0 - 3 + 1 + 0 + 0 - 3 + 1 + 0 - 3 + 4 = -3; both hexes of row 2
        // reach it, the left one comes first.
        expect(readPath()).toEqual(["2/1", "3/2", "4/1", "5/2", "6/1", "7/2", "8/2", "9/3", "10/2", "11/1"]);
    });

    it("marks nothing while the power display is off", async () => {
        setSetting("showCalculatePower", "false");
        showFloor(FLOOR);
        await loadPage().showPage();
        expect(readArrows()).toEqual([]);
        expect(readPath()).toEqual([]);
    });

    it("marks nothing in a cleared labyrinth", async () => {
        showFloor(FLOOR, { extra: `<div class="cleared-labyrinth-container"></div>` });
        await loadPage().showPage();
        expect(readArrows()).toEqual([]);
    });

    it("marks one hex only, however often the page is handled", async () => {
        showFloor(FLOOR);
        const page = loadPage();
        await page.showPage();
        await page.showPage();
        expect(readArrows()).toEqual(["2/1"]);
    });

    it("takes the treasure before a fight", async () => {
        showFloor(withRow(1, ["o:super_easy/100", "treasure/next"]));
        await loadPage().showPage();
        expect(readArrows()).toEqual(["2/2"]);
    });

    it("takes a fight when the treasure of the row cannot be entered", async () => {
        showFloor(withRow(1, ["treasure", "o:super_easy/300", "o:super_easy/200"]));
        await loadPage().showPage();
        expect(readArrows()).toEqual(["2/3"]);
    });

    it.each([
        { floor: 3, ego: 60, marked: "2/2" },
        { floor: 3, ego: 100, marked: "2/1" },
        { floor: 2, ego: 60, marked: "2/1" },
    ])("goes to the shrine only with a wounded girl from floor 3 on: floor $floor, health $ego", async ({ floor, ego, marked }) => {
        unsafeWindow.girl_squad = [{ remaining_ego_percent: 100 }, { remaining_ego_percent: ego }];
        showFloor(withRow(1, ["o:super_easy/100", "shrine/next"]), { floor });
        await loadPage().showPage();
        expect(readArrows()).toEqual([marked]);
    });

    it("prefers an easy opponent on the first two floors, the weaker one after them", async () => {
        const rows = withRow(1, ["o:medium/100", "o:easy/200"]);
        showFloor(rows, { floor: 2 });
        await loadPage().showPage();
        expect(readArrows()).toEqual(["2/2"]);
        showFloor(rows, { floor: 3 });
        await loadPage().showPage();
        expect(readArrows()).toEqual(["2/1"]);
    });

    it("follows the path of the chosen strategy", async () => {
        setSetting("autoLabyPath", "treasure");
        showFloor(withRow(1, ["o:super_easy/602046", "o:super_easy/468338"]));
        await loadPage().showPage();
        // Every treasure (rows 3, 7, 10) and between them the harder fights:
        // 4/2 medium, 5/3 hard, 6/2 medium, 8/1 medium, 9/2 medium.
        expect(readArrows()).toEqual(["2/2"]);
        expect(readPath()).toEqual(["2/2", "3/2", "4/2", "5/3", "6/2", "7/2", "8/1", "9/2", "10/2", "11/1"]);
    });

    it("chooses step by step when the strategy finds no way", async () => {
        setSetting("autoLabyPath", "treasure");
        // A row of four hexes: which of them the hero reaches is not known.
        showFloor(withRow(1, ["o:super_easy/400", "o:super_easy/300", "o:super_easy/200", "o:super_easy/500"]));
        await loadPage().showPage();
        expect(readArrows()).toEqual(["2/3"]);
        expect(readPath()).toEqual([]);
    });

    describe("relics", () => {
        const girlRelic = `<div class="team-relic-icon"><div class="fire_element_relic_icn"></div></div>`;

        it("marks the rarest relic that is for the whole team", async () => {
            showFloor(FLOOR, { extra: relicPopup(relic("a", "common"), relic("b", "mythic", girlRelic), relic("c", "rare")) });
            const page = loadPage();
            await page.showPage();
            await page.showPage();
            expect(readMarkedRelics()).toEqual(["c"]);
        });

        it("does not mark a single relic", async () => {
            showFloor(FLOOR, { extra: relicPopup(relic("a", "common")) });
            await loadPage().showPage();
            expect(readMarkedRelics()).toEqual([]);
        });

        // The game reacts to a real click only (#1716), and an event sent by
        // jQuery does not reach a listener added without it.
        const noteClaims = () => {
            const claims: string[] = [];
            document.querySelectorAll(".claim-relic-btn").forEach((button) => {
                button.addEventListener("click", () => {
                    claims.push(button.getAttribute("relic-id")!);
                    $("#labyrinth_reward_popup .relic-container").remove();
                });
            });
            return claims;
        };

        it("claims the rarest relic with a real click", async () => {
            showFloor(FLOOR, { extra: relicPopup(relic("a", "common"), relic("b", "legendary"), relic("c", "rare")) });
            const claims = noteClaims();
            await loadPage().runBlock();
            expect(claims).toEqual(["b"]);
        });

        it("claims the marked relic", async () => {
            showFloor(FLOOR, {
                extra: relicPopup(relic("a", "common"), relic("b", "legendary"), relic("c", "rare", `<img class="relicChosen">`)),
            });
            const claims = noteClaims();
            await loadPage().runBlock();
            expect(claims).toEqual(["c"]);
        });

        it("closes the popup after the claim", async () => {
            showFloor(FLOOR, { extra: relicPopup(relic("a", "common"), relic("b", "legendary")) });
            noteClaims();
            const closed = jest.fn(() => { $("#labyrinth_reward_popup").remove(); });
            document.querySelector(".claim-relic-btn[relic-id='b']")!.addEventListener("click", () => {
                $("#labyrinth_reward_popup").append(`<button class="blue_button_L">OK</button>`).children("button").on("click", closed);
            });
            await loadPage().runBlock();
            expect(closed).toHaveBeenCalledTimes(1);
        });
    });
});
