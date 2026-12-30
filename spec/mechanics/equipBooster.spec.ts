import { setAutoLoopKick } from "../../src/core/scheduler/autoLoopKick";
import { equipBooster } from "../../src/mechanics/equipBooster";
import { MockHelper } from "../testHelpers/MockHelpers";

const GINSENG = { id_item: "316", identifier: "B1", name: "Ginseng root", rarity: "legendary" };
const SANDALWOOD = { id_item: "700", identifier: "MB1", name: "Sandalwood perfume", rarity: "mythic" };

const setTemp = (name: string, value: unknown) => sessionStorage.setItem(`HHAuto_Temp_${name}`, JSON.stringify(value));
const readTemp = (name: string) => JSON.parse(sessionStorage.getItem(`HHAuto_Temp_${name}`) ?? "null");

type Answer = (onDone: (data: object) => void, onError: (error: Error) => void) => void;

/** Lets the game answer like this; the returned list gets each request and the address it came from. */
function answerWith(answer: Answer) {
    const requests: { params: object, from: string }[] = [];
    unsafeWindow.shared!.general = {
        hh_ajax: (params: object, onDone: (data: object) => void, onError: (error: Error) => void) => {
            requests.push({ params, from: window.location.pathname });
            answer(onDone, onError);
        },
    } as never;
    return requests;
}

const showErrorPopup = () => document.body.insertAdjacentHTML("beforeend", `<div id="simple_text_popup"></div>`);

describe("Equipping a booster", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const onKick = jest.fn();

    beforeEach(() => {
        jest.useFakeTimers();
        sessionStorage.clear();
        onKick.mockClear();
        setAutoLoopKick(onKick);
        MockHelper.mockHeroLevel(500);
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html", "a=1");
        setTemp("autoLoop", true);
        setTemp("haveBooster", { B1: 10, MB1: 10 });
        setTemp("boosterStatusLastUpdate", 1);
    });

    afterEach(async () => {
        setAutoLoopKick(() => {});
        // A scheduled tick that never ran would keep the next case from one.
        await jest.runOnlyPendingTimersAsync();
        jest.useRealTimers();
        sessionStorage.clear();
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("asks the game as if from the market", async () => {
        const requests = answerWith((onDone) => onDone({ success: true }));
        await expect(equipBooster(GINSENG)).resolves.toBe(true);

        expect(requests).toEqual([{ params: { action: "market_equip_booster", id_item: "316", type: "booster" }, from: "/shop.html" }]);
        expect(window.location.pathname + window.location.search).toBe("/home.html?a=1");
    });

    it("asks for nothing the player does not own", async () => {
        setTemp("haveBooster", { MB1: 10 });
        const requests = answerWith((onDone) => onDone({ success: true }));
        await expect(equipBooster(GINSENG)).resolves.toBe(false);
        expect(requests).toEqual([]);
    });

    it("stops the auto-loop until the answer and starts it again", async () => {
        let answer = () => {};
        answerWith((onDone) => { answer = () => onDone({ success: true }); });
        const equipping = equipBooster(GINSENG);
        await jest.advanceTimersByTimeAsync(5000);
        expect(readTemp("autoLoop")).toBe(false);
        expect(onKick).not.toHaveBeenCalled();

        answer();
        await expect(equipping).resolves.toBe(true);
        expect(readTemp("autoLoop")).toBe(true);
        await jest.advanceTimersByTimeAsync(800);
        expect(onKick).toHaveBeenCalledTimes(1);
    });

    describe.each<{ title: string, answer: Answer, afterMs: number }>([
        { title: "answers without success", answer: (onDone) => onDone({ success: false }), afterMs: 0 },
        { title: "reports an error", answer: (_onDone, onError) => onError(new Error("network")), afterMs: 0 },
        // Measured: a refusal reaches neither callback, the game only shows its popup.
        { title: "shows its error popup", answer: showErrorPopup, afterMs: 200 },
        { title: "never answers", answer: () => {}, afterMs: 15_000 },
    ])("when the game $title", ({ answer, afterMs }) => {
        it("fails, goes on and has the equipped boosters read anew", async () => {
            answerWith(answer);
            const equipping = equipBooster(SANDALWOOD);
            await jest.advanceTimersByTimeAsync(afterMs);

            await expect(equipping).resolves.toBe(false);
            expect(readTemp("autoLoop")).toBe(true);
            expect(readTemp("boosterStatusLastUpdate")).toBeNull();
        });

        // Three of them switch the player's Sandalwood setting off (#1874).
        it.each([
            { booster: SANDALWOOD, failures: 2 },
            { booster: GINSENG, failures: 1 },
        ])("counts $failures after one of Sandalwood and one of $booster.name", async ({ booster, failures }) => {
            setTemp("sandalwoodFailure", 1);
            answerWith(answer);
            const equipping = equipBooster(booster);
            await jest.advanceTimersByTimeAsync(afterMs);
            await equipping;
            expect(readTemp("sandalwoodFailure")).toBe(failures);
        });
    });

    it.each(["", "null", "undefined"])("counts from 0 when the stored count is \"%s\"", async (text) => {
        sessionStorage.setItem("HHAuto_Temp_sandalwoodFailure", text);
        answerWith((onDone) => onDone({ success: false }));
        await equipBooster(SANDALWOOD);
        expect(readTemp("sandalwoodFailure")).toBe(1);
    });
});
