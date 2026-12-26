import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { clearTimer, setTimer } from "../core/timers/timers";
import { gotoPage, safeReload } from "../game/PageNavigationService";
import { logHHAuto } from "../core/log/log";
import { onAjaxResponse } from "../game/ajax";
import { reportBattleAnswer } from "../mechanics/battleAnswer";
import type { BoosterItem } from "../mechanics/boosterInventory";
import { findBoosterItem, isBoosterInventoryKnown, isBoosterOwned, SANDALWOOD } from "../mechanics/boosterInventory";
import { equipBooster, isEquipOnCooldown } from "../mechanics/equipBooster";
import {
    areEquippedBoostersTrusted, readEquippedBoosters, storeConfirmedBoosters, storeEquippedBoosters,
} from "../mechanics/equippedBoosters";
import { closeGamePopup } from "../mechanics/gamePopup";
import { hasSandalwoodGirl, isSandalwoodAutomationActive, isSandalwoodWanted } from "../mechanics/sandalwood";
import { waitFor } from "../mechanics/waitFor";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { girlsToFight } from "../mechanics/eventGirls";
import { markEventStale } from "../mechanics/eventRegistry";
import { readStoredRaids, storeRaids } from "../mechanics/loveRaids";
import { MYTHIC_CODE_RE } from "./Booster.pure";
import { isSkinPhase, raidShardTotalAfterFight, shardTotalAfterFight, ShardDrop } from "../mechanics/girlSkins.pure";

/**
 * Keeps the equipped boosters current from the game's answers and equips
 * missing ones. The Sandalwood perfume of the troll fights is in
 * mechanics/sandalwood.ts.
 *
 * All methods are static. Booster state lives in browser storage, not on the class instance.
 */
export class Booster {
    /** Number of mythic booster slots the game offers (one equipped booster per kind). */
    static MYTHIC_SLOT_COUNT = 5;

    //all following lines credit:Tom208 OCD script
    static collectBoostersFromAjaxResponses () {
        onAjaxResponse(/(action|class)/, (response: any, opt: any, _xhr: any, _evt: any) => {
                (async function() {
                    const boosterStatus = readEquippedBoosters();

                    const searchParams = new URLSearchParams(opt.data)
                    const mappedParams = ['action', 'class', 'type', 'id_item', 'number_of_battles', 'battles_amount'].map(key => ({[key]: searchParams.get(key)})).reduce((a,b)=>Object.assign(a,b),{})
                    const {action, class: className, type, id_item, number_of_battles, battles_amount} = mappedParams
                    const {success, equipped_booster} = response

                    if (!success) {
                        return
                    }

                    if (action === 'market_equip_booster' && type === 'booster') {
                        const idItemParsed = parseInt(id_item || '')
                        const isMythic = idItemParsed >= 632

                        const boosterData = equipped_booster

                        if (boosterData) {
                            const clonedData = {...boosterData}

                            if (isMythic) {
                                boosterStatus.mythic.push(clonedData)
                                // Track max usages for Sandalwood on equip
                                if (clonedData.item?.identifier === 'MB1' && clonedData.usages_remaining != null) {
                                    setStoredValue(HHStoredVarPrefixKey+TK.sandalwoodMaxUsages, String(clonedData.usages_remaining));
                                    logHHAuto(`[SW-DEBUG] Sandalwood equipped via AJAX: usages_remaining=${clonedData.usages_remaining}, saved to TK.sandalwoodMaxUsages`);
                                }
                            } else {
                                boosterStatus.normal.push({...clonedData, endAt: clonedData.lifetime})
                            }

                            // The answer holds the same data as the slot on the market page.
                            storeConfirmedBoosters(boosterStatus);
                        }
                        return
                    }

                    let mythicUpdated = false
                    let sandalwoodEnded = false;

                    const sandalwood: any = boosterStatus.mythic.find((booster) => booster.item?.identifier === 'MB1');

                    // The girl's shard count comes back with every troll fight
                    // and is read here rather than only when a Sandalwood is
                    // equipped (#1843). Otherwise the stored count refreshes
                    // only on the next visit to the event page, and the script
                    // keeps fighting a girl it has already completed.
                    if (action === 'do_battles_trolls') {
                        Booster.updateEventGirlShards(response);
                        Booster.updateLoveRaidShards(response);
                    }
                    // A season raid girl drops in season fights, and her
                    // stored count has to move there too (#1926).
                    if (action === 'do_battles_seasons') {
                        Booster.updateLoveRaidShards(response);
                    }

                    if (sandalwood && action === 'do_battles_trolls') {
                        const isMultibattle = parseInt(number_of_battles||'') > 1
                        const dosesBeforeFight = sandalwood.usages_remaining;
                        logHHAuto(`[SW-DEBUG] AJAX do_battles_trolls: isMultibattle=${isMultibattle}, number_of_battles=${number_of_battles}, dosesBeforeFight=${dosesBeforeFight}`);
                        const {rewards} = response
                        if (rewards && rewards.data && rewards.data.shards) {
                            let dosesConsumed = 0
                            rewards.data.shards.forEach(({previous_value, value}: { previous_value: number; value: number }, idx: number) => {
                                const shardsDropped = value - previous_value;
                                logHHAuto(`[SW-DEBUG] shard drop[${idx}]: previous=${previous_value}, value=${value}, shardsDropped=${shardsDropped}`);
                                if (isMultibattle) {
                                    const isOdd = shardsDropped % 2 === 1;
                                    if (isOdd) {
                                        logHHAuto(`[SW-DEBUG] shard drop[${idx}]: ODD (${shardsDropped}) → Sandalwood expired mid-batch, all ${dosesBeforeFight} doses consumed`);
                                        dosesConsumed = dosesBeforeFight;
                                    } else {
                                        const dosesDelta = Math.floor(shardsDropped / 2);
                                        logHHAuto(`[SW-DEBUG] shard drop[${idx}]: EVEN (${shardsDropped}) → ${dosesDelta} doses consumed`);
                                        dosesConsumed += dosesDelta;
                                    }
                                } else {
                                    logHHAuto(`[SW-DEBUG] shard drop[${idx}]: single battle → 1 dose consumed`);
                                    dosesConsumed++
                                }
                            })
                            // Cap at doses available before fight
                            const uncappedDoses = dosesConsumed;
                            dosesConsumed = Math.min(dosesConsumed, dosesBeforeFight);
                            if (uncappedDoses !== dosesConsumed) {
                                logHHAuto(`[SW-DEBUG] dose cap applied: uncapped=${uncappedDoses}, capped=${dosesConsumed}`);
                            }
                            sandalwood.usages_remaining -= dosesConsumed
                            logHHAuto(`[SW-DEBUG] Sandalwood dose tracking: before=${dosesBeforeFight}, consumed=${dosesConsumed}, remaining=${sandalwood.usages_remaining}, ended=${sandalwood.usages_remaining <= 0}`);
                            mythicUpdated = true
                            sandalwoodEnded = sandalwood.usages_remaining <= 0;
                        }
                    }
                    if (Booster.applyMythicUsageDecrements(boosterStatus, { action, className, number_of_battles, battles_amount })) {
                        mythicUpdated = true;
                    }

                    boosterStatus.mythic = boosterStatus.mythic.filter(({usages_remaining}) => (usages_remaining ?? 0) > 0)

                    storeEquippedBoosters(boosterStatus);


                    try{
                        if (sandalwood && mythicUpdated && sandalwoodEnded) {
                            const isMultibattle = parseInt(number_of_battles||'') > 1
                            logHHAuto("[SW-DEBUG] sandalwood may be ended, need a new one");
                            if (isMultibattle && hasSandalwoodGirl()) {
                                // TODO go to market if sandalwood not ended, continue. If ended, buy a new one
                                gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
                            }
                        }
                    } catch(err) {
                        logHHAuto('Catch error during equip sandalwood for mythic' + err);
                    }

                    if (action === 'do_battles_trolls') {
                        reportBattleAnswer();
                    }
                })();
        })
    }

