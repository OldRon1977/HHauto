import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { setTimer } from "../core/timers/timers";
import { gotoPage, safeReload } from "../game/PageNavigationService";
import { logHHAuto } from "../core/log/log";
import type { BoosterItem } from "../mechanics/boosterInventory";
import { findBoosterItem, isBoosterInventoryKnown, isBoosterOwned, SANDALWOOD } from "../mechanics/boosterInventory";
import { equipBooster, isEquipOnCooldown } from "../mechanics/equipBooster";
import { areEquippedBoostersTrusted, readEquippedBoosters, storeConfirmedBoosters } from "../mechanics/equippedBoosters";
import { closeGamePopup } from "../mechanics/gamePopup";
import { isSandalwoodAutomationActive, isSandalwoodWanted } from "../mechanics/sandalwood";
import { waitFor } from "../mechanics/waitFor";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { MYTHIC_CODE_RE } from "./Booster.pure";

/**
 * Equips missing boosters. The Sandalwood perfume of the troll fights is in
 * mechanics/sandalwood.ts, the uses of the equipped ones are kept current in
 * mechanics/gameAnswers.ts.
 *
 * All methods are static. Booster state lives in browser storage, not on the class instance.
 */
export class Booster {
    /** Number of mythic booster slots the game offers (one equipped booster per kind). */
    static MYTHIC_SLOT_COUNT = 5;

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
     * live-tracked -- a safety net on top of mechanics/boosterUses.pure.ts.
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
}
