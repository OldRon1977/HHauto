import {
    AdsService,
    captureOpenedWindow,
    findAdButtons,
    findConfirmButton,
    findVisibleAdButtons,
    isElementDisplayed,
} from "../../src/Service/AdsService";
import { WindowOpener } from "../../src/game/windowOpener";
import { HHStoredVarPrefixKey } from "../../src/config/HHStoredVars";
import { SK } from "../../src/config/StorageKeys";
import { setStoredValue } from "../../src/core/storage/storage";
import { clearTimer, checkTimer } from "../../src/core/timers/timers";
import { safeReload } from "../../src/game/PageNavigationService";

// The page must be reloaded after a claimed reward (the game only renders the
// next ad after a reload); mock navigation so tests never touch location.
jest.mock("../../src/game/PageNavigationService", () => ({
    safeReload: jest.fn(),
    gotoPage: jest.fn(),
    safeNavigateHref: jest.fn(),
}));
const safeReloadMock = safeReload as jest.Mock;

// Home-page reward ads in the game's markup: cross-promo buttons whose onclick
// calls the game's redirect helper, and the confirm button that shows up after
// an ad tab is closed, marked with confirm_blue_button (its text is localized).
const HOME_AD_TILES = `
<div id="home_ads_root">
  <button class="blue_text_button small" onclick="shared.hh_crosspromo.redirectToCrosspromo(11, 'https://ad.example/1', 1, 1)">Try it now</button>
  <button class="blue_text_button small" onclick="shared.hh_crosspromo.redirectToCrosspromo(12, 'https://ad.example/2', 1, 1)">Try it now</button>
  <button class="blue_text_button small" onclick="shared.hh_crosspromo.redirectToCrosspromo(13, 'https://ad.example/3', 1, 1)">Try it now</button>
</div>
<button class="blue_button_L" close_callback="" confirm_blue_button="">OK</button>`;

describe("captureOpenedWindow (window.open wrapper)", () => {
    it("captures the handle the wrapped open returns and restores the original", async () => {
        const fakeWin = {} as Window;
        const originalOpen = jest.fn(() => fakeWin);
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };

        const handle = await captureOpenedWindow(opener, () => { opener.open("http://ad.example"); });

        expect(handle).toBe(fakeWin);
        expect(originalOpen).toHaveBeenCalledWith("http://ad.example");
        // Restored: the property is the exact original function again.
        expect(opener.open).toBe(originalOpen);
    });

    it("captures a handle from an open that happens AFTER the click returns", async () => {
        // The game's redirect fires a tracking request first and opens the ad
        // tab asynchronously; the wrapper must stay armed past the click.
        const fakeWin = {} as Window;
        const originalOpen = jest.fn(() => fakeWin);
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };

        const p = captureOpenedWindow(opener, () => {
            setTimeout(() => { opener.open("http://ad.example"); }, 500);
        }, 3000, 50);
        const handle = await p;

        expect(handle).toBe(fakeWin);
        expect(opener.open).toBe(originalOpen);
    });

    it("returns null when nothing opens within the timeout (popup blocker)", async () => {
        const opener: WindowOpener = { open: jest.fn(() => null) as unknown as WindowOpener["open"] };
        const handle = await captureOpenedWindow(opener, () => { /* no open call */ }, 200, 50);
        expect(handle).toBeNull();
    });

    it("restores the original open even when the click throws", async () => {
        const originalOpen = jest.fn(() => ({} as Window));
        const opener: WindowOpener = { open: originalOpen as unknown as WindowOpener["open"] };
        await expect(captureOpenedWindow(opener, () => { throw new Error("boom"); })).rejects.toThrow("boom");
        expect(opener.open).toBe(originalOpen);
    });
});

describe("isElementDisplayed / visible confirm detection", () => {
    afterEach(() => { document.body.innerHTML = ""; });

    it("skips a hidden confirm template and returns the visible one", () => {
        document.body.innerHTML =
            `<div style="display:none"><button confirm_blue_button="" id="hidden">OK</button></div>`
            + `<button confirm_blue_button="" id="shown">OK</button>`;
        expect(isElementDisplayed(document.getElementById("hidden")!)).toBe(false);
        expect(isElementDisplayed(document.getElementById("shown")!)).toBe(true);
        expect(findConfirmButton()?.id).toBe("shown");
    });

    it("returns null when only hidden confirm buttons exist", () => {
        document.body.innerHTML =
            `<div style="display:none"><button confirm_blue_button="">OK</button></div>`;
        expect(findConfirmButton()).toBeNull();
    });
});

