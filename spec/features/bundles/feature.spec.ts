import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const TIMER = "nextFreeBundlesCollectTime";

// The collector remembers when its walk started, so each test loads the feature anew.
function loadPage() {
    jest.resetModules();
    const { bundles } = require("../../../src/features/bundles/feature") as typeof import("../../../src/features/bundles/feature");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    return { run: () => bundles.block.execute(), bundles, ...timers };
}

/**
 * The shop popup of the game.
 *
 *  - The tab bar carries nine tabs. `Step-Up Offers` (`.stepup_offers`) is
 *    one of them and its ladder's first rung is a claimable free reward.
 *  - Under that tab the free button is `purple_button_L`, not
 *    `blue_button_L` as under special_offers and period_deal. Both carry
 *    `free-buy-button-shop`.
 *
 * jsdom does not swap `.content-container`s when a tab is clicked, so every
 * tab's content sits in the DOM at once. That is fine for what these tests
 * check -- which buttons the queries reach.
 */
const STEPUP_TAB = `
  <div class="stepup_offers switch-tab" type="stepup_offers"></div>`;
const SPECIAL_TAB = `
  <div class="special_offers switch-tab" type="special_offers"></div>`;

const STEPUP_CONTENT = `
  <div class="content-container stepup_offers">
    <div class="bundle-container hh-scroll"><div class="bundle">
      <div class="stepup-wrapper"><div class="stepup-container"><div class="stepup-row">
        <div class="bundle-offer-container default-bg"><div class="bundle-offer-price">
          <button id="free-reward" class="free-buy-button-shop purple_button_L claim-first-purchase-gift"
                  price="0.00" product="70678">Claim</button>
        </div></div>
        <div class="bundle-offer-container default-bg"><div class="bundle-offer-price">
          <button id="free-reward" class="free-buy-button-shop purple_button_L claim-first-purchase-gift"
                  price="0.00" product="70723" disabled>Claim</button>
        </div></div>
        <div class="bundle-offer-container default-bg"><div class="bundle-offer-price">
          <button class="paid-buy-button-shop orange_button_L" price="9.99" product="70693">9.99 &euro;</button>
        </div></div>
      </div></div></div>
    </div></div>
  </div>`;

const SPECIAL_CONTENT = `
  <div class="content-container special_offers">
    <div class="bundle-container hh-scroll"><div class="bundle">
      <div class="bundle-offer-container single-row"><div class="bundle-offer-price">
        <button class="free-buy-button-shop blue_button_L" price="0.00" product="71788">Claim Reward</button>
      </div></div>
    </div></div>
  </div>`;

const PLUS = `<header><div class="currency"><div class="reversed_tooltip">+</div></div></header>`;

function popupOnly(tabs: string, content: string): string {
    return `
      <div id="common-popups"><div class="payments-wrapper">
        <div class="payment-tabs">${tabs}</div>
        ${content}
      </div><div class="close_cross"></div></div>`;
}

function shopPopup(tabs: string, content: string): string {
    return PLUS + popupOnly(`
          <div class="starter_offers switch-tab" type="starter_offers"></div>
          ${tabs}
          <div class="period_deal switch-tab" type="period_deal"></div>
          <div class="monthly_card switch-tab" type="monthly_card"></div>`, content);
}

/** A visible tab content with one countdown per text. */
function countdowns(...texts: string[]): string {
    return `<div id="popup-payment-container"><div class="content-container">${texts
        .map((text) => `<div class="shop-timer"><span rel="expires">${text}</span></div>`).join("")}</div></div>`;
}

function showHome(body: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    MockHelper.mockPage("home", body);
}

function countClicks(selector: string) {
    const clicked = jest.fn();
    document.querySelector(selector)!.addEventListener("click", clicked);
    return clicked;
}