    /**
     * Live usage tracking for the mythic boosters whose consumption is a
     * plain per-action decrement (issue #1781). Unlike Sandalwood -- whose
     * consumption has to be derived from the shard drops in the battle
     * response, see collectBoostersFromAjaxResponses -- these boosters burn
     * one usage per battle of their game mode. Keeping the counters current
     * means an expired booster drops out of boosterStatus WITHOUT a market
     * visit: the equip logic sees the freed slot (and a remembered bonus
     * conflict clears) right away. MB6/MB10-MB12 have no known per-action
     * rule and stay market-scrape-only. Only entries with a numeric
     * usages_remaining are touched; everything else waits for the next
     * market scrape. Returns true when any counter changed.
     */
    static applyMythicUsageDecrements(
        boosterStatus: { mythic: any[] },
        params: { action?: string | null; className?: string | null; number_of_battles?: string | null; battles_amount?: string | null },
    ): boolean {
        const { action, className } = params;
        const battles = parseInt(params.number_of_battles || '');
        const teamBattles = parseInt(params.battles_amount || '');

        const costFor = (identifier: string): number => {
            switch (identifier) {
                case 'MB2': // All Mastery's Emblem: league AND season fights
                    return (action === 'do_battles_leagues' || action === 'do_battles_seasons') ? battles : 0;
                case 'MB3': // Headband of determination: pantheon + troll fights
                    return (action === 'do_battles_pantheon' || action === 'do_battles_trolls') ? battles : 0;
                case 'MB4': // Luxurious Watch: team battles
                    return className === 'TeamBattle' ? teamBattles : 0;
                case 'MB5': // Combative Cinnamon: season fights
                    return action === 'do_battles_seasons' ? battles : 0;
                case 'MB7': // Angels' semen scent: Place of Power starts
                    return (action === 'start' && className === 'TempPlaceOfPower') ? 1 : 0;
                case 'MB8': // Leagues mastery emblem: league fights
                    return action === 'do_battles_leagues' ? battles : 0;
                case 'MB9': // Seasons mastery emblem: season fights
                    return action === 'do_battles_seasons' ? battles : 0;
                default: // MB1 is shard-tracked; MB6/MB10-MB12 market-only.
                    return 0;
            }
        };

        let changed = false;
        for (const booster of boosterStatus.mythic) {
            if (typeof booster.usages_remaining !== 'number') continue;
            const cost = costFor(booster.item?.identifier ?? '');
            if (!Number.isFinite(cost) || cost <= 0) continue;
            booster.usages_remaining -= cost;
            changed = true;
            logHHAuto("Mythic usage tracking: " + booster.item?.identifier + " -" + cost + " -> " + booster.usages_remaining + " uses left.");
        }
        return changed;
    }