describe("ad DOM scan (home ad tiles)", () => {
    beforeEach(() => {
        document.body.innerHTML = HOME_AD_TILES;
    });
    afterEach(() => {
        document.body.innerHTML = "";
    });

    it("finds every 'Try it now' cross-promo button", () => {
        const buttons = findAdButtons();
        // Three cross-promo ad buttons and one confirm button.
        expect(buttons.length).toBe(3);
        buttons.forEach(b => expect(b.getAttribute("onclick")).toContain("redirectToCrosspromo"));
    });

    it("does not treat the confirm (OK) button as an ad button", () => {
        const confirm = findConfirmButton();
        expect(confirm).not.toBeNull();
        expect(confirm!.hasAttribute("confirm_blue_button")).toBe(true);
        // The OK button has no redirectToCrosspromo onclick, so it is not an ad.
        expect(findAdButtons()).not.toContain(confirm);
    });

    it("skips ad buttons inside a closed sliding popup", () => {
        // The game keeps its cross-promo popup markup in the DOM and only
        // hides it, so a closed popup's "Try it now" is still a selector
        // match -- and it sits before the home tiles here.
        document.body.insertAdjacentHTML("afterbegin",
            `<div id="sliding-popups" style="display: none">`
            + `<div id="crosspromo_show_ad"><button id="hiddenAd" class="blue_text_button small" `
            + `onclick="shared.hh_crosspromo.redirectToCrosspromo(14, 'https://ad.example/hidden', 1, 1)">`
            + `Try it now</button></div></div>`);

        expect(findAdButtons().length).toBe(4);
        const visible = findVisibleAdButtons();
        expect(visible.length).toBe(3);
        expect(visible.map(b => b.id)).not.toContain("hiddenAd");
    });

    it("returns null for the confirm button when none is present", () => {
        document.body.innerHTML = `<button onclick="shared.hh_crosspromo.redirectToCrosspromo(1,'x',1,1)">Try it now</button>`;
        expect(findConfirmButton()).toBeNull();
    });
});

describe("AdsService.hasAdWork (pipeline precondition)", () => {
    afterEach(() => {
        document.body.innerHTML = "";
        AdsService.lastAdClickAt = 0;
    });

    it("is false on a page without ads, so the block takes no slot", () => {
        expect(AdsService.hasAdWork()).toBe(false);
    });

    it("is true while a visible ad button is on the page", () => {
        document.body.innerHTML = `<button onclick="shared.hh_crosspromo.redirectToCrosspromo(46,'x',1,1)">Try it now</button>`;
        expect(AdsService.hasAdWork()).toBe(true);
    });

    it("ignores an ad button that only a closed popup carries", () => {
        document.body.innerHTML = `<div style="display: none">`
            + `<button onclick="shared.hh_crosspromo.redirectToCrosspromo(46,'x',1,1)">Try it now</button></div>`;
        expect(AdsService.hasAdWork()).toBe(false);
    });

    it("is true for our own pending reward confirm, and false for a stray one", () => {
        document.body.innerHTML = `<button confirm_blue_button="">OK</button>`;
        expect(AdsService.hasAdWork()).toBe(false); // no ad click of ours
        AdsService.lastAdClickAt = Date.now();
        expect(AdsService.hasAdWork()).toBe(true);
    });
});

