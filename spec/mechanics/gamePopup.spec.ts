import { closeGamePopup, waitForPopupButton, waitForPopupClosed } from "../../src/mechanics/gamePopup";

describe("game popups", () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => {
        jest.useRealTimers();
        document.body.innerHTML = "";
    });

    describe("waitForPopupButton", () => {
        it("resolves with the button once it is enabled", async () => {
            document.body.innerHTML = `<div id="pay"><button disabled>OK</button></div>`;
            setTimeout(() => { $("#pay button").prop("disabled", false); }, 700);

            const waiting = waitForPopupButton("#pay button:not([disabled])", 1000);
            await jest.advanceTimersByTimeAsync(1000);

            expect((await waiting)?.text()).toBe("OK");
        });

        it("gives null when the button does not appear", async () => {
            const waiting = waitForPopupButton("#pay button", 1000);
            // 150 ms lead and 250 ms settle of the answer, then 1000 ms for the button.
            await jest.advanceTimersByTimeAsync(1400);

            expect(await waiting).toBeNull();
        });
    });

    describe("waitForPopupClosed", () => {
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        const savedRects = HTMLElement.prototype.getClientRects;
        beforeEach(() => {
            HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
                return (this.hidden ? [] : [{}]) as unknown as DOMRectList;
            };
            document.body.innerHTML = `<div id="pay"></div>`;
        });
        afterEach(() => { HTMLElement.prototype.getClientRects = savedRects; });

        it("a popup that is hidden but still in the page counts as closed", async () => {
            setTimeout(() => { document.getElementById("pay")!.hidden = true; }, 300);

            const waiting = waitForPopupClosed("#pay", 1000);
            await jest.advanceTimersByTimeAsync(300);

            expect(await waiting).toBe(true);
        });

        it("reports a popup that stays open", async () => {
            const waiting = waitForPopupClosed("#pay", 1000);
            await jest.advanceTimersByTimeAsync(1000);

            expect(await waiting).toBe(false);
        });
    });

    describe("closeGamePopup", () => {
        const escapes: string[] = [];
        const onKey = (event: KeyboardEvent) => { escapes.push(event.key); };

        beforeEach(() => {
            escapes.length = 0;
            document.addEventListener("keydown", onKey);
            document.body.innerHTML = `
                <div class="popup_wrapper" id="other"><close class="closable"></close></div>
                <div class="popup_wrapper" id="error">
                    <div class="popup"><div class="text">Refused</div></div>
                    <close class="closable"></close>
                </div>`;
        });
        afterEach(() => { document.removeEventListener("keydown", onKey); });

        const text = () => document.querySelector<HTMLElement>("#error .text")!;

        it("clicks the close element of its own popup only", async () => {
            const clicked: string[] = [];
            $("close").on("click", function () {
                const wrapper = $(this).closest(".popup_wrapper");
                clicked.push(wrapper.attr("id")!);
                wrapper.remove();
            });

            const closing = closeGamePopup("error popup", text(), 1000);
            await jest.advanceTimersByTimeAsync(0);

            expect(await closing).toBe(true);
            expect(clicked).toEqual(["error"]);
            expect(escapes).toEqual([]);
        });

        it("sends Escape when the click did not close it", async () => {
            const closeOnEscape = () => { $("#error").remove(); };
            document.addEventListener("keydown", closeOnEscape);

            const closing = closeGamePopup("error popup", text(), 1000);
            await jest.advanceTimersByTimeAsync(900);
            expect(escapes).toEqual([]);
            await jest.advanceTimersByTimeAsync(100);
            document.removeEventListener("keydown", closeOnEscape);

            expect(await closing).toBe(true);
            expect(escapes).toEqual(["Escape"]);
        });

        it("removes the whole wrapper when nothing closes it, and says so", async () => {
            const closing = closeGamePopup("error popup", text(), 1000);
            await jest.advanceTimersByTimeAsync(2000);

            expect(await closing).toBe(false);
            expect(document.getElementById("error")).toBeNull();
            expect(document.getElementById("other")).not.toBeNull();
        });
    });
});
