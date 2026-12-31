import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "Best gear" and "Possibly best gear" on the team page, asked through the
// page handler: reading the inventory, the plan the player sees, and putting
// it on. Who gets which item is in spec/mechanics/teamGearPlan.spec.ts.

const WORK_PAUSE = "HHAuto_Temp_workPause";
const AUTO_LOOP = "HHAuto_Temp_autoLoop";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// randomInterval(a, b) is the middle of the two, see beforeEach.
const PAGE_PAUSE_MS = 350;
const EQUIP_PAUSE_MS = 700;

const LEADER = 1001;
const SECOND = 1002;
const OUTSIDE = 1003;

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls"];
const saved: Record<string, unknown> = {};

let handlePageSpecific: (context: AutoLoopContext) => Promise<void>;
let onKick: jest.Mock;

function loadPage() {
    jest.resetModules();
    ({ handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers"));
    // index.ts connects these.
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    onKick = jest.fn();
    setAutoLoopKick(onKick);
}

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
const isLoopOn = () => sessionStorage.getItem(AUTO_LOOP) === "true";
const isReloading = () => readLog().includes("safeReload: scheduled in 1500ms");
const readHolder = () => (require("../../../src/core/scheduler/autoLoopHold") as typeof import("../../../src/core/scheduler/autoLoopHold")).autoLoopHolder();

const title = () => $("#HHAutoPopupGlobalTitle").text();
const popupText = () => $("#HHTeamGear").text().replace(/\s+/g, " ").trim();
const status = () => $("#HHTeamGearStatus").text();
const applyButton = () => $("#HHTeamGearApply");
const rows = () => $("#HHTeamGear table tr").toArray().slice(1)
    .map((row) => $(row).find("td").toArray().map((cell) => $(cell).text().trim()));
/** The girls' names and their rows for one slot. */
const rowsOfSlot = (slot: number) => rows().filter((cells) => cells.length === 1 || cells[0].startsWith(`${slot} `));

/** A piece whose stats add up to `sum`. */
interface Piece { slot: number; sum: number; name: string; rarity?: string; level?: number; element?: string }

const describePiece = ({ slot, sum, name, rarity = "legendary", level = 5, element }: Piece) => ({
    slot_index: String(slot), level: String(level), rarity, skin: { name },
    caracs: { carac1: sum },
    resonance_bonuses: element ? { element: { identifier: element } } : [],
});

/**
 * The game's side: the inventory and what the girls wear. As measured, every
 * move hands out a new id, and an old one is worth nothing any more.
 */
class GirlArmory {
    requests: Record<string, unknown>[] = [];
    stock = new Map<number, Piece>();
    worn = new Map<number, { girl: number; piece: Piece }>();
    pageSize = 100;
    answerAfterMs = 0;
    /** Replaces the answer to the n-th move, from 1. */
    brokenMove: { nth: number; answer: unknown } | null = null;
    private nextId = 501;
    private moveCount = 0;

    addToStock(piece: Piece): number {
        this.stock.set(this.nextId, piece);
        return this.nextId++;
    }

    putOn(girl: number, piece: Piece): number {
        this.worn.set(this.nextId, { girl, piece });
        return this.nextId++;
    }

    armorOf(girl: number) {
        return [...this.worn].filter(([, entry]) => entry.girl === girl)
            .map(([id, { piece }]) => ({ ...describePiece(piece), id_girl_armor_equipped: String(id) }));
    }

    /** Name of the piece by girl and slot. */
    wornNames() {
        return Object.fromEntries([...this.worn.values()].map(({ girl, piece }) => [`${girl}:${piece.slot}`, piece.name]));
    }

    moves() {
        return this.requests.filter(({ action }) => action !== "girl_equipment_list")
            .map(({ action, id_girl, id_girl_armor, id_girl_armor_equipped }) =>
                action === "girl_equipment_equip" ? ["equip", id_girl, id_girl_armor] : ["unequip", id_girl_armor_equipped]);
    }

    readonly ajax = (request: Record<string, unknown>, onAnswer: (data: unknown) => void) => {
        this.requests.push(request);
        const answer = this.answer(request);
        if (answer === undefined) return;
        if (this.answerAfterMs === 0) onAnswer(answer);
        else setTimeout(() => onAnswer(answer), this.answerAfterMs);
    };

    private answer(request: Record<string, unknown>): unknown {
        if (request.action === "girl_equipment_list") return this.list(Number(request.slot_index), Number(request.page));
        this.moveCount++;
        if (this.brokenMove?.nth === this.moveCount) return this.brokenMove.answer;
        if (request.action === "girl_equipment_unequip") {
            return { success: true, unequipped_armor: this.takeOff(Number(request.id_girl_armor_equipped)) };
        }
        const id = Number(request.id_girl_armor);
        const piece = this.stock.get(id);
        if (!piece) throw new Error(`no piece ${id} in the inventory`);
        this.stock.delete(id);
        const old = [...this.worn].find(([, entry]) => entry.girl === request.id_girl && entry.piece.slot === piece.slot);
        const unequipped = old ? this.takeOff(old[0]) : null;
        const wornId = this.putOn(Number(request.id_girl), piece);
        return { success: true, equipped_armor: { id_girl_armor_equipped: wornId }, unequipped_armor: unequipped };
    }

    private list(slot: number, page: number) {
        const items = [...this.stock].filter(([, piece]) => piece.slot === slot)
            .map(([id, piece]) => ({ ...describePiece(piece), id_girl_armor: String(id) }));
        return {
            success: true, items_count: String(items.length),
            items: items.slice((page - 1) * this.pageSize, page * this.pageSize),
        };
    }

    private takeOff(wornId: number) {
        const { piece } = this.worn.get(wornId)!;
        this.worn.delete(wornId);
        return { ...describePiece(piece), id_girl_armor: this.addToStock(piece) };
    }
}

let armory: GirlArmory;

const restoreLocation = MockHelper.snapshotLocation();

beforeAll(() => { loadPage(); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem(AUTO_LOOP, "true");
    localStorage.setItem("HHAuto_Temp_autoLoopTimeMili", "1200");
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    armory = new GirlArmory();
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 1_000_000 } },
        general: { hh_ajax: armory.ajax },
    };
    loadPage();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("click");
    GAME_KEYS.forEach((key) => { game[key] = saved[key]; });
    document.body.innerHTML = "";
    restoreLocation();
});

