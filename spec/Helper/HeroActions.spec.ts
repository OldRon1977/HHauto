import { HeroActions } from "../../src/Helper/HeroActions";
import { setStoredValue } from "../../src/core/storage/storage";
import { SK } from "../../src/config/StorageKeys";
import { Booster } from "../../src/Module/Booster";
import { HHStoredVarPrefixKey } from "../../src/config/HHStoredVars";
import { MockHelper } from "../testHelpers/MockHelpers";

// Test fixtures for the booster objects.
const TEST_GINSENG = {id_item: "316", identifier: "B1", name: "Ginseng root", rarity: "legendary"};
const TEST_SANDALWOOD = {id_item: "632", identifier: "MB1", name: "Sandalwood perfume", rarity: "mythic"};

describe("HeroActions", function() {

  describe("getSandalWoodEquipFailure", function() {
    it("default", function() {
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
    });

    it("wrong stored value", function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '');
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", 'null');
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", 'undefined');
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
    });

    it("wrong stored value and increase", function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '');
      expect(HeroActions.getSandalWoodEquipFailure(true)).toBe(1);
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", 'null');
      expect(HeroActions.getSandalWoodEquipFailure(true)).toBe(1);
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", 'undefined');
      expect(HeroActions.getSandalWoodEquipFailure(true)).toBe(1);
    });

    it("Number stored value", function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '1');
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(1);
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '999');
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(999);
    });

    it("Number stored value and increase", function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '1');
      expect(HeroActions.getSandalWoodEquipFailure(true)).toBe(2);
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '999');
      expect(HeroActions.getSandalWoodEquipFailure(true)).toBe(1000);
    });
  });

  describe("haveBoosterInInventory", function() {
    it("default", function() {
      expect(HeroActions.haveBoosterInInventory('XX')).toBeFalsy();
      expect(HeroActions.haveBoosterInInventory('B1')).toBeFalsy();
      expect(HeroActions.haveBoosterInInventory('MB1')).toBeFalsy();
    });

    it("Have sandalwood", function() {
      const boosters = '{"B1":0,"B2":0,"B3":0,"B4":0,"MB1":1,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      expect(HeroActions.haveBoosterInInventory('XX')).toBeFalsy();
      expect(HeroActions.haveBoosterInInventory('B1')).toBeFalsy();
      expect(HeroActions.haveBoosterInInventory('MB1')).toBeTruthy();
    });

    it("Have Ginsend", function() {
        const boosters = '{"B1":1,"B2":0,"B3":0,"B4":0,"MB1":0,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      expect(HeroActions.haveBoosterInInventory('XX')).toBeFalsy();
      expect(HeroActions.haveBoosterInInventory('B1')).toBeTruthy();
      expect(HeroActions.haveBoosterInInventory('MB1')).toBeFalsy();
    });

    it("Have many", function() {
      const boosters = '{"B1":123,"B2":123,"B3":123,"B4":123,"MB1":123,"MB2":123,"MB3":123,"MB4":123}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      expect(HeroActions.haveBoosterInInventory('XX')).toBeFalsy();
      expect(HeroActions.haveBoosterInInventory('B1')).toBeTruthy();
      expect(HeroActions.haveBoosterInInventory('MB1')).toBeTruthy();
    });
  });

  describe("equipBooster", function() {
    beforeEach(() => {
      MockHelper.mockDomain();
        unsafeWindow.shared!.general!.hh_ajax = jest.fn();
        sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{}');
        sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodFailure", '0');
    });

    // Fixed mock: hh_ajax(params, successCb, errorCb) must invoke the callback
    function mockEquipeResponse(success:boolean) {
      unsafeWindow.shared!.general!.hh_ajax = jest.fn((params: any, successCb: any, errorCb: any) => {
            const fakeResponse = {
                success: success
            };
            successCb(fakeResponse);
        });
    }

    function mockEquipeError() {
      unsafeWindow.shared!.general!.hh_ajax = jest.fn((params: any, successCb: any, errorCb: any) => {
            errorCb(new Error('AJAX network error'));
        });
    }

    it("default", async function() {
      const result1 = await HeroActions.equipBooster(null);
      expect(result1).toBeFalsy();
      const result2 = await HeroActions.equipBooster({});
      expect(result2).toBeFalsy();
    });

    it("No booster in inventory", async function() {
      const result1 = await HeroActions.equipBooster(TEST_GINSENG);
      expect(result1).toBeFalsy();
      const result2 = await HeroActions.equipBooster(TEST_SANDALWOOD);
      expect(result2).toBeFalsy();
    });

    it("Have booster in inventory and success", async function() {
        mockEquipeResponse(true);
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      const result1 = await HeroActions.equipBooster(TEST_GINSENG);
      expect(result1).toBeTruthy();
      // Failure counter should NOT increase on success
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
    });

    it("Have booster in inventory and server returns failure", async function() {
        mockEquipeResponse(false);
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      const result1 = await HeroActions.equipBooster(TEST_SANDALWOOD);
      expect(result1).toBeFalsy();
      // Failure counter should increase
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(1);
    });

    it("a refusal settles at once on the game's error popup, not after the 15 s timeout", async function() {
      // Measured: on success:false the game's hh_ajax calls neither callback;
      // its error handler only shows #simple_text_popup.
      unsafeWindow.shared!.general!.hh_ajax = jest.fn(() => {
        setTimeout(() => {
          document.body.insertAdjacentHTML('beforeend',
            '<div class="popup_wrapper"><div id="simple_text_popup" class="popup"><div class="text">refused</div></div></div>');
        }, 300);
      });
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      jest.useFakeTimers();
      try {
        let result: boolean | undefined;
        void HeroActions.equipBooster(TEST_SANDALWOOD).then(r => { result = r; });
        await jest.advanceTimersByTimeAsync(1000);
        expect(result).toBe(false);
        expect(HeroActions.getSandalWoodEquipFailure()).toBe(1);
      } finally {
        jest.useRealTimers();
        document.body.innerHTML = '';
      }
    });

    it("AJAX network error returns false", async function() {
        mockEquipeError();
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      const result = await HeroActions.equipBooster(TEST_SANDALWOOD);
      expect(result).toBeFalsy();
      // Failure counter should increase on AJAX error too
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(1);
    });

    // Three counted failures switch the user's Sandalwood setting off, so only
    // a refused Sandalwood may count -- a mythic-list entry the game rejects as
    // conflicting must not disable an unrelated setting (issue #1874).
    it("a failure on another booster leaves the Sandalwood counter alone", async function() {
        mockEquipeResponse(false);
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);

      const result = await HeroActions.equipBooster(TEST_GINSENG);

      expect(result).toBeFalsy();
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
    });

    it("an AJAX error on another booster leaves the Sandalwood counter alone", async function() {
        mockEquipeError();
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);

      await HeroActions.equipBooster(TEST_GINSENG);

      expect(HeroActions.getSandalWoodEquipFailure()).toBe(0);
    });

    it("Multiple failures increment counter", async function() {
        mockEquipeResponse(false);
      const boosters = '{"B1":10,"B2":0,"B3":0,"B4":0,"MB1":10,"MB2":0,"MB3":0,"MB4":0}';
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", boosters);
      await HeroActions.equipBooster(TEST_SANDALWOOD);
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(1);
      await HeroActions.equipBooster(TEST_SANDALWOOD);
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(2);
      await HeroActions.equipBooster(TEST_SANDALWOOD);
      expect(HeroActions.getSandalWoodEquipFailure()).toBe(3);
    });

    // The "hh_ajax is called with correct params" test that stood here
    // pinned action/id_item/type against a copy of the call it was
    // asserting. Whether the game accepts that payload is checked in
    // scripts/live-check (spec triage 2026-08).
  });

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