    static needBoosterStatusFromStore() {
        const isLeagueWithBooster = getStoredValue(HHStoredVarPrefixKey+SK.autoLeaguesBoostedOnly) === "true";
        const isSeasonWithBooster = getStoredValue(HHStoredVarPrefixKey+SK.autoSeasonBoostedOnly) === "true";
        const isPantheonWithBooster = getStoredValue(HHStoredVarPrefixKey+SK.autoPantheonBoostedOnly) === "true";
        const isAutoEquipBoosters = getStoredValue(HHStoredVarPrefixKey+SK.autoEquipBoosters) === "true";
        const isAutoEquipMythicBooster = Booster.parseMythicBoosterList().length > 0;
        return isLeagueWithBooster || isSeasonWithBooster || isPantheonWithBooster || isSandalwoodWanted() || isAutoEquipBoosters || isAutoEquipMythicBooster;
    }

    static parseEquipSlotConfig(): string[] {
        const raw = getStoredValue(HHStoredVarPrefixKey + SK.autoEquipBoostersSlots) || "B1;B1;B2;B4";
        const normalized = raw.replace(/,/g, ';');
        const slots = normalized.split(';').map((s: string) => s.trim().toUpperCase());
        if (slots.length < 1 || slots.length > 4 || !slots.every((s: string) => /^B[1-4]$/.test(s))) {
            logHHAuto("Auto-equip booster config invalid: " + raw + ", falling back to B1;B1;B2;B4");
            return ['B1', 'B1', 'B2', 'B4'];
        }
        return slots;
    }

    static getBoostersToEquip(): string[] {
        const slotConfig = Booster.parseEquipSlotConfig();
        const boosterStatus = readEquippedBoosters();
        const serverNow = getHHVars('server_now_ts');

        const activeBoosters = boosterStatus.normal.filter(
            (booster: any) => booster.endAt > serverNow
        );

        // All physical slots occupied — nothing can be equipped
        if (activeBoosters.length >= slotConfig.length) {
            return [];
        }

        const activeCountByIdentifier: Record<string, number> = {};
        activeBoosters.forEach((booster: any) => {
            const id = booster.item?.identifier;
            if (id) {
                activeCountByIdentifier[id] = (activeCountByIdentifier[id] || 0) + 1;
            }
        });

        const freeSlots = slotConfig.length - activeBoosters.length;
        const boostersToEquip: string[] = [];
        const remainingActive = { ...activeCountByIdentifier };

        for (const desiredId of slotConfig) {
            if ((remainingActive[desiredId] || 0) > 0) {
                remainingActive[desiredId]--;
            } else {
                boostersToEquip.push(desiredId);
            }
        }

        return boostersToEquip.slice(0, freeSlots);
    }

    /**
     * Returns the longest remaining time (in seconds) among the given active boosters.
     * If no activeBoosters are passed, reads from storage.
     */
    static getLongestBoosterRemainingSeconds(activeBoosters?: any[]): number {
        const now = Math.floor(nowMs() / 1000);
        if (!activeBoosters) {
            const boosterStatus = readEquippedBoosters();
            activeBoosters = boosterStatus.normal.filter((b: any) => b.endAt > now);
        }
        if (activeBoosters.length === 0) return 0;

        let longest = 0;
        for (const booster of activeBoosters) {
            const remaining = booster.endAt - now;
            if (remaining > longest) longest = remaining;
        }
        return Math.max(0, Math.floor(longest));
    }

    /**
     * Generates a random delay between 15 and 45 minutes (in seconds).
     * Added to booster expiry time to make auto-equip timing look human.
     */
    static getRandomEquipDelay(): number {
        return randomInterval(15 * 60, 45 * 60);
    }

    /**
     * Short re-check window (seconds) for still-equippable wanted mythics. Kept
     * below the ten minutes the stored list is trusted (areEquippedBoostersTrusted)
     * so a re-check does not force a fresh market visit every time, but far below
     * a normal booster's runtime so free mythic slots are filled promptly
     * instead of waiting for the normal boosters to expire (issue #1781).
     */
    static getMythicRecheckDelay(): number {
        return randomInterval(5 * 60, 8 * 60);
    }