describe("AdsService.runAdCycle", () => {
    let savedOpen: typeof window.open;

    // Simulates the game's cross-promo redirect helper referenced by the ad
    // buttons' inline onclick: it opens the ad tab via the (wrapped) window.open.
    function installCrossPromo() {
        (globalThis as unknown as { shared: unknown }).shared = {
            hh_crosspromo: {
                redirectToCrosspromo: (_id: number, url: string) =>
                    (unsafeWindow as unknown as { open: (u: string) => Window | null }).open(url),
            },
        };
    }
    function adButtonHtml(id = 52, extraId = "tryBtn"): string {
        return `<button id="${extraId}" class="blue_text_button small" `
            + `onclick="shared.hh_crosspromo.redirectToCrosspromo(${id}, 'http://ad.example', 1, 1)">Try it now</button>`;
    }

    beforeEach(() => {
        clearTimer("nextAdsTime");
        document.body.innerHTML = "";
        AdsService.lastAdClickAt = 0;
        safeReloadMock.mockClear();
        savedOpen = (unsafeWindow as unknown as { open: typeof window.open }).open;
        installCrossPromo();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "false");
    });
    afterEach(() => {
        (unsafeWindow as unknown as { open: typeof window.open }).open = savedOpen;
        clearTimer("nextAdsTime");
        jest.useRealTimers();
    });

    it("does nothing and arms no timer when the master switch is off", async () => {
        document.body.innerHTML = adButtonHtml();
        const acted = await AdsService.runAdCycle();
        expect(acted).toBe(false);
        expect(checkTimer("nextAdsTime")).toBe(true); // no cooldown armed
    });

    it("arms an idle cooldown but does not act when no ad is present", async () => {
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        const acted = await AdsService.runAdCycle();
        expect(acted).toBe(false);
        expect(checkTimer("nextAdsTime")).toBe(false); // cooldown armed -> no tight loop
    });

    it("confirms a pending reward (OK) left over from a recent ad click", async () => {
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = `<button confirm_blue_button="">OK</button>`;
        // An ad was clicked moments ago -- the visible OK is our reward confirm.
        AdsService.lastAdClickAt = Date.now();
        const clickSpy = jest.fn();
        (document.querySelector("button[confirm_blue_button]") as HTMLElement).addEventListener("click", clickSpy);

        const acted = await AdsService.runAdCycle();
        expect(acted).toBe(true);
        expect(clickSpy).toHaveBeenCalled();
        expect(checkTimer("nextAdsTime")).toBe(false);
        // The next ad only renders after a reload.
        expect(safeReloadMock).toHaveBeenCalledTimes(1);
    });

    it("does NOT auto-confirm a stray OK dialog without a recent ad click", async () => {
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        // A generic confirm popup is open, but no ad was clicked recently --
        // this OK belongs to some other dialog and must not be pressed.
        document.body.innerHTML = `<button confirm_blue_button="">OK</button>`;
        const clickSpy = jest.fn();
        (document.querySelector("button[confirm_blue_button]") as HTMLElement).addEventListener("click", clickSpy);

        const acted = await AdsService.runAdCycle();
        expect(clickSpy).not.toHaveBeenCalled();
        expect(acted).toBe(false); // falls through to "no new reward ad"
    });

    it("clicks the visible tile, not a hidden popup's ad button that precedes it", async () => {
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        // The closed sliding popup's button comes first in document order.
        document.body.innerHTML =
            `<div id="sliding-popups" style="display: none">${adButtonHtml(46, "hiddenAd")}</div>`
            + adButtonHtml(52, "visibleAd");
        let clickedId = "";
        document.body.addEventListener("click", (e) => {
            const btn = (e.target as HTMLElement).closest("button[onclick]") as HTMLElement | null;
            if (btn) clickedId = btn.id;
        });
        (unsafeWindow as unknown as { open: jest.Mock }).open = jest.fn(() => ({ close: jest.fn() } as unknown as Window));

        const p = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(6000);
        await jest.advanceTimersByTimeAsync(61000);
        await p;

        expect(clickedId).toBe("visibleAd");
    });

    it("backs off (no retry) when neither a tab handle nor a confirm appears (popup blocker)", async () => {
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = adButtonHtml();
        // The redirect opens nothing -> no handle; no OK ever shows up either.
        (unsafeWindow as unknown as { open: jest.Mock }).open = jest.fn(() => null);
        const p = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(9000);  // 8s handle-capture window
        await jest.advanceTimersByTimeAsync(61000); // 60s confirm wait times out
        const acted = await p;
        expect(acted).toBe(false);
        expect(checkTimer("nextAdsTime")).toBe(false); // long cooldown armed
    });

    it("still confirms the reward when the tab opened through a path the wrapper cannot see", async () => {
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = adButtonHtml();
        // No handle captured, but the game credits the reward and shows OK.
        (unsafeWindow as unknown as { open: jest.Mock }).open = jest.fn(() => null);
        const confirmClick = jest.fn();
        document.body.addEventListener("click", (e) => {
            if ((e.target as HTMLElement).id === "okBtn") confirmClick();
        });
        setTimeout(() => {
            document.body.insertAdjacentHTML("beforeend", `<button id="okBtn" confirm_blue_button="">OK</button>`);
        }, 12000); // appears after the handle window, during the confirm wait

        const p = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(9000);  // handle window expires
        await jest.advanceTimersByTimeAsync(5000);  // OK appears + poll tick
        const acted = await p;

        expect(acted).toBe(true);
        expect(confirmClick).toHaveBeenCalled();
    });

    it("clicks an ad, closes the tab, then confirms the reward (OK)", async () => {
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = adButtonHtml();

        const closeSpy = jest.fn(() => {
            // The game reveals the OK confirm button after the ad tab closes.
            document.body.insertAdjacentHTML("beforeend", `<button id="okBtn" confirm_blue_button="">OK</button>`);
        });
        const fakeWin = { close: closeSpy } as unknown as Window;
        (unsafeWindow as unknown as { open: jest.Mock }).open = jest.fn(() => fakeWin);
        const confirmClick = jest.fn();
        document.body.addEventListener("click", (e) => {
            if ((e.target as HTMLElement).id === "okBtn") confirmClick();
        });

        const p = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(6000); // past the 3-5s close delay
        await jest.advanceTimersByTimeAsync(1000); // past a confirm poll tick
        const acted = await p;

        expect(acted).toBe(true);
        expect(closeSpy).toHaveBeenCalled();
        expect(confirmClick).toHaveBeenCalled();
        expect(checkTimer("nextAdsTime")).toBe(false); // success cooldown armed
        // Claimed -> reload so the game renders the next ad.
        expect(safeReloadMock).toHaveBeenCalledTimes(1);
    });

    it("does not reload when no reward was confirmed", async () => {
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = adButtonHtml();
        // Tab opens and closes, but the OK never shows up.
        const fakeWin = { close: jest.fn() } as unknown as Window;
        (unsafeWindow as unknown as { open: jest.Mock }).open = jest.fn(() => fakeWin);

        const p = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(6000);  // close delay
        await jest.advanceTimersByTimeAsync(61000); // confirm wait times out
        await p;

        expect(safeReloadMock).not.toHaveBeenCalled();
    });

    it("clicks a visible ad button even when the same ad was clicked before (no own cooldown)", async () => {
        // Maintainer decision: a visible button is always clickable -- the
        // game removes used buttons itself. No re-click bookkeeping.
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = adButtonHtml(52, "a");
        AdsService.lastAdClickAt = Date.now() - 20 * 60 * 1000; // clicked long ago

        const closeSpy = jest.fn(() => {
            document.body.insertAdjacentHTML("beforeend", `<button id="okBtn" confirm_blue_button="">OK</button>`);
        });
        const fakeWin = { close: closeSpy } as unknown as Window;
        (unsafeWindow as unknown as { open: jest.Mock }).open = jest.fn(() => fakeWin);

        const p = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(6000);
        await jest.advanceTimersByTimeAsync(1000);
        const acted = await p;

        expect(acted).toBe(true);
        expect(closeSpy).toHaveBeenCalled(); // the ad was clicked and its tab closed
    });

    it("drains multiple ads over successive steps as the game removes used buttons", async () => {
        jest.useFakeTimers();
        setStoredValue(HHStoredVarPrefixKey + SK.autoAdsClick, "true");
        document.body.innerHTML = adButtonHtml(52, "a") + adButtonHtml(99, "b");

        // The game removes the clicked button and shows the OK confirm once
        // the ad tab closes.
        let clicked: HTMLElement | null = null;
        document.body.addEventListener("click", (e) => {
            const btn = (e.target as HTMLElement).closest("button[onclick]") as HTMLElement | null;
            if (btn) clicked = btn;
        });
        const fakeWin = {
            close: jest.fn(() => {
                clicked?.remove();
                document.body.insertAdjacentHTML("beforeend", `<button confirm_blue_button="">OK</button>`);
            }),
        } as unknown as Window;
        const openSpy = jest.fn(() => fakeWin);
        (unsafeWindow as unknown as { open: jest.Mock }).open = openSpy;

        // Step 1: clicks ad "a"; the game removes it on claim.
        const p1 = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(6000); // close delay + confirm poll
        await jest.advanceTimersByTimeAsync(1000);
        await p1;
        expect(findAdButtons().map(x => x.id)).toEqual(["b"]);

        // Step 2: clicks the remaining ad "b".
        clearTimer("nextAdsTime");
        document.querySelector("button[confirm_blue_button]")?.remove();
        const p2 = AdsService.runAdCycle();
        await jest.advanceTimersByTimeAsync(6000);
        await jest.advanceTimersByTimeAsync(1000);
        await p2;

        expect(findAdButtons().length).toBe(0);
        expect(openSpy).toHaveBeenCalledTimes(2);
    });
});
