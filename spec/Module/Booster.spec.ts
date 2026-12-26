import {
    Booster
} from '../../src/Module/Booster'
import { HHStoredVarPrefixKey } from '../../src/config/HHStoredVars';
// Declare autoPantheonBoostedOnly and autoSeasonBoostedOnly; HHStoredVars does not import them.
import '../../src/features/pantheon/state';
import '../../src/features/season/state';
import { Timers, setTimer, checkTimer, clearTimer, getSecondsLeft } from '../../src/core/timers/timers';
import { isBoosterEquipped, readEquippedBoosters } from '../../src/mechanics/equippedBoosters';
import { safeReload } from '../../src/game/PageNavigationService';
import { MockHelper } from "../testHelpers/MockHelpers";
import { chooseRaid } from '../../src/mechanics/loveRaids';

// Booster reloads the page after a mythic conflict whose popup would not
// close in place; mock navigation so tests never touch window.location.
jest.mock('../../src/game/PageNavigationService', () => ({
    ...jest.requireActual('../../src/game/PageNavigationService'),
    gotoPage: jest.fn(),
    safeReload: jest.fn(),
    safeNavigateHref: jest.fn(),
}));
const safeReloadMock = safeReload as jest.Mock;

// Test fixtures for the booster objects.
const TEST_GINSENG = {id_item: "316", identifier: "B1", name: "Ginseng root", rarity: "legendary"};
const TEST_SANDALWOOD = {id_item: "632", identifier: "MB1", name: "Sandalwood perfume", rarity: "mythic"};

/** Sets up boosterIdMap in sessionStorage so findBoosterItem can resolve boosters */
function setupBoosterIdMap(boosters: any[] = [TEST_GINSENG, TEST_SANDALWOOD]) {
    const map: Record<string, any> = {};
    for (const b of boosters) {
        map[b.identifier] = { id_item: b.id_item, identifier: b.identifier, name: b.name, rarity: b.rarity };
    }
    sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_boosterIdMap", JSON.stringify(map));
}