    /**
     * Schedules the next auto-equip check based on the longest-running active booster
     * plus a random delay (15-45 min). If no boosters are active, schedules immediately
     * with just the random delay.
     *
     * When `mythicRecheckSoon` is true the delay is capped to a short window
     * (getMythicRecheckDelay): the mythic slots are an independent goal and must
     * not wait for the normal boosters to expire before they are filled.
     *
     * When `conflictWaiting` is true (a wanted mythic booster is blocked by a
     * remembered bonus conflict) the delay is capped to ~45-60 min: each check
     * refreshes boosterStatus from the market when stale, so an expired
     * clashing booster is noticed within the hour even when its expiry is not
     * live-tracked -- a safety net on top of applyMythicUsageDecrements.
     */
    static scheduleNextEquipCheck(mythicRecheckSoon = false, conflictWaiting = false): void {
        const longestRemaining = Booster.getLongestBoosterRemainingSeconds();
        const randomDelay = Booster.getRandomEquipDelay();
        const normalDelay = longestRemaining + randomDelay;

        let totalDelay = normalDelay;
        if (mythicRecheckSoon) {
            totalDelay = Math.min(normalDelay, Booster.getMythicRecheckDelay());
        } else if (conflictWaiting) {
            totalDelay = Math.min(normalDelay, randomInterval(45 * 60, 60 * 60));
        }

        if (mythicRecheckSoon && totalDelay < normalDelay) {
            logHHAuto("Auto-equip: Next check in " + Math.floor(totalDelay / 60)
                + " min (shortened: a wanted mythic booster is still equippable, not waiting for the normal boosters to expire).");
        } else if (conflictWaiting && totalDelay < normalDelay) {
            logHHAuto("Auto-equip: Next check in " + Math.floor(totalDelay / 60)
                + " min (capped: a wanted mythic booster waits on a bonus conflict; re-checking hourly).");
        } else {
            logHHAuto("Auto-equip: Next check in " + Math.floor(totalDelay / 60) + " min (booster expires in "
                + Math.floor(longestRemaining / 60) + " min + " + Math.floor(randomDelay / 60) + " min random delay).");
        }
        setTimer('nextAutoEquipBoosterTime', totalDelay);
    }

