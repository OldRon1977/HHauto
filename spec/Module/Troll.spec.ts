import { getSecondsLeft, setTimer, clearTimer } from '../../src/core/timers/timers';
import { Troll } from '../../src/Module/Troll';
import { Harem } from '../../src/Module/harem/Harem';
import { HHStoredVarPrefixKey } from '../../src/config/HHStoredVars';
import { SK, TK } from '../../src/config/StorageKeys';
import { EventGirl } from '../../src/model/EventGirl';
import { LoveRaid } from '../../src/model/LoveRaid';
import { EventModule } from '../../src/Module/Events/EventModule';
import { LoveRaidManager } from '../../src/Module/Events/LoveRaidManager';
import { MockHelper } from '../testHelpers/MockHelpers';
import { getStoredValue } from '../../src/core/storage/storage';
import type { KKHero } from '../../src/game/types/KKHero';

describe("Troll module", function () {

    beforeEach(() => {
        MockHelper.mockDomain('www.hentaiheroes.com');
        unsafeWindow.shared!.Hero = {
            name: "TOTO",
            infos: {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            },
            energies: {
                fight: {
                    amount: 15,
                    max_regen_amount: 20,
                    max_amount: 200,
                    next_refresh_ts: 1019,
                    seconds_per_point: 1800
                }
            },
            currencies: { hard_currency: 500 }
        } as unknown as KKHero;
        unsafeWindow.hh_prices = {
            fight_cost_per_minute: 0.36
        };
    });

    afterEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        jest.restoreAllMocks();
    });

    describe("canBuyFight", function () {
        it("default", function () {
            const canBuy = Troll.canBuyFight({} as EventGirl);
            expect(canBuy.canBuy).toBeFalsy();
            expect(canBuy.event_mythic).toBe("false");
            expect(canBuy.type).toBe("fight");
        });
        describe("Event girl", function () {
            it("allows buying 20 fights when event buy settings are enabled", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombat, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombTimer, '1');
                localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
                setTimer('eventGoing', 1000);
                unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
                unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

                const eventGirl = { girl_id: 1, is_mythic: false, shards: 90, troll_id: 1 } as EventGirl;
                const canBuy = Troll.canBuyFight(eventGirl, false);

                expect(canBuy.canBuy).toBeTruthy();
                expect(canBuy.event_mythic).toBe("false");
                expect(canBuy.max).toBe(20);
                expect(canBuy.toBuy).toBe(20);
            });

            it("allows buying 50 fights when min shards and x50 settings are enabled", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombat, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombTimer, '1');
                localStorage.setItem(HHStoredVarPrefixKey + SK.useX50Fights, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.minShardsX50, '20');
                localStorage.setItem(HHStoredVarPrefixKey + SK.useX50FightsAllowNormalEvent, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
                setTimer('eventGoing', 1000);
                unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
                unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

                const eventGirl = { girl_id: 1, is_mythic: false, shards: 0, troll_id: 1 } as EventGirl;
                const canBuy = Troll.canBuyFight(eventGirl);

                expect(canBuy.canBuy).toBeTruthy();
                expect(canBuy.max).toBe(50);
                expect(canBuy.toBuy).toBe(50);
            });

            it("blocks x50 for a non-mythic girl when AllowNormalEvent is off, falling back to x20", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombat, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombTimer, '1');
                localStorage.setItem(HHStoredVarPrefixKey + SK.useX50Fights, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.minShardsX50, '20');
                // useX50FightsAllowNormalEvent intentionally NOT set.
                localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
                setTimer('eventGoing', 1000);
                unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
                unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

                const eventGirl = { girl_id: 1, is_mythic: false, shards: 0, troll_id: 1 } as EventGirl;
                const canBuy = Troll.canBuyFight(eventGirl);

                // x50 gate fails (non-mythic + AllowNormalEvent off) -> x20 fallback.
                expect(canBuy.canBuy).toBeTruthy();
                expect(canBuy.max).toBe(20);
                expect(canBuy.toBuy).toBe(20);
            });
        });
        describe("Mythic event girl", function () {
            it("allows buying 20 fights for mythic event girl", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.plusEventMythic, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyMythicCombat, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyMythicCombTimer, '1');
                localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
                setTimer('eventMythicGoing', 1000);
                unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
                unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

                const eventGirl = { girl_id: 1, is_mythic: true, shards: 50, troll_id: 3 } as EventGirl;
                const canBuy = Troll.canBuyFight(eventGirl);

                expect(canBuy.canBuy).toBeTruthy();
                expect(canBuy.event_mythic).toBe("true");
                expect(canBuy.max).toBe(20);
                expect(canBuy.toBuy).toBe(20);
            });

            it("allows x50 for a mythic girl without AllowNormalEvent set", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.plusEventMythic, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyMythicCombat, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyMythicCombTimer, '1');
                localStorage.setItem(HHStoredVarPrefixKey + SK.useX50Fights, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.minShardsX50, '20');
                // useX50FightsAllowNormalEvent NOT set: mythic must bypass that gate.
                localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
                setTimer('eventMythicGoing', 1000);
                unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
                unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

                const eventGirl = { girl_id: 1, is_mythic: true, shards: 0, troll_id: 3 } as EventGirl;
                const canBuy = Troll.canBuyFight(eventGirl);

                expect(canBuy.canBuy).toBeTruthy();
                expect(canBuy.event_mythic).toBe("true");
                expect(canBuy.max).toBe(50);
                expect(canBuy.toBuy).toBe(50);
            });
        });
        describe("Mythic + event girl", function () {
            it("does not allow buying when kobans are insufficient", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombat, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.buyCombTimer, '1');
                localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '9999');
                setTimer('eventGoing', 1000);
                unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1 } as KKHero["currencies"];
                MockHelper.mockEnergiesFight(0, 15);

                const eventGirl = { girl_id: 1, is_mythic: false, shards: 50, troll_id: 1 } as EventGirl;
                const canBuy = Troll.canBuyFight(eventGirl);

                expect(canBuy.canBuy).toBeFalsy();
            });
        });
    });

    describe("canBuyFightForRaid", function () {
        // pricePerFight = seconds_per_point (1800, from beforeEach) *
        // (hh_prices.fight_cost_per_minute (0.36) / 60) = 10.8 per fight.
        // All buy-gated (kobanUsing) settings are inert unless the master
        // Setting_spendKobans0 switch is "true" (see StorageHelper.getStoredValue).
        function baseRaid(overrides: Partial<LoveRaid> = {}): LoveRaid {
            return {
                id_girl: 5,
                trollId: 1,
                girl_shards: 0,
                seconds_until_event_end: 1000,
                ...overrides,
            } as LoveRaid;
        }

        function enableRaidBuying() {
            jest.spyOn(LoveRaidManager, "isAnyActivated").mockReturnValue(true);
            localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.buyLoveRaidCombat, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
            unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
            unsafeWindow.shared!.Hero!.energies.fight.amount = 0;
        }

        it("default", function () {
            const canBuy = Troll.canBuyFightForRaid({} as LoveRaid);
            expect(canBuy.canBuy).toBeFalsy();
            expect(canBuy.type).toBe("fight");
        });

        it("returns false when buyLoveRaidCombat is not enabled", function () {
            jest.spyOn(LoveRaidManager, "isAnyActivated").mockReturnValue(true);
            localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
            unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
            unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

            const canBuy = Troll.canBuyFightForRaid(baseRaid(), false);
            expect(canBuy.canBuy).toBeFalsy();
        });

        it("returns false when no raid mode is activated", function () {
            jest.spyOn(LoveRaidManager, "isAnyActivated").mockReturnValue(false);
            localStorage.setItem(HHStoredVarPrefixKey + SK.spendKobans0, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.buyLoveRaidCombat, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.kobanBank, '0');
            unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1000 } as KKHero["currencies"];
            unsafeWindow.shared!.Hero!.energies.fight.amount = 0;

            const canBuy = Troll.canBuyFightForRaid(baseRaid(), false);
            expect(canBuy.canBuy).toBeFalsy();
        });

        it("allows buying 50 fights when min shards and x50 settings are enabled", function () {
            enableRaidBuying();
            localStorage.setItem(HHStoredVarPrefixKey + SK.useX50Fights, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.minShardsX50, '20');

            // girl_shards 0 -> remainingShards 100 >= minShardsX50; the raid x50
            // path needs no AllowNormalEvent gate (unlike canBuyFight).
            const canBuy = Troll.canBuyFightForRaid(baseRaid({ girl_shards: 0 }));
            expect(canBuy.canBuy).toBeTruthy();
            expect(canBuy.max).toBe(50);
            expect(canBuy.toBuy).toBe(50);
        });

        it("falls back to the x20 path and preserves the max/toBuy mismatch quirk", function () {
            enableRaidBuying();
            // x50 disabled -> fallback path. autoBuy 30 drives eventAutoBuy=30.
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoBuyLoveRaidTrollNumber, '30');

            const canBuy = Troll.canBuyFightForRaid(baseRaid({ girl_shards: 0 }));
            expect(canBuy.canBuy).toBeTruthy();
            // Documented quirk (Troll review I5/F2): max stays the 20 constant
            // while toBuy/price use eventAutoBuy (30). Pinned so the I5 refactor
            // preserves it byte-for-byte.
            expect(canBuy.max).toBe(20);
            expect(canBuy.toBuy).toBe(30);
            expect(canBuy.price).toBeCloseTo(10.8 * 30, 5);
        });

        it("returns false when kobans are insufficient", function () {
            enableRaidBuying();
            unsafeWindow.shared!.Hero!.currencies = { hard_currency: 1 } as KKHero["currencies"];

            const canBuy = Troll.canBuyFightForRaid(baseRaid({ girl_shards: 0 }));
            expect(canBuy.canBuy).toBeFalsy();
        });

        it("returns false when the girl is already won (shards >= 100)", function () {
            enableRaidBuying();

            const canBuy = Troll.canBuyFightForRaid(baseRaid({ girl_shards: 100 }), false);
            expect(canBuy.canBuy).toBeFalsy();
        });
    });

    describe("getLastTrollIdAvailable", function () {
        it("returns world - 1 for main adventure when no mapping", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            const result = Troll.getLastTrollIdAvailable(false);
            expect(result).toBe(4);
        });

        it("returns world - 1 for different world levels", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 10, choices_adventure: 0 },
                hc_confirm: false
            };
            const result = Troll.getLastTrollIdAvailable(false);
            expect(result).toBe(9);
        });

        it("returns 0 for world 1", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 1, choices_adventure: 0 },
                hc_confirm: false
            };
            const result = Troll.getLastTrollIdAvailable(false);
            expect(result).toBe(0);
        });

        it("uses explicit id_world parameter when provided", function () {
            const result = Troll.getLastTrollIdAvailable(false, 8);
            expect(result).toBe(7);
        });

        it("falls back to Hero id_world when explicit id_world is 0 or negative", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 6, choices_adventure: 0 },
                hc_confirm: false
            };
            const result = Troll.getLastTrollIdAvailable(false, 0);
            expect(result).toBe(5);
        });
    });

    describe("getTrollSelectedIndex", function () {
        it("returns -1 when no setting is stored", function () {
            const result = Troll.getTrollSelectedIndex();
            expect(result).toBe(-1);
        });

        it("returns the numeric value when a valid index is stored", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '5');
            const result = Troll.getTrollSelectedIndex();
            expect(result).toBe(5);
        });

        it("returns -1 for NaN stored value", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, 'abc');
            const result = Troll.getTrollSelectedIndex();
            expect(result).toBe(-1);
        });
    });

    describe("isEnabled", function () {
        it("returns true when isEnabledTrollBattle is true and id_world > 0", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            // ConfigHelper.getHHScriptVars("isEnabledTrollBattle") returns true for HH domain
            expect(Troll.isEnabled()).toBeTruthy();
        });

        it("returns false when id_world is 0", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 0, choices_adventure: 0 },
                hc_confirm: false
            };
            expect(Troll.isEnabled()).toBeFalsy();
        });
    });

    describe("isTrollFightActivated", function () {
        it("returns false when no battle settings are enabled", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            expect(Troll.isTrollFightActivated()).toBeFalsy();
        });

        it("returns true when autoTrollBattle is enabled", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            expect(Troll.isTrollFightActivated()).toBeTruthy();
        });

        it("returns true when plusEvent is enabled", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
            expect(Troll.isTrollFightActivated()).toBeTruthy();
        });

        it("returns true when plusEventMythic is enabled", function () {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            localStorage.setItem(HHStoredVarPrefixKey + SK.plusEventMythic, 'true');
            expect(Troll.isTrollFightActivated()).toBeTruthy();
        });
    });

    describe("getTrollWithGirls -- only the full harem may answer (issue #1864)", function () {
        // Every id missing from the dictionary counts as "girl still to win",
        // so a partial list reports the maximum for every troll. The home page
        // serves such a list and used to overwrite the correct count taken on
        // the harem page.
        const cacheHaremSize = (count: number) =>
            localStorage.setItem(
                HHStoredVarPrefixKey + TK.HaremSize,
                JSON.stringify({ count, count_date: Date.now() }));
        const dictionaryOf = (size: number, ownedIds: string[] = []) => {
            const map = new Map<string, { shards: number }>();
            ownedIds.forEach(id => map.set(id, { shards: 100 }));
            for (let i = map.size; i < size; i++) map.set("filler" + i, { shards: 100 });
            return map;
        };

        it("refuses a list shorter than the cached harem size", function () {
            cacheHaremSize(680);
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

            expect(Troll.getTrollWithGirls()).toEqual([]);
        });

        it("refuses an empty list", function () {
            cacheHaremSize(680);

            expect(Troll.getTrollWithGirls()).toEqual([]);
        });

        it("counts against a list that is at least the cached harem size", function () {
            cacheHaremSize(10);
            // The three main girls of troll 1 on hentaiheroes are 8, 9 and 10.
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(10, ['8', '9', '10']));

            const counts = Troll.getTrollWithGirls();

            expect(counts.length).toBeGreaterThan(0);
            expect(counts[0]).toBe(2); // troll 1: the two extra girls are still missing
        });

        it("accepts any list while no harem size is cached", function () {
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

            expect(Troll.getTrollWithGirls().length).toBeGreaterThan(0);
        });

        // On hentaiheroes trolls 20 (Arthur) and 21 (Venam Kharney) belong to a
        // side adventure; trollGirlsID holds placeholders for them and the real
        // girls live in sideTrollGirlsID. Issue #1875.
        it("leaves the side-troll slots empty on the main adventure", function () {
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

            const counts = Troll.getTrollWithGirls();

            expect(counts[19]).toBe(0); // troll 20, Arthur
            expect(counts[20]).toBe(0); // troll 21, Venam Kharney
        });

        it("counts the side-troll girls on a side adventure", function () {
            unsafeWindow.shared!.Hero!.infos.questing = { id_world: 22, choices_adventure: 1 };
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

            const counts = Troll.getTrollWithGirls();

            expect(counts[19]).toBe(4); // troll 20: four girls, none owned
            expect(counts[20]).toBe(3); // troll 21: three girls, none owned
        });

        it("counts Stheno's girls in world 25", function () {
            unsafeWindow.shared!.Hero!.infos.questing = { id_world: 25, choices_adventure: 0 };
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

            expect(Troll.getTrollWithGirls()[22]).toBe(3); // troll 23, Stheno
        });

        it("counts troll 25's girls in world 27", function () {
            unsafeWindow.shared!.Hero!.infos.questing = { id_world: 27, choices_adventure: 0 };
            jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

            expect(Troll.getTrollWithGirls()[24]).toBe(3); // troll 25, Cunt City Police
        });

        // A user log: the size was cached as 24 on /waifu.html, the list
        // getGirlsList() handed over held 22, and with no stored snapshot the
        // troll handler reloaded the waifu page every four seconds.
        describe("on the waifu page", function () {
            const pageGlobals = () => unsafeWindow as unknown as { girls_data_list?: unknown };

            afterEach(() => {
                delete pageGlobals().girls_data_list;
            });

            it("counts from the page's own list, whatever getGirlsList() returns", function () {
                MockHelper.mockPage('waifu');
                cacheHaremSize(30);
                jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));
                pageGlobals().girls_data_list = [
                    { id_girl: 8, shards: 100 }, { id_girl: 9, shards: 100 }, { id_girl: 10, shards: 100 },
                    ...Array.from({ length: 21 }, (_, i) => ({ id_girl: 5000 + i, shards: 100 })),
                ];

                const counts = Troll.getTrollWithGirls();

                expect(counts.length).toBeGreaterThan(0);
                expect(counts[0]).toBe(2); // troll 1: the two extra girls are still missing
            });

            it("falls back to getGirlsList() and its size check when the page has no list", function () {
                MockHelper.mockPage('waifu');
                cacheHaremSize(30);
                jest.spyOn(Harem, 'getGirlsList').mockReturnValue(dictionaryOf(6));

                expect(Troll.getTrollWithGirls()).toEqual([]);
            });
        });
    });

    describe("getTrollIdToFight", function () {
        beforeEach(() => {
            unsafeWindow.shared!.Hero!.infos = {
                level: 500,
                questing: { id_world: 5, choices_adventure: 0 },
                hc_confirm: false
            };
            // Mock event functions to return empty/no-event defaults
            jest.spyOn(EventModule, 'getEventGirl').mockReturnValue({} as EventGirl);
            jest.spyOn(EventModule, 'getEventMythicGirl').mockReturnValue({} as EventGirl);
            jest.spyOn(LoveRaidManager, 'isAnyActivated').mockReturnValue(false);
            jest.spyOn(LoveRaidManager, 'isActivated').mockReturnValue(false);
            jest.spyOn(LoveRaidManager, 'filterByRaidStars').mockReturnValue([]);
        });

        it("returns last troll when autoTrollBattle enabled and no events", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            const TTF = Troll.getTrollIdToFight(false);
            // lastTrollIdAvailable = id_world - 1 = 4
            expect(TTF).toBe(4);
        });

        it("rebuilds trollWithGirls from the current harem, ignoring a stale cache (issue #1780)", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '99'); // last troll with girl
            // Stale snapshot from earlier in the session: every troll still flagged
            // as having unfinished girls.
            sessionStorage.setItem(HHStoredVarPrefixKey + TK.trollWithGirls, JSON.stringify([1, 1, 1, 1, 1]));
            // Current harem: all troll girls owned -> fresh snapshot is all zeros.
            jest.spyOn(Troll, 'getTrollWithGirls').mockReturnValue([0, 0, 0, 0, 0]);

            const TTF = Troll.getTrollIdToFight(false);

            // Fresh snapshot wins over the stale cache: no troll target left, so
            // the caller (e.g. Love Raids) gets its turn instead of re-fighting a
            // fully-farmed troll.
            expect(TTF).toBe(0);
        });

        it("uses the freshly rebuilt trollWithGirls to pick the last troll that still has a girl", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '99'); // last troll with girl
            sessionStorage.setItem(HHStoredVarPrefixKey + TK.trollWithGirls, JSON.stringify([0, 0, 0, 0, 0]));
            // Fresh harem: only troll 3 still has an unfinished girl.
            jest.spyOn(Troll, 'getTrollWithGirls').mockReturnValue([0, 0, 1, 0, 0]);

            const TTF = Troll.getTrollIdToFight(false);

            expect(TTF).toBe(3);
        });

        it("does not send itself to the waifu page it is already on", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '98'); // first troll with girl
            MockHelper.mockPage('waifu');
            // No stored snapshot, and a list the size check refuses.
            jest.spyOn(Troll, 'getTrollWithGirls').mockReturnValue([]);

            const TTF = Troll.getTrollIdToFight(false);

            expect(TTF).toBe(0);
            expect(getStoredValue(HHStoredVarPrefixKey + TK.autoLoop)).not.toBe('false');
        });

        it("holds the way back to the waifu page after it gave no list", function () {
            // Measured 2026-09-11: waifu (no list) -> handleGoHome -> home ->
            // "Need girls list" -> waifu, every ~14 s.
            const { clearTimer } = require("../../src/core/timers/timers");
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '98');
            jest.spyOn(Troll, 'getTrollWithGirls').mockReturnValue([]);
            try {
                MockHelper.mockPage('waifu');
                Troll.getTrollIdToFight(false);

                MockHelper.mockPage('home');
                const TTF = Troll.getTrollIdToFight(false);

                expect(TTF).toBe(0);
                expect(getStoredValue(HHStoredVarPrefixKey + TK.autoLoop)).not.toBe('false');
            } finally {
                clearTimer(Troll.WAIFU_LIST_RETRY_TIMER);
            }
        });

        it("returns custom troll index when autoTrollSelectedIndex set (1-97)", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '3');
            const TTF = Troll.getTrollIdToFight(false);
            expect(TTF).toBe(3);
        });

        it("returns 0 when no troll battle enabled and no events active", function () {
            // All settings off
            const TTF = Troll.getTrollIdToFight(false);
            expect(TTF).toBe(0);
        });

        it("returns event troll when plusEvent enabled and event active", function () {
            const eventGirl = {
                girl_id: 123, is_mythic: false, shards: 50,
                troll_id: 3, event_id: 'event_123'
            } as EventGirl;
            jest.spyOn(EventModule, 'getEventGirl').mockReturnValue(eventGirl);
            jest.spyOn(EventModule, 'isEventActive').mockReturnValue(true);

            localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
            // Timer eventGoing must exist and not be expired (!checkTimer returns true)
            setTimer('eventGoing', 5000);

            const TTF = Troll.getTrollIdToFight(false);
            expect(TTF).toBe(3);
        });

        it("mythic event has priority over normal event", function () {
            const eventGirl = {
                girl_id: 123, is_mythic: false, shards: 50,
                troll_id: 3, event_id: 'event_123'
            } as EventGirl;
            const mythicGirl = {
                girl_id: 456, is_mythic: true, shards: 30,
                troll_id: 2, event_id: 'event_456'
            } as EventGirl;
            jest.spyOn(EventModule, 'getEventGirl').mockReturnValue(eventGirl);
            jest.spyOn(EventModule, 'getEventMythicGirl').mockReturnValue(mythicGirl);
            jest.spyOn(EventModule, 'isEventActive').mockReturnValue(true);

            localStorage.setItem(HHStoredVarPrefixKey + SK.plusEvent, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.plusEventMythic, 'true');
            setTimer('eventGoing', 5000);
            setTimer('eventMythicGoing', 5000);

            const TTF = Troll.getTrollIdToFight(false);
            // Mythic has higher priority in the if-chain
            expect(TTF).toBe(2);
        });

        it("falls back to last troll when TTF exceeds lastTrollIdAvailable", function () {
            // Simulate a raid returning a locked troll
            jest.spyOn(LoveRaidManager, 'isAnyActivated').mockReturnValue(true);
            jest.spyOn(LoveRaidManager, 'isActivated').mockReturnValue(true);
            jest.spyOn(LoveRaidManager, 'getTrollRaids').mockReturnValue([
                { trollId: 99, id_girl: 888, girl_shards: 50, girlGrade: 3 } as LoveRaid
            ]);
            jest.spyOn(LoveRaidManager, 'getRaidToFight').mockReturnValue(
                { trollId: 99, id_girl: 888, girl_shards: 50, girlGrade: 3 } as LoveRaid
            );

            // Don't set autoTrollBattle — events/raids only mode
            // TTF=99 > lastTrollIdAvailable=4, so it resets and returns 0
            const TTF = Troll.getTrollIdToFight(false);
            expect(TTF).toBe(0);
        });

        it("returns last troll when autoTrollBattle enabled and selected index is -1 (default)", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            // autoTrollSelectedIndex defaults to -1 (not set)
            const TTF = Troll.getTrollIdToFight(false);
            expect(TTF).toBe(4);
        });

        it("uses autoTrollBattleSaveQuest to force last troll", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '2');
            sessionStorage.setItem(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest, 'true');

            // With logging=true, autoTrollBattleSaveQuest overrides to lastTrollIdAvailable
            const TTF = Troll.getTrollIdToFight(true);
            expect(TTF).toBe(4);
        });

        // Measured 2026-09-09 on a world-4 account with autoTrollBattle off:
        // a quest step demanded a battle, handleQuest set
        // autoTrollBattleSaveQuest and called doBossBattle, and this function
        // answered 0 -- every branch that sets a target was gated on
        // autoTrollBattle. The quest never moved again. The quest's own demand
        // is the reason to fight here, the same way isTrollFightActivated()
        // already treats it.
        describe("a quest that demands a battle, with troll farming switched off", function () {

            it("fights the last available troll", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'false');
                sessionStorage.setItem(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest, 'true');

                // lastTrollIdAvailable = id_world - 1 = 4
                expect(Troll.getTrollIdToFight(false)).toBe(4);
            });

            it("still skips world 1, where no troll is unlocked", function () {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 1, choices_adventure: 0 };
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'false');
                sessionStorage.setItem(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest, 'true');

                expect(Troll.getTrollIdToFight(false)).toBe(0);
            });

            it("does not fight when no quest is waiting on a battle", function () {
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'false');
                sessionStorage.setItem(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest, 'false');

                expect(Troll.getTrollIdToFight(false)).toBe(0);
            });
        });

        // What a side troll's pre-battle page said, as probeTroll stores it.
        const probed = (answers: Record<number, boolean>, at = Date.now()) => {
            const seen: Record<string, { open: boolean, at: number }> = {};
            for (const [id, open] of Object.entries(answers)) seen[id] = { open, at };
            sessionStorage.setItem(HHStoredVarPrefixKey + TK.sideTrollsOpen, JSON.stringify(seen));
        };
        let fetchMock: jest.Mock;
        beforeEach(() => {
            // Never answers unless a test says so.
            fetchMock = jest.fn(() => new Promise(() => {}));
            (globalThis as { fetch?: unknown }).fetch = fetchMock;
            Troll.trollProbe = null;
        });
        afterEach(() => {
            delete (globalThis as { fetch?: unknown }).fetch;
            Troll.trollProbe = null;
        });

        // Issue #1875: on world 24 the last available troll is 22, so a side
        // troll (20, 21) passes the unlock check. Navigating there gets
        // "Troll not available yet!" from the game and the run loops.
        describe("side trolls on the main adventure", function () {
            const world24 = () => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 24, choices_adventure: 0 };
            };

            it("does not pick a side troll the game has not opened from a trollWithGirls snapshot", function () {
                world24();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '99');
                // The snapshot from the reported log: troll 22 is finished, the
                // last non-zero slot is troll 21, a side troll.
                jest.spyOn(Troll, 'getTrollWithGirls').mockReturnValue(
                    [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 1, 3, 0]);

                // The last troll with girls the main adventure can open: 18.
                expect(Troll.getTrollIdToFight(false)).toBe(18);
            });

            it("falls back to the last available troll when the selected side troll is closed", function () {
                world24();
                probed({ 21: false });
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '21');

                expect(Troll.getTrollIdToFight(false)).toBe(22);
                expect(fetchMock).not.toHaveBeenCalled();
            });

            it("keeps the side troll while the player is on that side adventure", function () {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 23, choices_adventure: 1 };
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '21');

                expect(Troll.getTrollIdToFight(false)).toBe(21);
                expect(fetchMock).not.toHaveBeenCalled();
            });
        });

        // Issue #1940: Stheno (troll 23) lives in "Monster Dames & Castles",
        // world 25. Measured: questing there reads {id_world: 25,
        // choices_adventure: 0}; troll 22 stays "Troll not available yet!" for
        // a world-5 account inside world 25. A player's log: on the main
        // adventure the script fought Daddy instead, and Stheno was then
        // fought by hand from the main adventure.
        describe("Stheno and Monster Dames & Castles", function () {
            const world24 = () => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 24, choices_adventure: 0 };
            };
            const world25 = () => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 25, choices_adventure: 0 };
            };

            it("tells world 25 from the main adventure although choices_adventure is 0", function () {
                world25();
                expect(Troll.isMainAdventure()).toBe(false);
                expect(Troll.getLastTrollIdAvailable(false)).toBe(23);
                expect(Troll.getReachedSideTrolls()).toEqual([23]);
            });

            it("fights Stheno as the latest troll in world 25", function () {
                world25();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.getTrollIdToFight(false)).toBe(23);
            });

            it("asks the game and waits instead of fighting Daddy from the main adventure", function () {
                world24();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '23');

                expect(Troll.getTrollIdToFight(false)).toBe(-1);
                expect(fetchMock).toHaveBeenCalledTimes(1);
                expect(fetchMock.mock.calls[0][0]).toBe('/troll-pre-battle.html?id_opponent=23');
            });

            it("fights Stheno from the main adventure once the game has opened her", function () {
                world24();
                probed({ 23: true });
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '23');

                expect(Troll.getTrollIdToFight(false)).toBe(23);
            });

            it("falls back to the last main troll when the game has not opened her", function () {
                world24();
                probed({ 23: false });
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '23');

                expect(Troll.getTrollIdToFight(false)).toBe(22);
            });

            it("asks again an hour after a no", function () {
                probed({ 23: false }, Date.now() - Troll.SIDE_TROLL_RECHECK_MS - 1000);
                expect(Troll.getProbedTroll(23)).toBeUndefined();
            });

            it("reads an open troll off her pre-battle page", async function () {
                fetchMock.mockResolvedValue({ ok: true, text: async () => '<script>var opponent_fighter = {"player":{}};</script>' });
                Troll.probeTroll(23);
                await Troll.trollProbe;

                expect(Troll.getProbedTroll(23)).toBe(true);
            });

            it("reads a closed troll off the game's notice", async function () {
                fetchMock.mockResolvedValue({ ok: true, text: async () => '<body>Troll not available yet!</body>' });
                Troll.probeTroll(20);
                await Troll.trollProbe;

                expect(Troll.getProbedTroll(20)).toBe(false);
            });

            it("treats a fetch without an answer as no for a minute", async function () {
                fetchMock.mockRejectedValue(new Error('offline'));
                Troll.probeTroll(23);
                await Troll.trollProbe;

                expect(Troll.getProbedTroll(23)).toBe(false);
                const seen = JSON.parse(sessionStorage.getItem(HHStoredVarPrefixKey + TK.sideTrollsOpen) as string);
                expect(Date.now() - seen[23].at).toBeGreaterThan(Troll.SIDE_TROLL_RECHECK_MS - Troll.SIDE_TROLL_RETRY_MS - 1000);
            });

            it("fights Arthur from world 25 once the game has opened him", function () {
                world25();
                probed({ 20: true });
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '20');

                expect(Troll.getTrollIdToFight(false)).toBe(20);
            });

            it("bounds the main trolls by the stored main world while in world 25", function () {
                world25();
                localStorage.setItem(HHStoredVarPrefixKey + TK.MainWorld, '5');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '98');
                // Troll 6 still has girls but world 5 unlocks only up to troll 4.
                const snapshot = new Array(23).fill(0);
                snapshot[5] = 3;
                snapshot[22] = 3;
                jest.spyOn(Troll, 'getTrollWithGirls').mockReturnValue(snapshot);

                expect(Troll.isTrollAvailable(4)).toBe(true);
                expect(Troll.isTrollAvailable(6)).toBe(false);
                expect(Troll.getTrollIdToFight(false)).toBe(23);
            });
        });

        // Issue #1947: troll 25 lives in "MILF Mafia", world 27, the only world
        // of that adventure. Measured: questing there reads {id_world: 27,
        // choices_adventure: 0}; world 26 belongs to no adventure, troll 24 has
        // no pre-battle page and troll 26 is "Troll not available yet!".
        describe("Troll 25 and MILF Mafia", function () {
            const world27 = () => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 27, choices_adventure: 0 };
            };

            it("tells world 27 from the main adventure although choices_adventure is 0", function () {
                world27();
                expect(Troll.isMainAdventure()).toBe(false);
                expect(Troll.getLastTrollIdAvailable(false)).toBe(25);
                expect(Troll.getReachedSideTrolls()).toEqual([25]);
            });

            it("fights troll 25 as the latest troll in world 27", function () {
                world27();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.getTrollIdToFight(false)).toBe(25);
            });

            it("lists troll 25 as a side troll with a name", function () {
                expect(Troll.isSideTroll(25)).toBe(true);
                expect(Troll.getTrollName(25)).toBe("Cunt City Police");
            });

            it("asks the game before fighting troll 25 from the main adventure", function () {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 24, choices_adventure: 0 };
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '25');

                expect(Troll.getTrollIdToFight(false)).toBe(-1);
                expect(fetchMock.mock.calls[0][0]).toBe('/troll-pre-battle.html?id_opponent=25');
            });
        });

        // Issue #1964: troll 26 lives in "FutaPunk", world 28, the only world of
        // that adventure (adventures_data: id_world_first = id_world_last = 28,
        // with_choices 0). Its three girls come from world 28.
        describe("Troll 26 and FutaPunk", function () {
            const world28 = () => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 28, choices_adventure: 0 };
            };

            it("fights troll 26 as the latest troll in world 28", function () {
                world28();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.isMainAdventure()).toBe(false);
                expect(Troll.getTrollIdToFight(false)).toBe(26);
                expect(Troll.getTrollName(26)).toBe("Assaka Middle Management");
            });

            it("counts troll 26's girls in world 28", function () {
                world28();
                jest.spyOn(Harem, 'getWaifuPageGirlsList').mockReturnValue(new Map([['1', { shards: 100 }]]));

                expect(Troll.getTrollWithGirls()[25]).toBe(3);
            });
        });

        // Issue #1964 on Gay Pornstar Harem. Measured on a player's account:
        // the girls of trolls 1 to 9 come from worlds 2, 6, 7, 10, 11, 13, 16,
        // 17 and 18; worlds 3, 4, 5, 8, 9, 12, 14 and 15 are side adventures
        // without a troll, the player was inside world 15.
        describe("Gay Pornstar Harem", function () {
            beforeEach(() => MockHelper.mockDomain('www.gaypornstarharem.com'));
            const world = (id_world: number) => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world, choices_adventure: 0 };
            };

            it("knows Alex Chandler as the troll of world 18", function () {
                world(18);
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.getTrollIdToFight(false)).toBe(9);
                expect(Troll.getTrollName(9)).toBe("Alex Chandler");
            });

            it("maps the main worlds past the side adventures", function () {
                world(10);
                expect(Troll.getLastTrollIdAvailable(false)).toBe(4);
                world(13);
                expect(Troll.getLastTrollIdAvailable(false)).toBe(6);
            });

            it("takes the latest main troll from the stored main world inside world 15", function () {
                world(15);
                localStorage.setItem(HHStoredVarPrefixKey + TK.MainWorld, '18');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.isMainAdventure()).toBe(false);
                expect(Troll.getTrollIdToFight(false)).toBe(9);
            });

            it("ignores a side world stored under the old key", function () {
                world(15);
                localStorage.setItem(HHStoredVarPrefixKey + 'Temp_MainAdventureWorldID', '15');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                // The game is being asked; nothing is fought in the meantime.
                expect(Troll.getTrollIdToFight(false)).toBe(0);
                expect(fetchMock.mock.calls[0][0]).toBe('/troll-pre-battle.html?id_opponent=5');
            });

            it("asks the game for the last open main troll without a stored main world", function () {
                world(15);
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                probed({ 5: true });
                expect(Troll.getLastTrollIdAvailable(false)).toBe(5);
                expect(fetchMock.mock.calls[0][0]).toBe('/troll-pre-battle.html?id_opponent=7');

                probed({ 5: true, 7: true, 8: true, 9: true });
                expect(Troll.getTrollIdToFight(false)).toBe(9);
            });

            it("stops below the first closed main troll", function () {
                world(15);
                probed({ 5: false, 2: true, 3: true, 4: false });

                expect(Troll.getLastTrollIdAvailable(false)).toBe(3);
                expect(Troll.isTrollAvailable(3)).toBe(true);
                expect(Troll.isTrollAvailable(4)).toBe(false);
            });

            it("picks Alex Chandler as the last troll with girls", function () {
                world(18);
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex, '99');
                jest.spyOn(Harem, 'getWaifuPageGirlsList').mockReturnValue(new Map([['1', { shards: 100 }]]));

                expect(Troll.getTrollWithGirls().length).toBe(9);
                expect(Troll.getTrollIdToFight(false)).toBe(9);
            });
        });

        // Issue #1964 on Trans Pornstar Harem: worlds 4, 10 and 12 are side
        // adventures without a troll; the player was inside world 12.
        describe("Trans Pornstar Harem", function () {
            beforeEach(() => MockHelper.mockDomain('www.transpornstarharem.com'));

            it("takes Rex & Kate from the stored main world inside world 12", function () {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 12, choices_adventure: 0 };
                localStorage.setItem(HHStoredVarPrefixKey + TK.MainWorld, '15');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.isMainAdventure()).toBe(false);
                expect(Troll.getTrollIdToFight(false)).toBe(11);
            });

            it("counts the girls of Rex & Kate", function () {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 15, choices_adventure: 0 };
                jest.spyOn(Harem, 'getWaifuPageGirlsList').mockReturnValue(new Map([['1', { shards: 100 }]]));

                expect(Troll.getTrollWithGirls()[10]).toBe(4);
            });
        });

        // Pornstar Harem: worlds 11, 12, 13, 15, 17, 19, 21, 22 and 25 are side
        // adventures without a troll (adventures_data); there are no trolls 10
        // and 16, and no troll's girls come from world 24.
        describe("Pornstar Harem", function () {
            beforeEach(() => MockHelper.mockDomain('www.pornstarharem.com'));
            const world = (id_world: number) => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world, choices_adventure: 0 };
            };

            it("takes the latest main troll from the stored main world inside world 21", function () {
                world(21);
                localStorage.setItem(HHStoredVarPrefixKey + TK.MainWorld, '29');
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.isMainAdventure()).toBe(false);
                expect(Troll.getTrollIdToFight(false)).toBe(20);
            });

            it("skips trolls 10 and 16 when asking the game", function () {
                world(11);
                const open: Record<number, boolean> = {};
                for (let id = 1; id <= 20; id++) if (id !== 10 && id !== 16) open[id] = true;
                probed(open);

                expect(Troll.getLastTrollIdAvailable(false)).toBe(20);
                expect(fetchMock).not.toHaveBeenCalled();
            });

            it("keeps troll 15 as the latest troll in world 24", function () {
                world(24);
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.isMainAdventure()).toBe(true);
                expect(Troll.getTrollIdToFight(false)).toBe(15);
            });
        });

        // A fresh account sits in world 1, where getLastTrollIdAvailable
        // returns id_world - 1 = 0 -- no troll is unlocked yet. Both fallbacks
        // used to replace that 0 with a hard-wired troll 1, and the game
        // answers "Troll not available yet!" on a page the script does not
        // initialise on. Measured 2026-09-09 on a level-5 account, world 1,
        // quest 7: the run sat on troll-pre-battle.html?id_opponent=1 for
        // minutes without moving.
        describe("world 1, before any troll is unlocked", function () {
            const world1 = () => {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 1, choices_adventure: 0 };
            };

            it("skips instead of falling back to troll 1", function () {
                world1();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.getLastTrollIdAvailable(false)).toBe(0);
                expect(Troll.getTrollIdToFight(false)).toBe(0);
            });

            it("does not fight even after the invalid-target retry", async function () {
                world1();
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
                // The retry guard is what used to force troll 1 on the second run.
                sessionStorage.setItem(HHStoredVarPrefixKey + TK.TrollInvalid, 'true');

                await expect(Troll.doBossBattle()).resolves.toBe(false);
            });

            it("still fights normally once a troll is unlocked", function () {
                unsafeWindow.shared!.Hero!.infos.questing = { id_world: 2, choices_adventure: 0 };
                localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');

                expect(Troll.getTrollIdToFight(false)).toBe(1);
            });
        });

        it("falls back to 1 when autoTrollBattle enabled but troll not in trollzList", function () {
            localStorage.setItem(HHStoredVarPrefixKey + SK.autoTrollBattle, 'true');
            // Set world very high so troll index won't be in trollzList
            (unsafeWindow.shared!.Hero!.infos.questing as { id_world: number }).id_world = 999;
            const TTF = Troll.getTrollIdToFight(false);
            // Should fallback to 1 because troll 998 is not in trollzList
            expect(TTF).toBe(1);
        });
    });
});