describe("Booster", function() {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    // remove callback
    localStorage.itemInsertionCallback = null;
    // Clear all timers
    for (const key of Object.keys(Timers)) {
        delete Timers[key];
    }
  });

  describe("needBoosterStatusFromStore", function() {
    it("default", function() {
      expect(Booster.needBoosterStatusFromStore()).toBeFalsy();
    });
    it("plusEventMythicSandalWood", function() {
      localStorage.setItem(HHStoredVarPrefixKey+"Setting_plusEventMythicSandalWood", 'true');
      expect(Booster.needBoosterStatusFromStore()).toBeTruthy();
    });
    it("autoLeaguesBoosted", function() {
      require("../../src/features/league/state");
      localStorage.setItem(HHStoredVarPrefixKey+"Setting_autoLeaguesBoostedOnly", 'true');
      expect(Booster.needBoosterStatusFromStore()).toBeTruthy();
    });
    it("autoSeasonBoosted", function() {
      localStorage.setItem(HHStoredVarPrefixKey+"Setting_autoSeasonBoostedOnly", 'true');
      expect(Booster.needBoosterStatusFromStore()).toBeTruthy();
    });
    it("autoPantheonBoosted", function() {
      localStorage.setItem(HHStoredVarPrefixKey+"Setting_autoPantheonBoostedOnly", 'true');
      expect(Booster.needBoosterStatusFromStore()).toBeTruthy();
    });
  });

  describe("markBoosterAsEquippedInStorage", function() {
    beforeEach(function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_boosterStatus", JSON.stringify({normal: [], mythic:[]}));
    });

    it("marks mythic booster as equipped", function() {
      Booster.markBoosterAsEquippedInStorage(TEST_SANDALWOOD);
      const status = readEquippedBoosters();
      expect(status.mythic.length).toBe(1);
      expect(status.mythic[0].item?.identifier).toBe('MB1');
      expect(status.mythic[0].usages_remaining).toBe(99);
      expect(isBoosterEquipped('MB1')).toBeTruthy();
    });

    // A flat 99 for the perfume is a stock the player does not have: the
    // depletion check that re-equips at 0 doses then waits ~99 fights (#1874).
    it("uses the last Sandalwood dose count seen instead of the flat 99", function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodMaxUsages", '5');

      Booster.markBoosterAsEquippedInStorage(TEST_SANDALWOOD);

      expect(readEquippedBoosters().mythic[0].usages_remaining).toBe(5);
    });

    it("keeps the 99 for other mythic boosters", function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_sandalwoodMaxUsages", '5');

      Booster.markBoosterAsEquippedInStorage({id_item: "640", identifier: "MB6", name: "Alban's travel memories", rarity: "mythic"});

      expect(readEquippedBoosters().mythic[0].usages_remaining).toBe(99);
    });

    it("marks normal booster as equipped", function() {
      Booster.markBoosterAsEquippedInStorage(TEST_GINSENG);
      const status = readEquippedBoosters();
      expect(status.normal.length).toBe(1);
      expect(status.normal[0].item?.identifier).toBe('B1');
      // endAt should be server_now_ts (1234) + 8*3600 = 30034
      expect(status.normal[0].endAt).toBe(1234 + 8 * 3600);
      expect(isBoosterEquipped('B1')).toBeTruthy();
    });

    it("does not duplicate mythic booster", function() {
      Booster.markBoosterAsEquippedInStorage(TEST_SANDALWOOD);
      Booster.markBoosterAsEquippedInStorage(TEST_SANDALWOOD);
      const status = readEquippedBoosters();
      expect(status.mythic.length).toBe(1);
    });

    it("does not duplicate normal booster", function() {
      Booster.markBoosterAsEquippedInStorage(TEST_GINSENG);
      Booster.markBoosterAsEquippedInStorage(TEST_GINSENG);
      const status = readEquippedBoosters();
      expect(status.normal.length).toBe(1);
    });
  });

  // #1843: the log showed five fights on a girl that already had 100/100 --
  // with +Girl Skins off, so there was nothing left to win. The shard count is
  // now read out of every battle response instead of only from the event page.
  describe("shard read-back after a fight (#1843)", function() {
    const MYTHIC_KEY = HHStoredVarPrefixKey + "Temp_eventMythicGirl";
    const response = (previous_value: number, value: number) => ({ rewards: { data: { shards: [{ previous_value, value }] } } });

    function storeMythicGirl(shards: number) {
      sessionStorage.setItem(MYTHIC_KEY, JSON.stringify({ girl_id: 42, troll_id: 7, shards, is_mythic: true, event_id: 'me_1' }));
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", JSON.stringify({ me_1: { id: 'me_1', next_refresh: 999999 } }));
    }

    it("writes the new count into the stored girl", function() {
      storeMythicGirl(90);
      Booster.updateEventGirlShards(response(90, 94));
      expect(JSON.parse(sessionStorage.getItem(MYTHIC_KEY) as string).shards).toBe(94);
    });

    it("drops the girl as a target once she is complete and skins are off", function() {
      storeMythicGirl(98);
      Booster.updateEventGirlShards(response(98, 100));
      expect(sessionStorage.getItem(MYTHIC_KEY)).toBeNull();
    });

    it("drops her even when the fight added nothing, because she was already complete", function() {
      // This is the situation from the report: 100/100, and the script kept going.
      storeMythicGirl(100);
      Booster.updateEventGirlShards(response(100, 100));
      expect(sessionStorage.getItem(MYTHIC_KEY)).toBeNull();
    });

    it("keeps her and re-checks the event page when skins are wanted", function() {
      localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusGirlSkins", 'true');
      storeMythicGirl(98);
      Booster.updateEventGirlShards(response(98, 100));
      expect(sessionStorage.getItem(MYTHIC_KEY)).not.toBeNull();
      // next_refresh cleared -> the pipeline visits the event page, which is the
      // only place that knows whether a skin is still outstanding.
      expect(JSON.parse(sessionStorage.getItem(HHStoredVarPrefixKey + "Temp_eventsList") as string).me_1.next_refresh).toBe(0);
    });

    it("leaves everything alone when the response carries no shard data", function() {
      storeMythicGirl(90);
      Booster.updateEventGirlShards({ rewards: { data: {} } });
      expect(JSON.parse(sessionStorage.getItem(MYTHIC_KEY) as string).shards).toBe(90);
    });
  });

  // #1889: a raid girl stored at 72 stayed there for the rest of the raid while
  // the game had her at 100 -- the reward-popup reader returns early when no
  // event girl is stored, and the raid page is re-read only when its timer ends.
  describe("love raid shard read-back after a fight (#1889)", function() {
    const RAIDS_KEY = HHStoredVarPrefixKey + "Temp_loveRaids";
    const raid = (id_girl: number, girl_shards: number) => ({ id_girl, girl_shards, girl_to_win: girl_shards < 100, trollId: 19, raid_module_type: 'troll' });
    const response = (id_girl: number, previous_value: number, value: number) => ({ rewards: { data: { shards: [{ id_girl, previous_value, value }] } } });
    const stored = () => JSON.parse(sessionStorage.getItem(RAIDS_KEY) as string);

    beforeEach(function() {
      sessionStorage.setItem(RAIDS_KEY, JSON.stringify([raid(11, 40), raid(22, 72)]));
    });

    it("writes the new count into the stored raid and nowhere else", function() {
      Booster.updateLoveRaidShards(response(22, 72, 74));
      expect(stored()[1].girl_shards).toBe(74);
      expect(stored()[0].girl_shards).toBe(40);
    });

    it("marks the girl as won at 100, so chooseRaid drops the selection with skins off", function() {
      localStorage.setItem(HHStoredVarPrefixKey + "Setting_autoLoveRaidSelectedIndex", "19_22");
      Booster.updateLoveRaidShards(response(22, 98, 100));
      expect(stored()[1].girl_shards).toBe(100);
      expect(stored()[1].girl_to_win).toBe(false);
      expect(chooseRaid(true)).toBeUndefined();
      expect(localStorage.getItem(HHStoredVarPrefixKey + "Setting_autoLoveRaidSelectedIndex")).toBe("0");
    });

    it("re-reads the raid page when the girl completes and skins are wanted", function() {
      localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusGirlSkins", 'true');
      setTimer('nextLoveRaidTime', 3600);
      Booster.updateLoveRaidShards(response(22, 98, 100));
      expect(checkTimer('nextLoveRaidTime')).toBe(true);
    });

    it("leaves the raid timer alone when skins are off", function() {
      setTimer('nextLoveRaidTime', 3600);
      Booster.updateLoveRaidShards(response(22, 98, 100));
      expect(checkTimer('nextLoveRaidTime')).toBe(false);
    });

    it("also moves a season raid girl, which has no troll (#1926)", function() {
      sessionStorage.setItem(RAIDS_KEY, JSON.stringify([raid(11, 40), { id_girl: 33, girl_shards: 98, girl_to_win: true, raid_module_type: 'season' }]));
      Booster.updateLoveRaidShards(response(33, 98, 100));
      expect(stored()[1].girl_shards).toBe(100);
      expect(stored()[1].girl_to_win).toBe(false);
      expect(stored()[0].girl_shards).toBe(40);
    });

    it("ignores a drop for a girl that is not in a raid", function() {
      Booster.updateLoveRaidShards(response(99, 10, 12));
      expect(stored().map((r: { girl_shards: number }) => r.girl_shards)).toEqual([40, 72]);
    });

    it("leaves everything alone when the response carries no shard data", function() {
      Booster.updateLoveRaidShards({ rewards: { data: {} } });
      expect(stored()[1].girl_shards).toBe(72);
    });
  });

  describe("parseMythicBoosterList", function() {
    it("returns empty list by default (off)", function() {
      expect(Booster.parseMythicBoosterList()).toEqual([]);
    });
    it("returns empty list for an empty field", function() {
      MockHelper.mockSetting('autoEquipMythicBooster', '');
      expect(Booster.parseMythicBoosterList()).toEqual([]);
    });
    it("parses a single code", function() {
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB9');
      expect(Booster.parseMythicBoosterList()).toEqual(['MB9']);
    });
    it("parses an ordered priority list", function() {
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB9;MB2;MB12');
      expect(Booster.parseMythicBoosterList()).toEqual(['MB9', 'MB2', 'MB12']);
    });
    it("trims whitespace around codes", function() {
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB1; MB2 ;MB5');
      expect(Booster.parseMythicBoosterList()).toEqual(['MB1', 'MB2', 'MB5']);
    });
    it("drops invalid codes", function() {
      MockHelper.mockSetting('autoEquipMythicBooster', 'B1;MB2;MB13');
      expect(Booster.parseMythicBoosterList()).toEqual(['MB2']);
    });
    it("keeps every listed code -- the 5 is the number of slots, not the list length", function() {
      // Capping here used to silently drop everything past the fifth entry, so
      // a player who listed all twelve lost seven of them without being told.
      // The walk in autoEquipMythicBoosters stops when no slot is free, which
      // is where the 5 actually belongs.
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB1;MB2;MB3;MB4;MB5;MB6;MB7;MB8;MB9;MB10;MB11;MB12');
      expect(Booster.parseMythicBoosterList()).toEqual(
        ['MB1', 'MB2', 'MB3', 'MB4', 'MB5', 'MB6', 'MB7', 'MB8', 'MB9', 'MB10', 'MB11', 'MB12']);
    });

    it("drops a repeated code instead of letting it take a second turn", function() {
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB2;MB5;MB2');
      expect(Booster.parseMythicBoosterList()).toEqual(['MB2', 'MB5']);
    });
  });

  describe("autoEquipMythicBoosters", function() {
    // 5 mythic slots, one equipped booster per kind: every listed booster that
    // is owned and not equipped yet goes into a free slot (list order =
    // priority). Sandalwood keeps MB1 plus one reserved slot while active.
    const TEST_SEASON_MASTERY = {id_item: "638", identifier: "MB9", name: "Seasons mastery emblem", rarity: "mythic"};
    const TEST_ALL_MASTERY = {id_item: "633", identifier: "MB2", name: "All Mastery's Emblem", rarity: "mythic"};
    let ajaxSpy: jest.Mock;

    function sentIdItems(): string[] {
      return ajaxSpy.mock.calls.map((c) => c[0].id_item);
    }

    beforeEach(function() {
      MockHelper.mockDomain();
      ajaxSpy = jest.fn((_params: unknown, successCb: (data: unknown) => void) => {
          successCb({ success: true });
      });
      unsafeWindow.shared!.general!.hh_ajax = ajaxSpy as (...args: unknown[]) => unknown;
      // Market data so findBoosterItem can resolve MB9 / MB2 / MB1
      setupBoosterIdMap([TEST_GINSENG, TEST_SANDALWOOD, TEST_SEASON_MASTERY, TEST_ALL_MASTERY]);
      // Inventory holds one MB9
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB9":1}');
      // No mythic booster equipped
      MockHelper.mockBoosterInventory({ mythic: [] });
    });

    it("empty list -> no-op", async function() {
      const result = await Booster.autoEquipMythicBoosters([]);
      expect(result).toBeFalsy();
      expect(ajaxSpy).not.toHaveBeenCalled();
    });

    it("free slots + inventory present -> equips", async function() {
      const result = await Booster.autoEquipMythicBoosters(['MB9']);
      expect(result).toBeTruthy();
      expect(sentIdItems()).toEqual(['638']);
      // Fresh equip is tracked in storage right away (before the next market visit).
      expect(isBoosterEquipped('MB9')).toBeTruthy();
    });

    it("equips EVERY listed booster that is owned and fits a free slot", async function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB9":1,"MB2":1}');
      const result = await Booster.autoEquipMythicBoosters(['MB9', 'MB2']);
      expect(result).toBeTruthy();
      // Both equipped, in priority order.
      expect(sentIdItems()).toEqual(['638', '633']);
      expect(isBoosterEquipped('MB9')).toBeTruthy();
      expect(isBoosterEquipped('MB2')).toBeTruthy();
    });

    it("skips codes already equipped (one booster per kind)", async function() {
      MockHelper.mockBoosterInventory({ mythic: ['MB9'] });
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB9":1,"MB2":1}');
      const result = await Booster.autoEquipMythicBoosters(['MB9', 'MB2']);
      expect(result).toBeTruthy();
      // Only MB2 equipped; MB9 was already active.
      expect(sentIdItems()).toEqual(['633']);
    });

    it("skips codes not in inventory and continues down the list", async function() {
      // MB9 is first in the list but not in inventory; MB2 is owned -> equip MB2 only.
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB2":1}');
      const result = await Booster.autoEquipMythicBoosters(['MB9', 'MB2']);
      expect(result).toBeTruthy();
      expect(sentIdItems()).toEqual(['633']);
    });

    it("all 5 mythic slots taken -> no-op (never replaces)", async function() {
      MockHelper.mockBoosterInventory({ mythic: ['MB3', 'MB4', 'MB5', 'MB10', 'MB11'] });
      const result = await Booster.autoEquipMythicBoosters(['MB9']);
      expect(result).toBeFalsy();
      expect(ajaxSpy).not.toHaveBeenCalled();
    });

    it("none of the list in inventory -> no-op", async function() {
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{}');
      const result = await Booster.autoEquipMythicBoosters(['MB9', 'MB2']);
      expect(result).toBeFalsy();
      expect(ajaxSpy).not.toHaveBeenCalled();
    });

    it("Sandalwood active and MB1 already equipped: the rest of the list fills the free slots", async function() {
      // NOTE: MB1 is already equipped here, so the loop skips it as "already
      // on" -- this case does NOT exercise the Sandalwood skip. The two tests
      // below are the ones that pin that rule down.
      MockHelper.mockSetting('plusEventMythic', 'true');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'true');
      MockHelper.mockBoosterInventory({ mythic: ['MB1'] });
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB1":1,"MB2":1,"MB9":1}');
      const result = await Booster.autoEquipMythicBoosters(['MB1', 'MB2', 'MB9']);
      expect(result).toBeTruthy();
      expect(sentIdItems()).toEqual(['633', '638']);
    });

    it("Sandalwood active: MB1 in the list is skipped even when it is NOT equipped yet", async function() {
      // The rule the maintainer wants kept: with a Sandalwood auto-equip on,
      // MB1 belongs to that automation. Listing it must not make the priority
      // list equip it -- the automation puts it on when a fight needs it, and
      // it only has 11 uses, so holding it permanently would spend them on
      // whatever happens to run.
      MockHelper.mockSetting('plusEventMythic', 'true');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'true');
      MockHelper.mockBoosterInventory({ mythic: [] }); // MB1 not equipped
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB1":1,"MB2":1}');

      const result = await Booster.autoEquipMythicBoosters(['MB1', 'MB2']);

      expect(result).toBeTruthy();
      expect(sentIdItems()).toEqual(['633']); // MB2 only; MB1 left to the automation
    });

    it("Sandalwood active: listing MB1 does not free up the reserved slot either", async function() {
      // 4 of 5 taken. The fifth stays held for Sandalwood whether or not MB1
      // appears in the list, so the list equips nothing here.
      MockHelper.mockSetting('plusEventMythic', 'true');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'true');
      MockHelper.mockBoosterInventory({ mythic: ['MB3', 'MB4', 'MB5', 'MB10'] });
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB1":1,"MB2":1}');

      const result = await Booster.autoEquipMythicBoosters(['MB1', 'MB2']);

      expect(result).toBeFalsy();
      expect(ajaxSpy).not.toHaveBeenCalled();
      expect(Booster.getFreeMythicSlots()).toBe(0); // 5 - 4 - 1 reserved
    });

    it("Sandalwood NOT active: MB1 is a normal list entry and all 5 slots are usable", async function() {
      // The reservation and the skip are both tied to the automation being on.
      // With every Sandalwood option off, MB1 is just another code: it is
      // equipped from the list in its position, and nothing is held back.
      // What the player gives up is the event-driven handling -- MB1 then sits
      // there permanently instead of being put on when a fight needs it.
      MockHelper.mockSetting('plusEventMythic', 'false');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'false');
      MockHelper.mockSetting('plusEvent', 'false');
      MockHelper.mockSetting('plusEventSandalWood', 'false');
      MockHelper.mockBoosterInventory({ mythic: [] });
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_haveBooster", '{"MB1":1,"MB2":1}');

      expect(Booster.getFreeMythicSlots()).toBe(5); // no slot held back

      const result = await Booster.autoEquipMythicBoosters(['MB1', 'MB2']);

      expect(result).toBeTruthy();
      expect(sentIdItems().map(String)).toEqual(['632', '633']); // MB1 first, then MB2
    });

    it("Sandalwood NOT active: 4 already equipped leaves the fifth slot to the list", async function() {
      MockHelper.mockSetting('plusEventMythic', 'false');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'false');
      MockHelper.mockBoosterInventory({ mythic: ['MB3', 'MB4', 'MB5', 'MB10'] });
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_haveBooster", '{"MB2":1}');

      const result = await Booster.autoEquipMythicBoosters(['MB2']);

      expect(result).toBeTruthy();
      expect(Booster.getFreeMythicSlots()).toBe(0); // the fifth was just taken
      expect(sentIdItems()).toEqual(['633']);
    });

    it("Sandalwood active + MB1 not equipped: one slot stays reserved", async function() {
      MockHelper.mockSetting('plusEventMythic', 'true');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'true');
      // 4 of 5 slots taken, MB1 not among them -> the last slot is reserved
      // for Sandalwood, so nothing from the list may be equipped.
      MockHelper.mockBoosterInventory({ mythic: ['MB3', 'MB4', 'MB5', 'MB10'] });
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB2":1}');
      const result = await Booster.autoEquipMythicBoosters(['MB2']);
      expect(result).toBeFalsy();
      expect(ajaxSpy).not.toHaveBeenCalled();
    });

    it("stops equipping when the free slots run out", async function() {
      // 4 of 5 slots taken, no Sandalwood -> exactly one usable slot for two
      // owned codes: only the first is equipped.
      MockHelper.mockBoosterInventory({ mythic: ['MB3', 'MB4', 'MB5', 'MB10'] });
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB9":1,"MB2":1}');
      const result = await Booster.autoEquipMythicBoosters(['MB9', 'MB2']);
      expect(result).toBeTruthy();
      expect(sentIdItems()).toEqual(['638']);
    });

    it("skips while the equip cooldown is armed", async function() {
      setTimer('nextBoosterEquipTime', 300);
      const result = await Booster.autoEquipMythicBoosters(['MB9']);
      expect(result).toBeFalsy();
      expect(ajaxSpy).not.toHaveBeenCalled();
      clearTimer('nextBoosterEquipTime');
    });

    it("a bonus conflict skips only that booster: popup dismissed, remembered until the loadout changes", async function() {
      // Maintainer's real case: MB2 (All Mastery) equips fine; MB9 then
      // clashes with it (same in-game bonus) -> server refuses, the game
      // shows its conflict popup (no OK button, only the "X" close element).
      sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB9":1,"MB2":1}');
      ajaxSpy.mockImplementation((params: { id_item: string }, successCb: (data: unknown) => void) => {
        if (params.id_item === '638') {
          document.body.innerHTML =
            `<div class="popup"><div class="text">You cannot equip this booster, it conflicts with another mythic booster already equipped.</div>`
            + `<close id="conflictClose" class="closable"></close></div>`;
          // Measured on the game's error popup: a click on <close> closes it.
          $('#conflictClose').on('click', () => $('.popup').remove());
          successCb({ success: false });
        } else {
          successCb({ success: true });
        }
      });
      safeReloadMock.mockClear();
      const result = await Booster.autoEquipMythicBoosters(['MB2', 'MB9']);

      expect(result).toBeTruthy();
      expect(sentIdItems()).toEqual(['633', '638']); // MB2 equipped, MB9 attempted
      // The popup is closed in place -> no page reload.
      expect(safeReloadMock).not.toHaveBeenCalled();
      expect(document.querySelector('.popup')).toBeNull();
      expect(isBoosterEquipped('MB2')).toBeTruthy();
      expect(isBoosterEquipped('MB9')).toBeFalsy();
      document.body.innerHTML = "";

      // The refusal is remembered for the current loadout: another pass does
      // NOT re-attempt MB9 (no popup flashing / reload churn every cycle)...
      ajaxSpy.mockClear();
      safeReloadMock.mockClear();
      await Booster.autoEquipMythicBoosters(['MB2', 'MB9']);
      expect(sentIdItems()).toEqual([]); // MB2 equipped, MB9 conflict-remembered
      expect(safeReloadMock).not.toHaveBeenCalled(); // no repeated reloads
      // ...and the short re-check no longer counts MB9 as equippable.
      expect(Booster.hasEquippableMythicWanted(['MB2', 'MB9'])).toBeFalsy();

      // Once the equipped mythic loadout changes, MB9 is re-tried.
      MockHelper.mockBoosterInventory({ mythic: ['MB5'] });
      expect(Booster.isMythicConflictRemembered('MB9')).toBeFalsy(); // memory pruned
      ajaxSpy.mockClear();
      ajaxSpy.mockImplementation((_params: unknown, successCb: (data: unknown) => void) => {
        successCb({ success: true });
      });
      await Booster.autoEquipMythicBoosters(['MB9']);
      expect(sentIdItems()).toEqual(['638']); // re-attempted after loadout change
    });

    it("stops after MYTHIC_CONFLICTS_PER_PASS refusals instead of walking the whole list", async function() {
      const savedWait = Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS;
      Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS = 50;
      try {
        // Six owned codes, all refused. Without the cap every one of them would
        // cost a server request and a popup in a single pass -- which is what a
        // priority list longer than the five slots made possible.
        const codes = ['MB2', 'MB9', 'MB3', 'MB4', 'MB5', 'MB6'];
        setupBoosterIdMap(codes.map((id, i) => (
          { id_item: String(700 + i), identifier: id, name: id, rarity: 'mythic' })));
        sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_haveBooster",
          JSON.stringify(Object.fromEntries(codes.map(c => [c, 1]))));
        MockHelper.mockBoosterInventory({ mythic: [] });
        ajaxSpy.mockImplementation((_params: unknown, successCb: (data: unknown) => void) => {
          document.body.innerHTML =
            `<div class="popup"><div class="text">You cannot equip this booster, it conflicts with another mythic booster already equipped.</div></div>`;
          successCb({ success: false });
        });
        safeReloadMock.mockClear();

        await Booster.autoEquipMythicBoosters(codes);

        expect(sentIdItems()).toHaveLength(Booster.MYTHIC_CONFLICTS_PER_PASS);
        expect(safeReloadMock).toHaveBeenCalledTimes(1); // one reload, not one per refusal
        // Nothing is lost: the three refusals are remembered, so the next pass
        // starts at the fourth entry.
        expect(Booster.isMythicConflictRemembered('MB2')).toBeTruthy();
        expect(Booster.isMythicConflictRemembered('MB4')).toBeFalsy();
        document.body.innerHTML = "";
      } finally {
        Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS = savedWait;
      }
    });

    it("an unknown equip failure (no conflict popup) still stops the pass", async function() {
      const savedWait = Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS;
      Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS = 50; // don't wait 2s in the test
      try {
        sessionStorage.setItem(HHStoredVarPrefixKey+"Temp_haveBooster", '{"MB9":1,"MB2":1}');
        ajaxSpy.mockImplementation((params: { id_item: string }, successCb: (data: unknown) => void) => {
          successCb({ success: params.id_item !== '638' });
        });
        const result = await Booster.autoEquipMythicBoosters(['MB9', 'MB2']);
        expect(result).toBeFalsy();
        expect(sentIdItems()).toEqual(['638']); // stopped, MB2 not attempted
      } finally {
        Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS = savedWait;
      }
    });
  });

  describe("applyMythicUsageDecrements (live usage tracking, issue 1781)", function() {
    function status(mythic: any[]) { return { mythic }; }
    const entry = (id: string, uses: number | undefined) => ({ item: { identifier: id }, usages_remaining: uses });

    it("burns league fights on MB8 and MB2, but not MB9", function() {
      const s = status([entry('MB8', 10), entry('MB2', 5), entry('MB9', 7)]);
      const changed = Booster.applyMythicUsageDecrements(s, { action: 'do_battles_leagues', number_of_battles: '3' });
      expect(changed).toBe(true);
      expect(s.mythic.map(b => b.usages_remaining)).toEqual([7, 2, 7]);
    });

    it("burns season fights on MB9, MB2 and MB5", function() {
      const s = status([entry('MB9', 7), entry('MB2', 5), entry('MB5', 4), entry('MB8', 10)]);
      Booster.applyMythicUsageDecrements(s, { action: 'do_battles_seasons', number_of_battles: '2' });
      expect(s.mythic.map(b => b.usages_remaining)).toEqual([5, 3, 2, 10]);
    });

    it("burns one Place-of-Power start on MB7", function() {
      const s = status([entry('MB7', 3)]);
      Booster.applyMythicUsageDecrements(s, { action: 'start', className: 'TempPlaceOfPower' });
      expect(s.mythic[0].usages_remaining).toBe(2);
    });

    it("never touches MB1 (shard-tracked) or unmapped boosters", function() {
      const s = status([entry('MB1', 9), entry('MB10', 9)]);
      const changed = Booster.applyMythicUsageDecrements(s, { action: 'do_battles_trolls', number_of_battles: '5' });
      expect(changed).toBe(false);
      expect(s.mythic.map(b => b.usages_remaining)).toEqual([9, 9]);
    });

    it("skips entries without a numeric counter and unparsable battle counts", function() {
      const s = status([entry('MB8', undefined), entry('MB8', 10)]);
      const changed = Booster.applyMythicUsageDecrements(s, { action: 'do_battles_leagues', number_of_battles: null });
      expect(changed).toBe(false);
      expect(s.mythic[1].usages_remaining).toBe(10);
    });

    it("an expired counter changes the loadout signature -> a remembered conflict clears", function() {
      // MB2 equipped -> MB8 conflict remembered against that loadout.
      MockHelper.mockBoosterInventory({ mythic: ['MB2'] });
      Booster.rememberMythicConflict('MB8');
      expect(Booster.isMythicConflictRemembered('MB8')).toBeTruthy();

      // Battles burn MB2 down to 0; the interceptor's filter drops it. Here we
      // mirror that end state in storage: MB2 gone.
      MockHelper.mockBoosterInventory({ mythic: [] });
      expect(Booster.isMythicConflictRemembered('MB8')).toBeFalsy(); // pruned -> MB8 re-tried
    });

    it("equipping ANOTHER booster does not clear a remembered conflict", function() {
      // The refusal means "MB8 clashes with something equipped right now".
      // Adding MB5 to a free slot cannot resolve that -- the clashing booster
      // is still on. Keying the memory on exact loadout equality used to prune
      // here, so MB8 was re-tried on the next cycle, refused again, and the
      // popup plus its page reload came back on every pass. With a longer
      // priority list each successful equip invalidated every conflict
      // remembered earlier in the same run, which is what made it look
      // permanent.
      MockHelper.mockBoosterInventory({ mythic: ['MB2'] });
      Booster.rememberMythicConflict('MB8');

      MockHelper.mockBoosterInventory({ mythic: ['MB2', 'MB5'] });
      expect(Booster.isMythicConflictRemembered('MB8')).toBeTruthy();
    });

    it("clears once the booster it clashed with is gone, even if others were added since", function() {
      MockHelper.mockBoosterInventory({ mythic: ['MB2'] });
      Booster.rememberMythicConflict('MB8');

      // MB2 expired, MB5 arrived: the recorded loadout is no longer contained
      // in the current one, so the refusal may no longer hold -> re-try.
      MockHelper.mockBoosterInventory({ mythic: ['MB5'] });
      expect(Booster.isMythicConflictRemembered('MB8')).toBeFalsy();
    });
  });

  describe("scheduleNextEquipCheck conflict cap (issue 1781)", function() {
    beforeEach(function() {
      clearTimer('nextAutoEquipBoosterTime');
      // Normal boosters with ~3h left -> the uncapped delay is hours.
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }] });
    });
    afterEach(function() {
      clearTimer('nextAutoEquipBoosterTime');
    });

    it("caps at ~1h while a wanted mythic waits on a bonus conflict", function() {
      Booster.scheduleNextEquipCheck(false, true);
      const secondsLeft = getSecondsLeft('nextAutoEquipBoosterTime');
      expect(secondsLeft).toBeGreaterThan(0);
      expect(secondsLeft).toBeLessThanOrEqual(60 * 60);
    });

    it("keeps the full booster-runtime delay without a waiting conflict", function() {
      Booster.scheduleNextEquipCheck(false, false);
      expect(getSecondsLeft('nextAutoEquipBoosterTime')).toBeGreaterThan(60 * 60);
    });

    it("the short mythic re-check wins over the conflict cap", function() {
      Booster.scheduleNextEquipCheck(true, true);
      expect(getSecondsLeft('nextAutoEquipBoosterTime')).toBeLessThanOrEqual(8 * 60);
    });
  });

  describe("scheduleNextEquipCheck mythic short re-check (issue 1781)", function() {
    // The mythic slot is an independent goal: an empty slot must not wait for
    // the normal boosters to expire before it is re-checked. When
    // mythicRecheckSoon is true the delay is capped to the short window.
    beforeEach(function() {
      clearTimer('nextAutoEquipBoosterTime');
      // One normal booster with ~3h left, so the normal delay would be far
      // longer than the short mythic re-check window.
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }] });
    });
    afterEach(function() {
      clearTimer('nextAutoEquipBoosterTime');
    });

    it("caps the next check to the short window when the mythic slot is still open", function() {
      Booster.scheduleNextEquipCheck(true);
      const secondsLeft = getSecondsLeft('nextAutoEquipBoosterTime');
      // Short window is 5-8 min; must be far below the ~3h normal delay.
      expect(secondsLeft).toBeGreaterThan(0);
      expect(secondsLeft).toBeLessThanOrEqual(8 * 60);
    });

    it("uses the full booster-runtime delay when the mythic slot is not open", function() {
      Booster.scheduleNextEquipCheck(false);
      const secondsLeft = getSecondsLeft('nextAutoEquipBoosterTime');
      // Normal delay = ~3h remaining + 15-45 min random, well over an hour.
      expect(secondsLeft).toBeGreaterThan(60 * 60);
    });

    it("never lengthens the delay: with no active boosters the cap still applies", function() {
      // No active normal boosters -> normal delay is just the 15-45 min random,
      // but the short re-check must still shorten it to <= 8 min.
      MockHelper.mockBoosterInventory({ normal: [] });
      Booster.scheduleNextEquipCheck(true);
      const secondsLeft = getSecondsLeft('nextAutoEquipBoosterTime');
      expect(secondsLeft).toBeGreaterThan(0);
      expect(secondsLeft).toBeLessThanOrEqual(8 * 60);
    });
  });

  describe("autoEquipBoosters equippable-mythic scheduling (issue 1781)", function() {
    // End-to-end: when a wanted mythic booster is still equippable (owned, not
    // equipped, usable free slot) but was not equipped this cycle (e.g. equip
    // cooldown), the next auto-equip check must be scheduled soon rather than
    // tied to the normal boosters' 3h runtime.
    const TEST_SEASON_MASTERY = {id_item: "638", identifier: "MB9", name: "Seasons mastery emblem", rarity: "mythic"};
    let scheduleSpy: jest.SpyInstance;

    beforeEach(function() {
      MockHelper.mockDomain();
      unsafeWindow.shared!.general!.hh_ajax = jest.fn((_p: unknown, cb: (d: unknown) => void) => cb({ success: true })) as (...args: unknown[]) => unknown;
      // Market data present + fresh, so autoEquipBoosters does not bail out to
      // the market-navigation guards.
      setupBoosterIdMap([TEST_GINSENG, TEST_SANDALWOOD, TEST_SEASON_MASTERY]);
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_haveBooster", '{"MB9":1}');
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_boosterStatusLastUpdate", String(Date.now()));
      // No mythic equipped, one normal booster with ~3h left.
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }], mythic: [] });
      // Mythic wanted, normal-slot auto-equip off (mythic-only path).
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB9');
      MockHelper.mockSetting('autoEquipBoosters', 'false');
      scheduleSpy = jest.spyOn(Booster, 'scheduleNextEquipCheck').mockImplementation(() => {});
    });
    afterEach(function() {
      scheduleSpy.mockRestore();
      clearTimer('nextBoosterEquipTime');
    });

    it("schedules a soon re-check when the wanted mythic is only blocked by the equip cooldown", async function() {
      setTimer('nextBoosterEquipTime', 300); // equip on cooldown -> mythic not equipped this cycle
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(true, expect.any(Boolean));
    });

    it("does not shorten when the wanted booster is not in inventory", async function() {
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_haveBooster", '{}');
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(false, expect.any(Boolean));
    });

    it("does not shorten when all 5 mythic slots are taken", async function() {
      setTimer('nextBoosterEquipTime', 300); // block the equip so only slot accounting decides
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }], mythic: ['MB3', 'MB4', 'MB5', 'MB10', 'MB11'] });
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(false, expect.any(Boolean));
    });

    it("does not shorten when the only free slot is reserved for Sandalwood", async function() {
      MockHelper.mockSetting('plusEventMythic', 'true');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'true');
      // 4 of 5 slots taken, MB1 not equipped -> last slot reserved for Sandalwood.
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }], mythic: ['MB3', 'MB4', 'MB5', 'MB10'] });
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(false, expect.any(Boolean));
    });

    it("shortens under active Sandalwood when a free slot remains for the wanted booster", async function() {
      MockHelper.mockSetting('plusEventMythic', 'true');
      MockHelper.mockSetting('plusEventMythicSandalWood', 'true');
      setTimer('nextBoosterEquipTime', 300); // equip blocked this cycle -> MB9 stays wanted
      // MB1 equipped by Sandalwood, plenty of free slots left for MB9.
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }], mythic: ['MB1'] });
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(true, expect.any(Boolean));
    });

    it("does not shorten once every wanted mythic has just been equipped", async function() {
      // No cooldown: MB9 is owned and a slot is free, so it equips this
      // cycle -> nothing wanted remains -> normal (long) schedule.
      clearTimer('nextBoosterEquipTime');
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(false, expect.any(Boolean));
    });

    it("does not shorten when owned-but-wanted codes have no free slot left after the pass", async function() {
      // 4 of 5 slots taken, list has two owned codes: MB9 fills the last
      // slot, MB2 stays wanted but no usable slot remains -> long schedule.
      clearTimer('nextBoosterEquipTime');
      MockHelper.mockSetting('autoEquipMythicBooster', 'MB9;MB2');
      sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_haveBooster", '{"MB9":1,"MB2":1}');
      MockHelper.mockBoosterInventory({ normal: [{ identifier: 'B1', secondsLeft: 3 * 3600 }], mythic: ['MB3', 'MB4', 'MB5', 'MB10'] });
      await Booster.autoEquipBoosters();
      expect(scheduleSpy).toHaveBeenCalledWith(false, expect.any(Boolean));
    });
  });

});