/** The team page with the leader and the second girl in the hexagons. */
function openTeamPopup(teamIds = [LEADER, SECOND]) {
    MockHelper.mockDomain("www.hentaiheroes.com", "edit-team.html", "battle_type=leagues");
    MockHelper.mockPage("edit-team", `<div id="contains_all"><section></section></div><div class="team-hexagon">${
        teamIds.map((id, position) => `<div class="team-member-container" data-team-member-position="${position}" data-girl-id="${id}"></div>`).join("")
    }</div>`);
    game.availableGirls = [[SECOND, "Second"], [LEADER, "<b>Leader</b>"], [OUTSIDE, "Outsider"]].map(([id, name]) => ({
        id_girl: id, name, class: 1, element: "fire", figure: 1, armor: armory.armorOf(Number(id)),
    }));
    void handlePageSpecific({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "edit-team",
    });
    $("#hhTeamSelectionOpen").trigger("click");
}

const press = (button: "#hhTsBestGear" | "#hhTsPossibleGear" = "#hhTsBestGear") => { $(button).trigger("click"); };

async function showPlan(button?: "#hhTsBestGear" | "#hhTsPossibleGear") {
    openTeamPopup();
    press(button);
    await pass(0);
}

describe("Reading the girl equipment", () => {
    it("asks for every slot, page by page", async () => {
        armory.pageSize = 2;
        for (const sum of [10, 20, 30]) armory.addToStock({ slot: 2, sum, name: `Body ${sum}` });
        openTeamPopup();
        press();
        await pass(0);
        expect(title()).toBe("Best gear");
        expect(popupText()).toBe("Reading the girl equipment inventory...Body: 2");
        await pass(PAGE_PAUSE_MS);
        expect(armory.requests.map(({ slot_index, page }) => [slot_index, page]))
            .toEqual([[1, 1], [2, 1], [2, 2], [3, 1], [4, 1], [5, 1], [6, 1]]);
        expect(armory.requests[0]).toEqual({
            action: "girl_equipment_list", slot_index: 1, sort_by: "rarity", sorting_order: "desc", page: 1, id_girl: LEADER,
        });
        expect(readLog()).toContain("Team gear [best]: 3 item(s) in the inventory, 0 worn by girls outside the team, 2 change(s) for 2 girl(s).");
        expect(rowsOfSlot(2).map(([, , , next]) => next)).toEqual([undefined, "legendary L5 Body 30", undefined, "legendary L5 Body 20"]);
    });

    it.each([["no list", { success: true }], ["a refusal, after 20 s", undefined]])("stops with %s", async (_, answer) => {
        (game.shared as { general: object }).general = {
            hh_ajax: (_request: unknown, onAnswer: (data: unknown) => void) => { if (answer) onAnswer(answer); },
        };
        openTeamPopup();
        press();
        await pass(19_999);
        expect(popupText().startsWith("Reading")).toBe(answer === undefined);
        await pass(1);
        expect(popupText()).toBe("The inventory could not be read. Nothing was changed.");
        expect(readLog()).toContain("girl_equipment_list gave no item list for slot 1, page 1.");
        expect(readHolder()).toBeNull();
        expect(isLoopOn()).toBe(true);
    });

    it("stops when a slot has no end after 200 pages", async () => {
        const pages: unknown[] = [];
        (game.shared as { general: object }).general = {
            hh_ajax: ({ page }: Record<string, unknown>, onAnswer: (data: unknown) => void) => {
                pages.push(page);
                onAnswer({ items: [{ ...describePiece({ slot: 1, sum: 10, name: "Head" }), id_girl_armor: page }], items_count: 1_000_000 });
            },
        };
        openTeamPopup();
        press();
        await pass(200 * PAGE_PAUSE_MS);
        expect(pages).toHaveLength(200);
        expect(popupText()).toBe("The inventory could not be read. Nothing was changed.");
    });

    it("asks for nothing without girls in the hexagons", async () => {
        openTeamPopup([]);
        press();
        await pass(0);
        expect(popupText()).toBe("No girls found in the hexagons.");
        expect(armory.requests).toEqual([]);
    });

    it("keeps the loop out meanwhile and counts as work", async () => {
        armory.answerAfterMs = 1000;
        openTeamPopup();
        press();
        await pass(5999);
        expect(isLoopOn()).toBe(false);
        expect(readHolder()).toBe("team gear");
        await pass(1);
        expect(isLoopOn()).toBe(true);
        expect(readHolder()).toBeNull();
        expect(JSON.parse(sessionStorage.getItem(WORK_PAUSE)!)).toMatchObject({ zone: "team", lastActivity: NOW + 6000 });
        await pass(1199);
        expect(onKick).not.toHaveBeenCalled();
        await pass(1);
        expect(onKick).toHaveBeenCalledTimes(1);
    });

    it("leaves a loop alone that was off before", async () => {
        openTeamPopup();
        sessionStorage.setItem(AUTO_LOOP, "false");
        press();
        await pass(60_000);
        expect(popupText()).toContain("Nothing to change");
        expect(isLoopOn()).toBe(false);
        expect(onKick).not.toHaveBeenCalled();
    });

    it("runs once at a time", async () => {
        armory.answerAfterMs = 1000;
        openTeamPopup();
        press();
        await pass(500);
        // The plan takes the place of the team's popup.
        $("#hhTeamSelectionOpen").trigger("click");
        press("#hhTsPossibleGear");
        await pass(5500);
        expect(armory.requests).toHaveLength(6);
        expect(title()).toBe("Best gear");
        $("#hhTeamSelectionOpen").trigger("click");
        press("#hhTsPossibleGear");
        await pass(6000);
        expect(armory.requests).toHaveLength(12);
        expect(title()).toBe("Possibly best gear");
    });
});