    /**
     * Main auto-equip entry point. First ensures market data is cached (navigates to
     * market if needed). Then equips all configured boosters that are missing from
     * active slots. Schedules the next check based on the longest active booster + random delay.
     */
    static async autoEquipBoosters(): Promise<boolean> {
        logHHAuto("Auto-equip: Cached boosterIdMap = " + getStoredValue(HHStoredVarPrefixKey + TK.boosterIdMap));
        logHHAuto("Auto-equip: Cached haveBooster (qty) = " + getStoredValue(HHStoredVarPrefixKey + TK.haveBooster));

        // The normal-slot auto-equip only runs when its own master switch is on.
        // The mythic-slot auto-equip is an independent setting (autoEquipMythicBooster).
        const normalAutoEquipOn = getStoredValue(HHStoredVarPrefixKey + SK.autoEquipBoosters) === "true";
        const mythicPriorityList = Booster.parseMythicBoosterList();

        // Ensure we have booster data from the market before trying to equip
        if (!isBoosterInventoryKnown()) {
            logHHAuto("Auto-equip: No booster data from market. Navigating to market first.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
            return true; // Signal busy — the market visit will cache the data, next loop will equip
        }

        // Also refresh boosterStatus if it's stale — another browser/tab may have changed
        // the equipped boosters. Without this, getBoostersToEquip() would use stale data
        // and repeatedly try to equip slots that are actually already occupied server-side.
        if (!areEquippedBoostersTrusted()) {
            logHHAuto("Auto-equip: boosterStatus is stale or missing. Navigating to market to refresh.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
            return true; // Signal busy — market visit will refresh boosterStatus via readBoostersFromMarket
        }

        // Fill free mythic slots with the boosters from the user's priority
        // list (one equipped booster per kind). This is independent of the
        // normal-slot config: it only ever fills free slots, never replaces an
        // equipped booster, and leaves MB1 plus one reserved slot to the
        // Sandalwood automation while that is active (see autoEquipMythicBoosters).
        const mythicEquipped = mythicPriorityList.length > 0 ? await Booster.autoEquipMythicBoosters(mythicPriorityList) : false;

        // The mythic slots are an independent goal. If a wanted booster is
        // still equippable (owned, not equipped, and a usable free slot left
        // after the Sandalwood reservation), the next check must come soon
        // rather than being tied to the normal boosters' runtime (issue #1781).
        // The inventory check keeps us from short-polling (and re-visiting the
        // market) for boosters we do not own. Computed AFTER the equip pass so
        // freshly equipped boosters count as done.
        const mythicWantedStillEquippable = Booster.hasEquippableMythicWanted(mythicPriorityList);

        // A wanted booster blocked by a remembered bonus conflict: cap the
        // next check at ~1h so the market refresh notices the clashing
        // booster's expiry even when it is not live-tracked.
        const mythicConflictWaiting = mythicPriorityList.some((id) => Booster.isMythicConflictRemembered(id));

        if (!normalAutoEquipOn) {
            // Only the mythic-slot auto-equip was requested — skip normal slots.
            Booster.scheduleNextEquipCheck(mythicWantedStillEquippable, mythicConflictWaiting);
            return mythicEquipped;
        }

        const boostersToEquip = Booster.getBoostersToEquip();
        if (boostersToEquip.length === 0) {
            logHHAuto("Auto-equip: All booster slots active.");
            Booster.scheduleNextEquipCheck(mythicWantedStillEquippable, mythicConflictWaiting);
            return mythicEquipped;
        }

        logHHAuto("Auto-equip: Need to equip " + boostersToEquip.length + " booster(s): " + boostersToEquip.join(', '));

        let anyEquipped = mythicEquipped;
        try {
            for (const nextBoosterId of boostersToEquip) {
                const boosterObj = findBoosterItem(nextBoosterId);
                if (!boosterObj) {
                    logHHAuto("Auto-equip: Could not resolve booster " + nextBoosterId + " from market data, skipping.");
                    continue;
                }

                if (!isBoosterOwned(boosterObj.identifier)) {
                    logHHAuto("Auto-equip: " + boosterObj.name + " (" + boosterObj.identifier + ") not in inventory, skipping.");
                    continue;
                }

                const equipped = await equipBooster(boosterObj);
                if (equipped) {
                    logHHAuto("Auto-equip: Successfully equipped " + boosterObj.name);
                    anyEquipped = true;
                } else {
                    logHHAuto("Auto-equip: Failed to equip " + boosterObj.name + ". Slot may be occupied.");
                    break;
                }
            }
        } catch (error) {
            logHHAuto("Auto-equip: Error during equip loop: " + error);
        } finally {
            // Always schedule next check, even on error
            Booster.scheduleNextEquipCheck(mythicWantedStillEquippable, mythicConflictWaiting);
        }
        return anyEquipped;
    }

    /**
     * Parses the mythic auto-equip setting into an ordered priority list of
     * booster identifiers (e.g. ["MB9", "MB2"]). The stored value is a
     * ";"-separated list of codes (MB1..MB12); surrounding whitespace is
     * trimmed, invalid codes are dropped, duplicates keep their first
     * position. An empty field means "off" and yields an empty list.
     *
     * The list is NOT capped at the number of slots: those are two different
     * numbers. The game has MYTHIC_SLOT_COUNT slots, while the list is a
     * preference order -- "take whichever of these I happen to own" -- so a
     * cap would silently drop the tail of a player's list. Order is priority;
     * the walk down the list stops when no slot is free.
     */
    static parseMythicBoosterList(): string[] {
        const raw = getStoredValue(HHStoredVarPrefixKey + SK.autoEquipMythicBooster);
        if (!raw || typeof raw !== "string" || raw.trim() === "") {
            return [];
        }
        const parsed = raw
            .split(";")
            .map((s: string) => s.trim().toUpperCase())
            .filter((s: string) => MYTHIC_CODE_RE.test(s));
        if (parsed.length === 0) {
            logHHAuto("Auto-equip mythic: no valid codes in '" + raw + "', treating as off.");
        }
        return [...new Set(parsed)];
    }

    /** Identifiers of the currently equipped mythic boosters (defensive against missing item data). */
    static getEquippedMythicIdentifiers(): Set<string> {
        const boosterStatus = readEquippedBoosters();
        return new Set(
            boosterStatus.mythic
                .map((b) => b.item?.identifier)
                .filter((id): id is string => !!id)
        );
    }

    /**
     * Number of mythic slots the priority-list auto-equip may fill right now:
     * MYTHIC_SLOT_COUNT minus the equipped mythics, minus one slot reserved for
     * the Sandalwood automation when it is active and MB1 is not equipped yet
     * (Sandalwood has priority for that slot).
     */
    static getFreeMythicSlots(): number {
        const equipped = Booster.getEquippedMythicIdentifiers();
        let free = Booster.MYTHIC_SLOT_COUNT - readEquippedBoosters().mythic.length;
        if (isSandalwoodAutomationActive() && !equipped.has(SANDALWOOD)) {
            free -= 1; // keep one slot free for the Sandalwood automation
        }
        return Math.max(0, free);
    }

    /**
     * Signature of the currently equipped mythic loadout, used to key the
     * conflict memory: a booster the game refused as conflicting stays
     * skipped exactly as long as this signature is unchanged.
     */
    static getMythicLoadoutSignature(): string {
        return Array.from(Booster.getEquippedMythicIdentifiers()).sort().join(",");
    }

    /** Conflict memory (identifier -> loadout signature at refusal time). */
    static getMythicConflicts(): Record<string, string> {
        return getStoredJSON<Record<string, string>>(HHStoredVarPrefixKey + TK.mythicEquipConflicts, {});
    }

    /**
     * True when the game's refusal of this booster still applies.
     *
     * The refusal means "it clashes with something equipped at that moment".
     * Only the disappearance of a booster can lift that -- adding one to a free
     * slot cannot, because the clashing booster is still on. So the recorded
     * loadout is compared as a SUBSET of the current one, not for equality:
     * still contained means the refusal stands, something missing means re-try.
     *
     * Equality would churn: every successful equip changes the signature and
     * would invalidate every conflict remembered earlier in the same run, so
     * those boosters would be tried again on the next pass, refused again, and
     * each pass would end in another conflict popup and another page reload.
     * With a priority list longer than the number of slots that becomes a
     * visible loop.
     */
    static isMythicConflictRemembered(identifier: string): boolean {
        const conflicts = Booster.getMythicConflicts();
        if (!(identifier in conflicts)) return false;
        const recorded = conflicts[identifier] === '' ? [] : conflicts[identifier].split(",");
        const equipped = Booster.getEquippedMythicIdentifiers();
        if (recorded.every((id) => equipped.has(id))) return true;
        delete conflicts[identifier];
        setStoredValue(HHStoredVarPrefixKey + TK.mythicEquipConflicts, JSON.stringify(conflicts));
        return false;
    }

    /** Record a refused equip for the current loadout. */
    static rememberMythicConflict(identifier: string): void {
        const conflicts = Booster.getMythicConflicts();
        conflicts[identifier] = Booster.getMythicLoadoutSignature();
        setStoredValue(HHStoredVarPrefixKey + TK.mythicEquipConflicts, JSON.stringify(conflicts));
    }

    /**
     * True when at least one booster from the priority list could still be
     * equipped: not equipped yet, present in inventory, not refused as
     * conflicting under the current loadout, and a usable free mythic slot
     * remains (after the Sandalwood reservation). MB1 does not count while
     * the Sandalwood automation is active — it is handled there.
     * Used to schedule a soon re-check instead of the long cooldown.
     */
    static hasEquippableMythicWanted(priorityList: string[]): boolean {
        if (priorityList.length === 0) return false;
        if (Booster.getFreeMythicSlots() <= 0) return false;
        const sandalwoodActive = isSandalwoodAutomationActive();
        const equipped = Booster.getEquippedMythicIdentifiers();
        return priorityList.some((id) =>
            !(sandalwoodActive && id === SANDALWOOD)
            && !equipped.has(id)
            && !Booster.isMythicConflictRemembered(id)
            && isBoosterOwned(id));
    }

    /**
     * Equips the priority-list mythic boosters into free mythic slots. The game
     * offers MYTHIC_SLOT_COUNT slots with at most one equipped booster per
     * kind: every listed booster that is owned and not equipped yet is placed
     * into a free slot, in list order (order = priority). While the Sandalwood
     * automation is active it keeps control of MB1: the code is skipped here
     * and one slot is kept free for Sandalwood as long as MB1 is not equipped.
     * Equipped boosters are never replaced; equipping costs no Kobans and
     * purchasing stays the responsibility of autoBuyBoostersFilter.
     * Returns true when at least one booster was equipped.
     */
    static async autoEquipMythicBoosters(priorityList: string[]): Promise<boolean> {
        if (priorityList.length === 0) {
            return false;
        }

        const sandalwoodActive = isSandalwoodAutomationActive();
        const equippedNow = Booster.getEquippedMythicIdentifiers();
        let free = Booster.getFreeMythicSlots();

        if (free <= 0) {
            const reserved = sandalwoodActive && !equippedNow.has(SANDALWOOD);
            logHHAuto("Auto-equip mythic: no free mythic slot"
                + (reserved ? " (one slot is reserved for the Sandalwood automation)" : "")
                + ", leaving equipped boosters untouched.");
            return false;
        }

        // Don't fight a recent equip failure.
        if (isEquipOnCooldown()) {
            logHHAuto("Auto-equip mythic: equip on cooldown, skipping.");
            return false;
        }

        let anyEquipped = false;
        let conflictSeen = false;
        Booster.conflictPopupLeftOpen = false;
        let conflicts = 0;
        for (const identifier of priorityList) {
            if (free <= 0) {
                logHHAuto("Auto-equip mythic: no free slot left for the remaining list entries.");
                break;
            }
            if (sandalwoodActive && identifier === SANDALWOOD) {
                logHHAuto("Auto-equip mythic: MB1 is managed by the Sandalwood automation, skipping.");
                continue;
            }
            if (equippedNow.has(identifier)) {
                logHHAuto("Auto-equip mythic: " + identifier + " already equipped, skipping.");
                continue;
            }
            if (Booster.isMythicConflictRemembered(identifier)) {
                logHHAuto("Auto-equip mythic: " + identifier + " conflicts with the current mythic loadout, skipping until the equipped mythics change.");
                continue;
            }
            if (!isBoosterOwned(identifier)) {
                logHHAuto("Auto-equip mythic: " + identifier + " not in inventory, skipping.");
                continue;
            }
            const boosterObj = findBoosterItem(identifier);
            if (!boosterObj) {
                logHHAuto("Auto-equip mythic: could not resolve " + identifier + " from market data, skipping.");
                continue;
            }

            const equipped = await equipBooster(boosterObj);
            if (equipped) {
                logHHAuto("Auto-equip mythic: successfully equipped " + boosterObj.name);
                anyEquipped = true;
                free--;
                equippedNow.add(identifier);
                // boosterStatus in storage only refreshes on the next market
                // visit; record the fresh equip immediately so this pass and
                // the follow-up scheduling see the slot as taken.
                Booster.markBoosterAsEquippedInStorage(boosterObj);
            } else if (await Booster.dismissMythicConflictPopup()) {
                // Differently named boosters can carry the SAME in-game bonus;
                // the game then refuses the equip with a conflict popup. Not an
                // error state: remember the refusal for the current loadout
                // (re-tried automatically once the equipped mythics change)
                // and keep equipping the rest of the list.
                Booster.rememberMythicConflict(identifier);
                conflictSeen = true;
                conflicts++;
                logHHAuto("Auto-equip mythic: " + boosterObj.name + " conflicts with an already equipped mythic booster, skipping it until the equipped mythics change.");
                if (conflicts >= Booster.MYTHIC_CONFLICTS_PER_PASS) {
                    logHHAuto("Auto-equip mythic: " + conflicts + " refusals this pass, stopping here."
                        + " The remaining list entries are tried on the next pass, with these refusals remembered.");
                    break;
                }
                continue;
            } else {
                logHHAuto("Auto-equip mythic: failed to equip " + boosterObj.name + ". Slot may be occupied server-side.");
                break;
            }
        }

        if (conflictSeen && Booster.conflictPopupLeftOpen) {
            // Only when a conflict popup would not close in place: a reload
            // clears it. Thanks to the conflict memory this happens at most
            // once per loadout change. safeReload waits for in-flight AJAX
            // (e.g. the equips above) to settle first.
            logHHAuto("Auto-equip mythic: reloading the page to clear the conflict popup.");
            safeReload();
        }
        return anyEquipped;
    }

    /** Text the game's error popup shows when a mythic booster clashes with an
     *  equipped one that grants the same in-game bonus under another name. */
    static MYTHIC_CONFLICT_TEXT = /conflicts? with another mythic booster/i;

    /** How long to wait for the conflict popup to render after a refused
     *  equip. A class field so tests can shorten it. */
    static MYTHIC_CONFLICT_POPUP_WAIT_MS = 2000;

    /**
     * How many refusals one pass will provoke before it gives up and reloads.
     *
     * Every refusal costs a server request and a popup, and each one is
     * remembered, so the remaining candidates are picked up on the next pass
     * with the memory already in place -- nothing is lost by stopping early.
     * Without this a priority list longer than the number of slots could fire
     * a refusal for every remaining entry in a single pass.
     */
    static MYTHIC_CONFLICTS_PER_PASS = 3;

    /** Set when a conflict popup could not be closed in place; the pass then
     *  reloads the page to clear it. */
    static conflictPopupLeftOpen = false;

    /**
     * Detects the game's "you cannot equip this booster, it conflicts with
     * another mythic booster already equipped" popup after a refused equip,
     * closes it and reports whether the failure was such a conflict. Polls
     * briefly because the popup renders asynchronously after the AJAX
     * response.
     */
    static async dismissMythicConflictPopup(): Promise<boolean> {
        const timeoutMs = Booster.MYTHIC_CONFLICT_POPUP_WAIT_MS;
        const conflictText = await waitFor(
            () => Array.from(document.querySelectorAll<HTMLElement>("div.text"))
                .find((el) => Booster.MYTHIC_CONFLICT_TEXT.test(el.textContent || "")),
            timeoutMs, 400);
        if (!conflictText) return false;
        if (!(await closeGamePopup("Auto-equip mythic: conflict popup", conflictText, timeoutMs))) {
            Booster.conflictPopupLeftOpen = true;
        }
        return true;
    }

    /**
     * Doses to assume for a mythic booster whose real count is not in hand.
     *
     * A mythic booster is spent per use, not per hour, and only the market
     * scrape and the equip response carry the real number. A flat 99 for
     * Sandalwood is wrong by about a factor of twenty: the check that puts on
     * a new one at 0 doses then waits ~99 troll fights (issue #1874). The last
     * count seen on an equip is kept in sandalwoodMaxUsages precisely for
     * this; a fresh perfume is worth that many doses. Without it the 99
     * stands, and the next market visit corrects it either way.
     */
    static assumedMythicUsages(identifier: string): number {
        if (identifier !== SANDALWOOD) return 99;
        const known = Number(getStoredValue(HHStoredVarPrefixKey + TK.sandalwoodMaxUsages));
        return Number.isFinite(known) && known > 0 ? known : 99;
    }

    static markBoosterAsEquippedInStorage(booster: BoosterItem) {
        const boosterStatus = readEquippedBoosters();
        const isMythic = booster.rarity === 'mythic' || (booster.identifier && booster.identifier.startsWith('MB'));

        if (isMythic) {
            const alreadyTracked = boosterStatus.mythic.some(b => b.item?.identifier === booster.identifier);
            if (!alreadyTracked) {
                boosterStatus.mythic.push({
                    item: booster,
                    usages_remaining: Booster.assumedMythicUsages(booster.identifier)
                });
                storeConfirmedBoosters(boosterStatus);
                logHHAuto('Marked ' + booster.name + ' as equipped in storage (server says already equipped)');
            }
        } else {
            const serverNow = getHHVars('server_now_ts');
            const alreadyTracked = boosterStatus.normal.some(b => b.item?.identifier === booster.identifier && b.endAt > serverNow);
            if (!alreadyTracked) {
                boosterStatus.normal.push({
                    item: booster,
                    endAt: serverNow + 8 * 3600 // Assume 8 hours remaining, refreshed on next market visit
                });
                storeConfirmedBoosters(boosterStatus);
                logHHAuto('Marked ' + booster.name + ' as equipped in storage (server says already equipped)');
            }
        }
    }

    /**
     * Write the shard count from a battle response back into the stored event
     * girl (#1843).
     *
     * The decision "is there still something to fight for here" reads that
     * stored object, and it was only ever refreshed by parsing the event page.
     * Fights happen on the troll pages, so between completing a girl and the
     * next event-page visit the script fought on -- five times in the log that
     * reported this, each one for nothing.
     *
     * When the girl is complete and the user wants skins, the event entry is
     * marked stale so the pipeline re-reads the event page: the battle
     * response says nothing about skin progress, so that is the only place the
     * "skin done" answer can come from.
     */
    static updateEventGirlShards(response: { rewards?: { data?: { shards?: readonly ShardDrop[] } } }): void {
        const drops = response?.rewards?.data?.shards;
        if (!Array.isArray(drops) || drops.length === 0) return;
        for (const slot of girlsToFight) {
            const girl = slot.read();
            if (!girl?.girl_id) continue;
            const before = Number(girl.shards);
            const after = shardTotalAfterFight(drops, before);
            if (after === null) continue;
            if (after !== before) {
                girl.shards = after;
                slot.write(girl);
                logHHAuto(`[SKIN] girl ${girl.girl_id} shards ${before} -> ${after}`);
            }
            if (after < 100) continue;

            if (isSkinPhase(after, getStoredValue(HHStoredVarPrefixKey + SK.plusGirlSkins) === 'true')) {
                // Keep fighting, but only the event page knows whether a skin
                // is still outstanding -- the stored girl carries no skin data.
                markEventStale(girl.event_id);
                logHHAuto(`[SKIN] girl ${girl.girl_id} complete, re-checking event ${girl.event_id} for skins`);
            } else {
                // Nothing left to win here. Drop the target now instead of
                // waiting for the next event-page visit (#1843).
                slot.clear();
                logHHAuto(`[SKIN] girl ${girl.girl_id} complete, dropping her as a fight target`);
            }
        }
    }

    /**
     * Write the shard count from a battle response back into the stored love
     * raids (#1889).
     *
     * The raid list was refreshed only by parsing the raid page, and that
     * page's timer runs until the next raid ends -- hours. The reward-popup
     * reader that also updates raids returns early when no event girl is
     * stored, so without an event running the count never moved: in the log
     * of the report a raid girl stayed at 72 for the rest of the raid, while
     * the game had her at 100 and was handing out skin shards.
     *
     * With the count at 100, chooseRaid drops the selection by itself when
     * skins are off. When skins are wanted, the raid page is re-read, because
     * only it says whether a skin is still open.
     *
     * Called for troll and season fights. That a season fight answers with
     * the same `rewards.data.shards` list is assumed, not measured: no season
     * raid ran when this was written (#1926).
     */
    static updateLoveRaidShards(response: { rewards?: { data?: { shards?: readonly ShardDrop[] } } }): void {
        const drops = response?.rewards?.data?.shards;
        if (!Array.isArray(drops) || drops.length === 0) return;
        const raids = readStoredRaids();
        let changed = false;
        let girlCompleted = false;
        for (const raid of raids) {
            const after = raidShardTotalAfterFight(drops, raid.id_girl);
            if (after === null) continue;
            const before = Number(raid.girl_shards);
            if (after === before) continue;
            raid.girl_shards = after;
            raid.girl_to_win = after < 100;
            changed = true;
            logHHAuto(`[RAID] girl ${raid.id_girl} shards ${before} -> ${after}`);
            if (before < 100 && after >= 100) girlCompleted = true;
        }
        if (!changed) return;
        storeRaids(raids);
        if (girlCompleted && getStoredValue(HHStoredVarPrefixKey + SK.plusGirlSkins) === 'true') {
            clearTimer('nextLoveRaidTime');
            logHHAuto('[RAID] girl complete, re-reading the raid page for skins');
        }
    }
}