describe("bundles", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
            return (this.closest(`[style*="display: none"]`) ? [] : [{}]) as unknown as DOMRectList;
        };
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem("HHAuto_Setting_autoFreeBundlesCollect", "true");
    });

    afterEach(() => {
        jest.runOnlyPendingTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("which free claims it reaches", () => {
        it("claims the step-up rung, whose button is purple and not blue", async () => {
            showHome(shopPopup(STEPUP_TAB, STEPUP_CONTENT));
            const claimed = countClicks(`button[product="70678"]`);

            loadPage().run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(claimed).toHaveBeenCalled();
        });

        it("clicks the step-up tab", async () => {
            // No free claim anywhere, so the tab walk runs to the end instead of
            // stopping at the first tab that yields one.
            showHome(shopPopup(STEPUP_TAB, ""));
            const opened = countClicks(".payment-tabs .stepup_offers");

            loadPage().run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(opened).toHaveBeenCalled();
        });

        it("leaves the already-claimed rung and the paid button alone", async () => {
            showHome(shopPopup(STEPUP_TAB, STEPUP_CONTENT));
            const disabled = countClicks(`button[product="70723"]`);
            const paid = countClicks(`button[product="70693"]`);

            loadPage().run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(disabled).not.toHaveBeenCalled();
            expect(paid).not.toHaveBeenCalled();
        });

        it("still reaches the blue free claim under special offers", async () => {
            showHome(shopPopup(SPECIAL_TAB, SPECIAL_CONTENT));
            const claimed = countClicks(`button[product="71788"]`);

            loadPage().run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(claimed).toHaveBeenCalled();
        });
    });

    // The pipeline can ask again within seconds, while a walk is still running.
    describe("one walk at a time", () => {
        it("does not press the popup button again while a walk is running", async () => {
            showHome(shopPopup(STEPUP_TAB, STEPUP_CONTENT));
            const opened = countClicks("header .currency .reversed_tooltip");
            const { run } = loadPage();

            run();
            run();
            run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(opened).toHaveBeenCalledTimes(1);
        });

        it("lets the next walk start once the previous one has finished", async () => {
            showHome(shopPopup(STEPUP_TAB, ""));
            const opened = countClicks("header .currency .reversed_tooltip");
            const { run } = loadPage();

            run();
            await jest.advanceTimersByTimeAsync(2000);
            run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(opened).toHaveBeenCalledTimes(2);
        });

        it("starts again once an unfinished walk has aged out", async () => {
            showHome(shopPopup(STEPUP_TAB, STEPUP_CONTENT));
            const opened = countClicks("header .currency .reversed_tooltip");
            const { run } = loadPage();

            // The claim button stays, so the walk never reaches its finish path.
            run();
            await jest.advanceTimersByTimeAsync(2000);
            run();
            expect(opened).toHaveBeenCalledTimes(1);
            await jest.advanceTimersByTimeAsync(61_000);
            run();

            expect(opened).toHaveBeenCalledTimes(2);
        });
    });

    describe("the popup", () => {
        it("is waited for when it opens late, instead of closing it unseen (#1915)", async () => {
            showHome(PLUS);
            const claimed = jest.fn();
            $("header .currency .reversed_tooltip").on("click", () => {
                setTimeout(() => {
                    $("body").append(popupOnly(SPECIAL_TAB, SPECIAL_CONTENT));
                    document.querySelector(`button[product="71788"]`)!.addEventListener("click", claimed);
                }, 3200);
            });

            loadPage().run();
            await jest.advanceTimersByTimeAsync(5000);

            expect(claimed).toHaveBeenCalled();
        });

        it("is closed with its close element once the walk is over (#1915)", async () => {
            // The close button is <close class="closable">; a click on
            // .close_cross leaves the shop open.
            showHome(shopPopup(SPECIAL_TAB, ""));
            $("#common-popups .payments-wrapper").append(`<close class="closable"></close>`);
            const closed = countClicks("#common-popups close.closable");

            loadPage().run();
            await jest.advanceTimersByTimeAsync(5000);

            expect(closed).toHaveBeenCalled();
        });

        it("does not keep the loop off when a click handler of the game fails", async () => {
            showHome(shopPopup(STEPUP_TAB, ""));
            $(".close_cross").on("click", () => { throw new Error("game"); });
            const opened = countClicks("header .currency .reversed_tooltip");
            const { run, getSecondsLeft } = loadPage();

            run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(sessionStorage.getItem("HHAuto_Temp_autoLoop")).toBe("true");
            // An hour, less the up to 2 s since the walk ended.
            expect(getSecondsLeft("nextFreeBundlesCollectTime")).toBeGreaterThanOrEqual(3598);
            expect(getSecondsLeft("nextFreeBundlesCollectTime")).toBeLessThanOrEqual(3600);
            run();
            expect(opened).toHaveBeenCalledTimes(2);
        });

        it("gives one claim per pass, closes the reward and starts over", async () => {
            const reward = `<div id="rewards_popup" style="display: none;"><button class="blue_button_L">OK</button></div>`;
            showHome(PLUS + popupOnly(SPECIAL_TAB, `<div class="content-container"><div class="bundle"><div class="bundle-offer-price">
                <button class="free-buy-button-shop" price="0.00" product="1">Claim</button>
                <button class="free-buy-button-shop" price="0.00" product="2">Claim</button>
            </div></div></div>`) + reward);
            const clicked: string[] = [];
            const note = (name: string) => clicked.push(`${name} ${Date.now() - NOW}`);
            $(".payment-tabs .special_offers").on("click", () => note("tab"));
            $(".free-buy-button-shop").on("click", function () {
                note(`claim ${$(this).attr("product")}`);
                $(this).prop("disabled", true);
                $("#rewards_popup").removeAttr("style");
            });
            $("#rewards_popup button").on("click", () => {
                note("ok");
                $("#rewards_popup").attr("style", "display: none;");
            });
            const { run, getSecondsLeft } = loadPage();

            run();
            // Look at 400, claim at once; OK 500 and the next pass 1500 after it.
            await jest.advanceTimersByTimeAsync(3400);

            expect(clicked).toEqual([
                "tab 400", "claim 1 400", "ok 900",
                "tab 1900", "claim 2 1900", "ok 2400",
                "tab 3400",
            ]);
            // No countdown on the page: 6 h and 60 s, and 3600 s on top.
            expect(getSecondsLeft(TIMER)).toBe(25260);
        });

        it("clicks through the sub tabs from the second one on", async () => {
            const subTabs = [0, 1, 2].map((i) => `<div class="card-container" period_deal="sub${i}"></div>`).join("");
            showHome(PLUS + popupOnly(SPECIAL_TAB,
                `<div class="content-container"><div class="subtabs-container">${subTabs}</div></div>`));
            const clicked: string[] = [];
            $(".card-container").on("click", function () { clicked.push($(this).attr("period_deal")!); });

            loadPage().run();
            await jest.advanceTimersByTimeAsync(2000);

            expect(clicked).toEqual(["sub1", "sub2"]);
        });
    });

    describe("the timer", () => {
        it("tries again in 4 to 6 hours without a button for the popup", () => {
            showHome("");
            const { run, getSecondsLeft } = loadPage();
            run();
            expect(getSecondsLeft(TIMER)).toBe(14400);
        });

        it("waits an hour when the popup has no tabs", async () => {
            showHome(PLUS);
            const { run, getSecondsLeft } = loadPage();
            run();
            // 15 s for the tabs and 400 ms on top.
            await jest.advanceTimersByTimeAsync(15_400);
            expect(getSecondsLeft(TIMER)).toBe(3600);
        });

        it("follows the shortest visible countdown", async () => {
            showHome(PLUS + popupOnly(SPECIAL_TAB, countdowns("Expires in 5h 0m", "Expires in 2h 30m")
                + `<div style="display: none;">${countdowns("Expires in 1h 0m")}</div>`));
            // The hidden countdown is shorter and must not count.
            const { run, getSecondsLeft } = loadPage();
            run();
            await jest.advanceTimersByTimeAsync(400);
            // 9000 and 3600 s on top.
            expect(getSecondsLeft(TIMER)).toBe(12600);
        });

        it("caps a countdown of a day or more", async () => {
            showHome(PLUS + popupOnly(SPECIAL_TAB, countdowns("Expires in 1d 0h")));
            const { run, getSecondsLeft } = loadPage();
            run();
            await jest.advanceTimersByTimeAsync(400);
            // 6 h and 60 s, and 3600 s on top.
            expect(getSecondsLeft(TIMER)).toBe(25260);
        });
    });

    it("goes to the home page first", () => {
        MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
        MockHelper.mockPage("shop", PLUS);
        const opened = countClicks("header .currency .reversed_tooltip");
        const { run, getTimer } = loadPage();
        run();
        expect(sessionStorage.getItem("HHAuto_Temp_autoLoop")).toBe("false");
        expect(opened).not.toHaveBeenCalled();
        expect(getTimer(TIMER)).toBe(-1);
    });

    describe("the manifest", () => {
        it("answers nothing, so the pipeline takes the block for busy", () => {
            showHome("");
            expect(loadPage().bundles.block.execute()).toBeUndefined();
        });

        it("shows its timer row only once there is a timer", () => {
            const { bundles, setTimer } = loadPage();
            expect(bundles.timerRow.isShown()).toBe(false);
            setTimer(TIMER, 600);
            expect(bundles.timerRow.isShown()).toBe(true);
        });
    });
});