describe("The plan", () => {
    it("shows what every girl wears now and gets, and from whom", async () => {
        armory.putOn(LEADER, { slot: 1, sum: 100, name: "Weak" });
        armory.putOn(SECOND, { slot: 1, sum: 300, name: "<i>Strong</i>", element: "fire" });
        armory.putOn(OUTSIDE, { slot: 1, sum: 200, name: "Lent", rarity: "mythic", level: 2 });
        await showPlan();
        expect(rowsOfSlot(1)).toEqual([
            ["1. <b>Leader</b>"],
            ["1 Head", "legendary L5 Weak", "100 · 0", "legendary L5 <i>Strong</i> (2. Second)", "300 · 1"],
            ["2. Second"],
            ["1 Head", "legendary L5 <i>Strong</i>", "300 · 1", "mythic L2 Lent (Outsider)", "200 · 0"],
        ]);
        // A slot nobody has anything for.
        expect(rowsOfSlot(6)[1]).toEqual(["6 Weapon", "–", "", "=", ""]);
        expect(popupText()).toContain("ranked by the current stats");
        expect(applyButton().text()).toBe("Equip (2)");
        expect(readLog()).toContain("  1. <b>Leader</b>, slot 1: legendary L5 Weak -> legendary L5 <i>Strong</i>");
        expect(armory.moves()).toEqual([]);
    });

    it("counts a mythic at level 10 for Possibly best gear", async () => {
        armory.putOn(LEADER, { slot: 1, sum: 100, name: "Legendary" });
        // 20 at level 1 is 200 at level 10.
        armory.addToStock({ slot: 1, sum: 20, name: "Mythic", rarity: "mythic", level: 1 });
        await showPlan("#hhTsPossibleGear");
        expect(title()).toBe("Possibly best gear");
        expect(popupText()).toContain("Mythics count with their stats at level 10");
        expect(rowsOfSlot(1)[1]).toEqual(["1 Head", "legendary L5 Legendary", "100 · 0", "mythic L1 Mythic", "200 · 0"]);
    });

    it("has no button when nothing changes", async () => {
        armory.putOn(LEADER, { slot: 1, sum: 100, name: "Best" });
        await showPlan();
        expect(popupText()).toContain("Nothing to change");
        expect(rowsOfSlot(1)[1]).toEqual(["1 Head", "legendary L5 Best", "100 · 0", "=", ""]);
        expect(applyButton()).toHaveLength(0);
    });
});

