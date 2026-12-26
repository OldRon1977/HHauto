import { readBoard, readHexTypeClasses, readRelicCards } from "../../src/game/labyrinthPage";

afterEach(() => {
    document.body.innerHTML = "";
});

describe("readHexTypeClasses", () => {
    it("reads the type and completed-hex from the class list", () => {
        expect(readHexTypeClasses('hex-type opponent_easy  upcoming-hex')).toEqual({ type: 'opponent_easy', done: false });
        expect(readHexTypeClasses('hex-type opponent_hard completed-hex upcoming-hex')).toEqual({ type: 'opponent_hard', done: true });
        expect(readHexTypeClasses('hex-type hero completed-hex ')).toEqual({ type: 'hero', done: true });
        expect(readHexTypeClasses('')).toEqual({ type: '', done: false });
    });
});

describe("readBoard", () => {
    // A board in the shape labyrinth.html renders it: one .floor-container,
    // rows by `key`, the type in the class list of .hex-type, completed-hex on
    // walked and skipped hexes, .clickable-hex and the power on the next step.
    const hex = (id: number, type: string, opts: { done?: boolean; power?: number } = {}) =>
        `<div id="hex_${id}" class="hex-container">`
        + (opts.power ? `<div class="clickable-hex" rel="labyrinth_hex_enter" hex_id="${id}" hex_type="${type}"></div>` : '')
        + `<img class="hex-type ${type} ${opts.done ? 'completed-hex' : ''} ${opts.power || type === 'hero' ? '' : 'upcoming-hex'}" hex_id="${id}">`
        + (opts.power ? `<div class="opponent-power"><div class="opponent-power-text" data-power="${opts.power}"></div></div>` : '')
        + '</div>';
    const row = (key: number, hexes: string) => `<div id="row_${key}" key="${key}" class="row-hex-container">${hexes}</div>`;

    it("reads the board start row first", () => {
        // Rendered boss first, as the floor is drawn top-down.
        document.body.innerHTML = '<div class="floor-container" floor_number="1">'
            + row(4, hex(1, 'opponent_boss'))
            + row(3, hex(1, 'opponent_easy') + hex(2, 'treasure') + hex(3, 'opponent_hard'))
            + row(2, hex(1, 'opponent_easy', { power: 500 }) + hex(2, 'opponent_easy', { power: 400 }))
            + row(1, hex(1, 'hero'))
            + '</div>';
        const board = readBoard();
        expect(board.map((r) => r.map((h) => h.type))).toEqual([
            ['hero'], ['opponent_easy', 'opponent_easy'], ['opponent_easy', 'treasure', 'opponent_hard'], ['opponent_boss']]);
        expect(board[1][1]).toEqual({ row: 2, id: 2, type: 'opponent_easy', done: false, selectable: true, power: 400 });
    });
});

describe("readRelicCards", () => {
    const read = (...cards: string[]) => {
        document.body.innerHTML = `<div id="labyrinth_reward_popup"><div id="reward_holder">${cards.join("")}</div></div>`;
        return readRelicCards().map(({ rarity, isGirl, element }) => ({ rarity, isGirl, element }));
    };
    const card = (classes: string, content = "") => `<div class="relic-container ${classes}">${content}</div>`;
    const icon = (child: string) => `<div class="team-relic-icon">${child}</div>`;

    it("reads the rarity from 1 to 5", () => {
        const cards = ["common", "rare", "epic", "legendary", "mythic"].map((name) => card(`${name}-relic`));
        expect(read(...cards).map((relic) => relic.rarity)).toEqual([1, 2, 3, 4, 5]);
    });

    it("reads a relic for one girl", () => {
        expect(read(card("rare-relic large-card"))).toEqual([{ rarity: 2, isGirl: true, element: "" }]);
    });

    it("reads the element of a team relic", () => {
        expect(read(card("epic-relic", icon(`<div class="toto_element_relic_icn"></div>`))))
            .toEqual([{ rarity: 3, isGirl: false, element: "toto" }]);
    });

    it("reads no element without an icon or its class", () => {
        expect(read(card("common-relic", icon("")), card("common-relic", icon("<div></div>"))).map((relic) => relic.element))
            .toEqual(["", ""]);
    });
});
