import { setStoredValue } from "../../src/core/storage/storage";
import { SK } from "../../src/config/StorageKeys";
import { HHStoredVarPrefixKey } from "../../src/config/HHStoredVars";
import { MockHelper } from "../testHelpers/MockHelpers";

describe("HeroActions", function() {

  describe("doStatUpgrades loop guard (issue #1735)", function() {
    async function loadDoStatUpgrades() {
      jest.resetModules();
      const mod = await import("../../src/Helper/HeroActions");
      return mod.doStatUpgrades;
    }

    function setupHero() {
      // class 3 -> main stat carac3; carac1/2 already at the limit so only
      // carac3 is bought first deterministically. Limit = level*30 = 30000.
      const Hero: any = {
        infos: { class: 3, level: 1000, carac1: 29999, carac2: 29999, carac3: 100 },
        currencies: { soft_currency: 1e12 },
        update: jest.fn(),
      };
      unsafeWindow.shared!.Hero = Hero;
      setStoredValue(HHStoredVarPrefixKey + SK.autoStats, "0");
      return Hero;
    }

    /** hh_ajax stand-in that answers every buy with `data`. */
    function answering(data: object) {
      return jest.fn((...args: unknown[]) => (args[1] as (d: object) => void)(data));
    }
    const nbOf = (ajax: jest.Mock, call: number) => (ajax.mock.calls[call][0] as { nb: number }).nb;

    beforeEach(() => {
      MockHelper.mockDomain();
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.clearAllTimers();
      jest.useRealTimers();
      localStorage.clear();
      sessionStorage.clear();
    });

    it("stops when a stat buy is never confirmed", async function() {
      setupHero();
      // No answer at all -- the issue-1735 condition (level-up reward screen).
      const ajax = jest.fn();
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades(); // first buy issued
      doStatUpgrades(); // nothing confirmed -> no-progress guard stops, no second buy
      expect(ajax).toHaveBeenCalledTimes(1);
    });

    it("buys on once a slow answer has confirmed the previous buy (#1915)", async function() {
      // Measured with the server answering after 3 s: the fixed 300-500 ms
      // re-run found the stat unchanged, stopped as "not confirmed", and the
      // successful answer came too late to start another buy.
      setupHero();
      const ajax = jest.fn((...args: unknown[]) => {
        setTimeout(() => (args[1] as (d: object) => void)({ success: true }), 3000);
      });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades();
      jest.advanceTimersByTime(1000);
      expect(ajax).toHaveBeenCalledTimes(1);
      jest.advanceTimersByTime(3000);
      expect(ajax).toHaveBeenCalledTimes(2);
    });

    it("stops after a buy the game refuses", async function() {
      setupHero();
      const ajax = answering({ success: false });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades();
      doStatUpgrades();
      expect(ajax).toHaveBeenCalledTimes(1);
    });

    it("keeps buying after a confirmed buy although the game leaves shared.Hero as it was", async function() {
      // Measured 2026-09-11 on /waifu.html: success, money charged,
      // shared.Hero.infos.carac3 unchanged until the page was reloaded. The
      // old guard read that as "did not advance" after every single buy.
      const Hero = setupHero();
      const ajax = answering({ success: true });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades();
      doStatUpgrades();
      expect(ajax).toHaveBeenCalledTimes(2);
      expect(Hero.infos.carac3).toBe(100 + nbOf(ajax, 0) + nbOf(ajax, 1));
    });

    it("stops at level * 30 although the answer names a higher statsPrices.max", async function() {
      // At level 10 the game takes 299 -> 300 and refuses the next point with
      // "over your maximum"; statsPrices.max lies above that cap.
      const Hero = setupHero();
      Object.assign(Hero.infos, { class: 3, level: 10, carac1: 300, carac2: 300, carac3: 250 });
      const ajax = answering({ success: true, statsPrices: { max: 875 } });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      for (let i = 0; i < 8; i++) {
        doStatUpgrades();
      }
      expect(Hero.infos.carac3).toBe(300);
      expect(ajax.mock.calls.map((_, i) => nbOf(ajax, i))).toEqual([30, 10, 10]);
    });

    it("takes the balance from the game's answer and stops when it is spent", async function() {
      // Measured 2026-09-11: the local balance stayed at 31809 over three buys
      // while the answers said 22708, 13603, 4494; the fourth buy went out
      // without the money for it.
      const Hero = setupHero();
      const ajax = answering({ success: true, currency: { soft_currency: 0 } });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades();
      doStatUpgrades();
      expect(ajax).toHaveBeenCalledTimes(1);
      expect(Hero.currencies.soft_currency).toBe(0);
    });

    it("counts the price down itself when the answer names no balance", async function() {
      const Hero = setupHero();
      const ajax = answering({ success: true });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades();
      expect(Hero.currencies.soft_currency).toBeLessThan(1e12);
    });

    it("prices each point at the level it reaches (measured 2026-09-11)", async function() {
      jest.resetModules();
      const { statBuyPrice } = await import("../../src/Helper/HeroActions");
      expect(statBuyPrice(2541, 1)).toBe(6173); // what 2541 -> 2542 cost
      expect(statBuyPrice(2542, 1)).toBe(6177); // what the answer quoted for the next point
      expect(statBuyPrice(2541, 2)).toBe(6173 + 6177);
    });

    it("keeps buying while the stat actually advances", async function() {
      const Hero = setupHero();
      // ajax applies the buy so the next read advances -> guard must not trip.
      const ajax = jest.fn((params: any, cb: any) => {
        Hero.infos["carac" + params.carac.slice(-1)] += params.nb;
        cb({ success: true });
      });
      unsafeWindow.shared!.general!.hh_ajax = ajax;

      const doStatUpgrades = await loadDoStatUpgrades();
      doStatUpgrades();
      doStatUpgrades();
      expect(ajax).toHaveBeenCalledTimes(2);
    });
  });

});