describe("Putting the plan on", () => {
    it("equips one piece after the other and reloads", async () => {
        const head = armory.addToStock({ slot: 1, sum: 100, name: "Head" });
        const body = armory.addToStock({ slot: 2, sum: 100, name: "Body" });
        await showPlan();
        applyButton().trigger("click");
        applyButton().trigger("click");
        await pass(0);
        expect(armory.requests.at(-1)).toEqual({
            action: "girl_equipment_equip", id_girl: LEADER, id_girl_armor: head, sort_by: "rarity", sorting_order: "desc",
        });
        expect(status()).toBe("1/2: <b>Leader</b>, Head");
        expect(isLoopOn()).toBe(false);
        expect(readHolder()).toBe("team gear");
        await pass(EQUIP_PAUSE_MS - 1);
        expect(armory.moves()).toHaveLength(1);
        await pass(1);
        expect(armory.moves()).toEqual([["equip", LEADER, head], ["equip", LEADER, body]]);
        expect(isReloading()).toBe(false);
        await pass(EQUIP_PAUSE_MS);
        expect(status()).toBe("Done, reloading. Equipped: 2");
        expect(readLog()).toContain("Team gear: 2 item(s) put on, 0 taken off; reloading.");
        expect(isReloading()).toBe(true);
        expect(readHolder()).toBeNull();
    });

    it("hands a piece on under the id it got when the first girl let go of it", async () => {
        const best = armory.addToStock({ slot: 1, sum: 300, name: "Best" });
        armory.putOn(LEADER, { slot: 1, sum: 200, name: "Good" });
        armory.putOn(SECOND, { slot: 1, sum: 100, name: "Weak" });
        await showPlan();
        applyButton().trigger("click");
        await pass(2 * EQUIP_PAUSE_MS);
        // 501 to 503 are taken above, "Good" comes back as 504.
        expect(armory.moves()).toEqual([["equip", LEADER, best], ["equip", SECOND, 504]]);
        expect(armory.wornNames()).toEqual({ [`${LEADER}:1`]: "Best", [`${SECOND}:1`]: "Good" });
    });

    it("takes a piece off when two girls swap", async () => {
        armory.putOn(LEADER, { slot: 1, sum: 100, name: "Weak" });
        const strong = armory.putOn(SECOND, { slot: 1, sum: 300, name: "Strong" });
        await showPlan();
        applyButton().trigger("click");
        await pass(0);
        expect(armory.requests.at(-1)).toEqual({
            action: "girl_equipment_unequip", id_girl_armor_equipped: strong, sort_by: "rarity", sorting_order: "desc",
        });
        await pass(3 * EQUIP_PAUSE_MS);
        // "Strong" comes back as 503, goes on as 505 while "Weak" comes back as 504.
        expect(armory.moves()).toEqual([["unequip", strong], ["equip", LEADER, 503], ["equip", SECOND, 504]]);
        expect(armory.wornNames()).toEqual({ [`${LEADER}:1`]: "Strong", [`${SECOND}:1`]: "Weak" });
        expect(readLog()).toContain("Team gear: took slot 1 off 2. Second to hand it on.");
        expect(readLog()).toContain("Team gear: 2 item(s) put on, 1 taken off; reloading.");
    });

    it("takes a piece off a girl outside the team, and only what the team gets", async () => {
        const lent = armory.putOn(OUTSIDE, { slot: 1, sum: 300, name: "Lent" });
        armory.putOn(LEADER, { slot: 2, sum: 200, name: "Body" });
        armory.putOn(SECOND, { slot: 2, sum: 200, name: "Body" });
        armory.putOn(OUTSIDE, { slot: 2, sum: 100, name: "Hers" });
        await showPlan();
        applyButton().trigger("click");
        await pass(2 * EQUIP_PAUSE_MS);
        expect(armory.moves()).toEqual([["unequip", lent], ["equip", LEADER, 505]]);
        expect(armory.wornNames()).toEqual({
            [`${LEADER}:1`]: "Lent", [`${LEADER}:2`]: "Body", [`${SECOND}:2`]: "Body", [`${OUTSIDE}:2`]: "Hers",
        });
        expect(readLog()).toContain("Team gear: took slot 1 off Outsider to hand it on.");
    });

    it.each([
        ["refuses the second piece", { success: false }, "Second, slot 1: the game refused the item"],
        ["does not say what is worn now", { success: true }, "Second, slot 1: the game refused the item"],
    ])("stops when the game %s", async (_, answer, reason) => {
        armory.addToStock({ slot: 1, sum: 300, name: "Best" });
        armory.addToStock({ slot: 1, sum: 200, name: "Good" });
        armory.brokenMove = { nth: 2, answer };
        await showPlan();
        applyButton().trigger("click");
        await pass(60_000);
        expect(armory.moves()).toHaveLength(2);
        expect(status()).toBe("Stopped: the game refused an item. Equipped so far: 1/2");
        expect(readLog()).toContain(`Team gear: stopped after 1 item(s) put on, 0 taken off -- ${reason}.`);
        expect(isReloading()).toBe(false);
        expect(isLoopOn()).toBe(true);
    });

    it("stops when a piece does not come off", async () => {
        armory.putOn(OUTSIDE, { slot: 1, sum: 300, name: "Lent" });
        armory.brokenMove = { nth: 1, answer: { success: true, unequipped_armor: null } };
        await showPlan();
        applyButton().trigger("click");
        await pass(60_000);
        expect(armory.moves()).toHaveLength(1);
        expect(status()).toBe("Stopped: the game refused an item. Equipped so far: 0/1");
        expect(readLog()).toContain("slot 1: the game did not take the item off");
    });

    it("does nothing without the game's request function", async () => {
        armory.addToStock({ slot: 1, sum: 300, name: "Best" });
        await showPlan();
        (game.shared as { general: object }).general = {};
        applyButton().trigger("click");
        await pass(60_000);
        expect(status()).toBe("The game's request function is unavailable. Nothing was changed.");
        expect(isReloading()).toBe(false);
    });
});
