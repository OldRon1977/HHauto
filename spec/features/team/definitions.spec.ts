import "../../../src/config/HHStoredVars";
import { loadDefinitions } from "../../../src/features/team/definitions";

// The definitions of girls out of the harem list of the game, and which of
// them are kept so that the list is not read again.

const STORED = "HHAuto_Temp_girlDefinitions";

const listed = (id: number) => ({ id_girl: id, carac1: 10 + id, carac2: 20 + id, carac3: 30 + id });
const request = (page: number) => ({ action: "get_girls_list", page, "filters[shards][]": 100 });

describe("The definitions from the harem list", () => {
    let sent: Record<string, unknown>[];
    /** The answer to a page; undefined leaves the request without one. */
    let answerPage: (page: number) => object | undefined;
    let gameAjax: unknown;

    beforeEach(() => {
        jest.useFakeTimers();
        localStorage.clear();
        sent = [];
        gameAjax = unsafeWindow.shared!.general!.hh_ajax;
        unsafeWindow.shared!.general!.hh_ajax = (...args: unknown[]) => {
            const params = args[0] as Record<string, unknown>;
            sent.push(params);
            const answer = answerPage(params.page as number);
            if (answer) (args[1] as (data: object) => void)(answer);
        };
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        unsafeWindow.shared!.general!.hh_ajax = gameAjax as never;
    });

    /** The game's list: past its end the last page comes again. */
    const showList = (...pages: number[][]) => {
        answerPage = (page) => ({ girls_list: pages[Math.min(page, pages.length) - 1].map(listed) });
    };
    const store = (definitions: object) => localStorage.setItem(STORED, JSON.stringify(definitions));
    const readStored = () => JSON.parse(localStorage.getItem(STORED)!);
    const load = async (ids: number[], onPage?: (page: number) => void) => {
        const loading = loadDefinitions(ids, onPage);
        await jest.advanceTimersByTimeAsync(60_000);
        return Object.fromEntries(await loading);
    };

    it("asks nothing for girls it has kept, found or not", async () => {
        store({ 1: [11, 21, 31], 2: null });
        showList([1, 2]);

        expect(await load([1, 2])).toEqual({ 1: [11, 21, 31] });
        expect(sent).toEqual([]);
    });

    it("reads page by page up to the last missing girl and keeps every girl it saw", async () => {
        store({ 9: [1, 2, 3] });
        showList([1, 2], [3, 4], [5]);
        const pages: number[] = [];

        expect(await load([3, 9], (page) => pages.push(page))).toEqual({ 3: [13, 23, 33], 9: [1, 2, 3] });

        expect(sent).toEqual([request(1), request(2)]);
        expect(pages).toEqual([1, 2]);
        expect(readStored()).toEqual({
            1: [11, 21, 31], 2: [12, 22, 32], 3: [13, 23, 33], 4: [14, 24, 34], 9: [1, 2, 3],
        });
    });

    it("waits 300 ms between two pages", async () => {
        showList([1], [2]);
        const loading = loadDefinitions([2]);

        await jest.advanceTimersByTimeAsync(299);
        expect(sent).toHaveLength(1);
        await jest.advanceTimersByTimeAsync(1);
        expect(sent).toHaveLength(2);

        await jest.advanceTimersByTimeAsync(300);
        await loading;
    });

    it("notes a girl the complete list does not carry and does not search for her again", async () => {
        showList([1], [2]);

        expect(await load([7])).toEqual({});
        // Two pages without a new girl in a row are the end of the list.
        expect(sent).toEqual([request(1), request(2), request(3), request(4)]);
        expect(readStored()).toEqual({ 1: [11, 21, 31], 2: [12, 22, 32], 7: null });

        await load([7]);
        expect(sent).toHaveLength(4);
    });

    it("reads on after a single page without a new girl", async () => {
        showList([1], [1], [2]);

        expect(await load([2])).toEqual({ 2: [12, 22, 32] });
    });

    it("counts an answer without a list as an empty page", async () => {
        answerPage = () => ({ success: true });

        await load([7]);

        expect(sent).toHaveLength(2);
        expect(readStored()).toEqual({ 7: null });
    });

    it.each<[string, () => undefined]>([
        ["does not answer", () => undefined],
        ["throws", () => { throw new Error("no connection"); }],
    ])("keeps what it saw when the game %s, and searches again next time", async (_name, fail) => {
        answerPage = (page) => page === 1 ? { girls_list: [listed(1)] } : fail();

        expect(await load([1, 7])).toEqual({ 1: [11, 21, 31] });
        expect(sent).toHaveLength(2);
        expect(readStored()).toEqual({ 1: [11, 21, 31] });

        showList([7]);
        expect(await load([7])).toEqual({ 7: [17, 27, 37] });
    });

    it("gives up a page after 15 seconds", async () => {
        answerPage = () => undefined;
        let isDone = false;
        const loading = loadDefinitions([7]).then(() => { isDone = true; });

        await jest.advanceTimersByTimeAsync(14_999);
        expect(isDone).toBe(false);
        await jest.advanceTimersByTimeAsync(1);
        expect(isDone).toBe(true);
        await loading;
    });

    it("stops after 150 pages without noting the girl as not found", async () => {
        answerPage = (page) => ({ girls_list: [listed(1000 + page)] });

        await load([7]);

        expect(sent).toHaveLength(150);
        expect(readStored()).not.toHaveProperty("7");
    });

    it.each(["", "null", "{broken"])("starts anew when the stored text is '%s'", async (text) => {
        localStorage.setItem(STORED, text);
        showList([1]);

        expect(await load([1])).toEqual({ 1: [11, 21, 31] });
        expect(readStored()).toEqual({ 1: [11, 21, 31] });
    });
});
