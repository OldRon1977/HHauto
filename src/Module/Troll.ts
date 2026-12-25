// Troll.ts -- Automates troll battles: energy management, fight selection,
// reward handling, and mythic event support.
//
// Trolls are PvE bosses that cost fight energy to battle. This module manages
// troll fight scheduling, selects which troll to fight (including event-specific
// trolls during mythic events), tracks energy regeneration, and processes
// fight rewards. The event targets come from mechanics/eventGirls.ts, the
// love-raid targets from LoveRaidManager.
//
// Depends on: EventModule.ts and LoveRaidManager.ts (event routing), Harem, Booster
// Used by: Helper/HHMenuHelper.ts, Module/GenericBattle.ts, Service/AutoLoop.ts and others
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getHero, HeroHelper } from "../game/HeroHelper";
import { getHHVars, setHHVars } from "../game/gameVars";
import { readPrices } from "../game/pageData";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getPage } from "../game/PageHelper";
import { RewardHelper } from "../Helper/RewardHelper";
import { getStoredJSON, getStoredValue, setStoredValue } from "../core/storage/storage";
import { checkTimer, clearTimer, getSecondsLeft, setTimer } from "../core/timers/timers";
import { nowMs } from "../core/clock";
import { queryStringGetParam } from "../game/UrlHelper";
import { gotoPage } from "../game/PageNavigationService";
import {
    waitForAjaxIdle,
    acquirePostMutex,
    releasePostMutex,
    awaitServerSettleAfterPost,
    AJAX_IDLE_TIMEOUT_MS,
    AJAX_IDLE_SETTLE_MS,
} from "../game/ajaxTracker";
import { logHHAuto } from "../core/log/log";
import { pInfoRow } from "../core/pInfoRow";
import { readStoredHaremSize } from "../mechanics/haremSize";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import type { StoredEventGirl } from '../game/EventGirl';
import { readEventGirl, readMythicEventGirl } from "../mechanics/eventGirls";
import { LoveRaid } from '../model/LoveRaid';
import { Booster } from './Booster';
import { EventModule } from "./Events/EventModule";
import { LoveRaidManager } from "./Events/LoveRaidManager";
import { Harem } from "./harem/Harem";

export class Troll {
    /** Timer set when the waifu page gave no usable girl list; while it runs,
     *  no other page sends the run back there for the list. */
    static readonly WAIFU_LIST_RETRY_TIMER = 'nextTrollWaifuListAttempt';
    static readonly WAIFU_LIST_RETRY_SECS = 600;


    static getEnergy() {
        return Number(getHHVars('Hero.energies.fight.amount'));
    }

    static getEnergyMax() {
        return Number(getHHVars('Hero.energies.fight.max_regen_amount'));
    }

    /**
     * Count, per troll, the girls the player has not finished yet.
     *
     * Only the full harem can answer this. Every id that is not in the
     * dictionary counts as "still to win", so a partial list reports the
     * maximum for every troll -- indistinguishable from the answer for a
     * player who owns nothing. Issue #1864: on the harem page the count came
     * out all zeros, and 29 seconds later the home page handed over a much
     * shorter `girlsDataList`, which overwrote the snapshot with the maximum
     * for every troll. That value then stuck for months, because the harem
     * page is visited rarely and the home page constantly.
     *
     * A list shorter than the harem size cached by handleHaremSize therefore
     * counts as "no answer": [] is returned and the caller keeps whatever
     * snapshot it has. Without a cached size (fresh install) the check cannot
     * run and any list is accepted, as before.
     *
     * On the waifu page the page's own list answers, and the size check does
     * not apply to it: the stored size is counted from that list. A user log
     * showed why: on /waifu.html the size was cached as 24 from the page,
     * the list getGirlsList() handed over held 22, and with no stored
     * snapshot getTrollIdToFight reloaded the page every four seconds. Read
     * for the same account, the page listed all 24. Where the 22 came from is
     * not established. It was not OCD's stored map, which getGirlsList()
     * prefers over the page: that map existed neither in the reporting
     * browser nor on the test account (checked 2026-09-11), and girlsDataList
     * on the home page carried all 24 from its first appearance.
     */
    static getTrollWithGirls() {
        const waifuPageGirls = Harem.getWaifuPageGirlsList();
        const girlDictionary = waifuPageGirls ?? Harem.getGirlsList();
        const trollGirlsID = ConfigHelper.getHHScriptVars("trollGirlsID");
        const sideTrollGirlsID = ConfigHelper.getHHScriptVars("sideTrollGirlsID");
        const trollWithGirls:number[] = [];
        const knownHaremSize = readStoredHaremSize();

        if (waifuPageGirls === null && girlDictionary && girlDictionary.size > 0
            && knownHaremSize > 0 && girlDictionary.size < knownHaremSize) {
            logHHAuto(`Girl list holds ${girlDictionary.size} of ${knownHaremSize} known girls, so it is not the harem. Keeping the stored troll snapshot.`);
            return trollWithGirls;
        }

        if (girlDictionary && girlDictionary.size > 0) {
            for (let tIdx = 0; tIdx < trollGirlsID.length; tIdx++) {
                trollWithGirls[tIdx] = 0;
                for (let pIdx = 0; pIdx < trollGirlsID[tIdx].length; pIdx++) {
                    for (let gIdx = 0; gIdx < trollGirlsID[tIdx][pIdx].length; gIdx++) {
                        const idGirl = parseInt(trollGirlsID[tIdx][pIdx][gIdx], 10);
                        if (idGirl !== 0 && (girlDictionary.get(""+idGirl) === undefined || girlDictionary.get(""+idGirl).shards < 100)) {
                            trollWithGirls[tIdx] += 1;
                        }
                    }
                }
            }

            // The side-troll slots of trollGirlsID are placeholders; the real
            // counts live in sideTrollGirlsID. Filling them in regardless of the
            // adventure made "first/last troll with girls" pick a side troll the
            // main adventure cannot open (issue #1875), so a main-adventure run
            // leaves those slots at the 0 the loop above wrote.
            if (!Troll.isMainAdventure() && Object.keys(sideTrollGirlsID).length > 0) {
                for (const tIdx of Object.keys(sideTrollGirlsID)) {
                    trollWithGirls[Number(tIdx)-1] = 0;
                    for (let pIdx = 0; pIdx < sideTrollGirlsID[tIdx].length; pIdx++) {
                        for (let gIdx = 0; gIdx < sideTrollGirlsID[tIdx][pIdx].length; gIdx++) {
                            const idGirl = parseInt(sideTrollGirlsID[tIdx][pIdx][gIdx], 10);
                            if (idGirl !== 0 && (girlDictionary.get("" + idGirl) === undefined || girlDictionary.get("" + idGirl).shards < 100)) {
                                trollWithGirls[Number(tIdx) -1] += 1;
                            }
                        }
                    }
                }
            }
        }
        return trollWithGirls;
    }

    static getPinfo(contest: string) {
        const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollThreshold)) || 0;
        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollRunThreshold)) || 0;

        let label = getTextForUI("autoTrollTitle","elementText")+' ' + Troll.getEnergy()+'/'+Troll.getEnergyMax()+contest;
        let value = '';
        if (runThreshold > 0) {
            label += ' ('+threshold+'<'+Troll.getEnergy()+'<='+runThreshold+')';
            // This row has no timer of its own, so the wait notice is the only
            // thing there is to put in the value column.
            if (Troll.getEnergy() < runThreshold) value = getTextForUI("waitRunThreshold","elementText");
        }
        let Tegzd = pInfoRow(label, value);

        const debugEnabled = getStoredValue(HHStoredVarPrefixKey + TK.Debug) === 'true';
        if (debugEnabled) Tegzd += pInfoRow(Troll.debugNextTrollToFight());
        return Tegzd;
    }

    static isEnabled(){
        return ConfigHelper.getHHScriptVars("isEnabledTrollBattle", false) && getHHVars('Hero.infos.questing.id_world') > 0
    }

    static isTrollFightActivated(){
        return Troll.isEnabled() &&
        (
            getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true"
            || getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest) === "true"
            || getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === "true"
            || getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === "true"
            || LoveRaidManager.isAnyActivated()
        )
    }

    /**
     * `choices_adventure` alone does not say it: "Monster Dames & Castles"
     * (world 25 on hentaiheroes) has no choices and reports 0 like the main
     * adventure. Its worlds are listed in sideAdventureWorlds.
     */
    static isMainAdventure(): boolean {
        if (Number(getHHVars('Hero.infos.questing.choices_adventure')) !== 0) return false;
        return Troll.getSideAdventureWorlds(Number(getHHVars('Hero.infos.questing.id_world'))) === undefined;
    }

    /** The worlds of the side adventure that holds this world, or undefined. */
    static getSideAdventureWorlds(world: number): number[] | undefined {
        const adventures: number[][] = ConfigHelper.getHHScriptVars("sideAdventureWorlds", false) || [];
        return adventures.find((worlds) => worlds.includes(world));
    }

    /**
     * Side trolls belong to a side adventure, but once the game has opened
     * one it can be fought from any adventure: Stheno was fought by hand from
     * the main adventure on an account that had never played hers. A side
     * troll the game has not opened answers "Troll not available yet!" on a
     * page the script does not even initialise on, so a target it keeps
     * choosing turns into an endless home -> pre-battle -> home loop
     * (issue #1875). sideTrollzList carries the ids; it is empty on every site
     * except hentaiheroes.
     */
    static isSideTroll(trollId: number): boolean {
        const sideTrollz = ConfigHelper.getHHScriptVars("sideTrollzList");
        return Object.prototype.hasOwnProperty.call(sideTrollz, trollId);
    }

    static getTrollName(trollId: number): string {
        const trollz = ConfigHelper.getHHScriptVars("trollzList");
        const sideTrollz = ConfigHelper.getHHScriptVars("sideTrollzList");
        return trollz[Number(trollId)] || sideTrollz[Number(trollId)];
    }

    /**
     * The side trolls the current side adventure has reached: those of its
     * worlds up to the current one. On the main adventure the list is empty.
     */
    static getReachedSideTrolls(): number[] {
        if (Troll.isMainAdventure()) return [];
        const world = Number(getHHVars('Hero.infos.questing.id_world'));
        const mapping = ConfigHelper.getHHScriptVars("sideTrollIdMapping");
        const worlds = Troll.getSideAdventureWorlds(world) ?? [world];
        return worlds
            .filter((w) => w <= world && Object.prototype.hasOwnProperty.call(mapping, w))
            .map((w) => Number(mapping[w]));
    }

    /*
     * Whether a side troll outside the reached ones is open is not in
     * Hero.infos.questing, which only describes the current adventure; nor is
     * the last main troll while the player is on a side adventure. The
     * game's pre-battle page answers both: an open troll's page carries
     * `var opponent_fighter` and shared.Hero, a closed one is the 2 KB
     * "Troll not available yet!" page without either (both measured). The
     * page is fetched, never navigated to. A "no" is asked again after
     * SIDE_TROLL_RECHECK_MS, since playing the side adventure opens the troll;
     * a fetch without an answer after SIDE_TROLL_RETRY_MS. The answers are
     * kept per troll in TK.sideTrollsOpen, for main trolls as well.
     */
    static readonly SIDE_TROLL_RECHECK_MS = 3600 * 1000;
    static readonly SIDE_TROLL_RETRY_MS = 60 * 1000;
    static trollProbe: Promise<void> | null = null;

    /** What the pre-battle page said about this side troll, or undefined while it is to be asked. */
    static getProbedTroll(trollId: number): boolean | undefined {
        const seen = getStoredJSON<Record<string, { open: boolean, at: number }>>(HHStoredVarPrefixKey + TK.sideTrollsOpen, {});
        const entry = seen[trollId];
        if (!entry || entry.at > nowMs()) return entry ? false : undefined;
        if (!entry.open && nowMs() - entry.at > Troll.SIDE_TROLL_RECHECK_MS) return undefined;
        return entry.open;
    }

    static probeTroll(trollId: number): void {
        if (Troll.trollProbe || typeof fetch !== 'function') return;
        const remember = (open: boolean, at: number) => {
            const seen = getStoredJSON<Record<string, { open: boolean, at: number }>>(HHStoredVarPrefixKey + TK.sideTrollsOpen, {});
            seen[trollId] = { open, at };
            setStoredValue(HHStoredVarPrefixKey + TK.sideTrollsOpen, JSON.stringify(seen));
        };
        logHHAuto(`Asking the game whether troll ${trollId} (${Troll.getTrollName(trollId)}) can be fought.`);
        Troll.trollProbe = fetch(`/troll-pre-battle.html?id_opponent=${trollId}`, { credentials: 'same-origin' })
            .then((response) => response.ok ? response.text() : '')
            .catch(() => '')
            .then((html) => {
                if (!html) {
                    // No answer: "no" for now, asked again after the retry delay.
                    remember(false, nowMs() - Troll.SIDE_TROLL_RECHECK_MS + Troll.SIDE_TROLL_RETRY_MS);
                    return;
                }
                const open = /var\s+opponent_fighter\s*=/.test(html);
                logHHAuto(`Troll ${trollId} (${Troll.getTrollName(trollId)}) ${open ? 'can' : 'cannot'} be fought.`);
                remember(open, nowMs());
            })
            .finally(() => { Troll.trollProbe = null; });
    }

    /**
     * The main trolls do not follow the adventure the player is on: troll 22
     * stayed "Troll not available yet!" for a world-5 account inside
     * "Monster Dames & Castles". On a side adventure the bound is therefore
     * the main world stored the last time the script ran on the main
     * adventure. Without one (it is a Temp key) lastTrollIdAvailable is the
     * bound. A side troll is open when its adventure has reached it, or when
     * its pre-battle page says so; while that is unknown the page is asked
     * and the answer is "no".
     */
    static isTrollAvailable(trollId: number, lastTrollIdAvailable = Troll.getLastTrollIdAvailable()): boolean {
        if (trollId <= 0) return false;
        if (Troll.isSideTroll(trollId)) {
            if (Troll.getReachedSideTrolls().includes(trollId)) return true;
            const probed = Troll.getProbedTroll(trollId);
            if (probed === undefined) Troll.probeTroll(trollId);
            return probed === true;
        }
        if (!Troll.isMainAdventure()) return trollId <= Troll.getMainTrollIdOnSideAdventure();
        return trollId <= lastTrollIdAvailable;
    }

    /**
     * The main world stored the last time the script ran on the main
     * adventure, or 0 without one. The key was renamed when the side
     * adventures of Pornstar, Gay and Trans Pornstar Harem were listed: before, the
     * script took them for the main adventure and stored their world as the
     * main one (issue #1964).
     */
    static getStoredMainWorld(): number {
        return Number(getStoredValue(HHStoredVarPrefixKey + TK.MainWorld)) || 0;
    }

    /**
     * The last main troll the player has opened, while on a side adventure.
     * The stored main world says it. Without one the game is asked: main
     * trolls open in order (measured on the test account: 1 to 4 open, 5 to 7
     * not), so a binary search over their pre-battle pages finds the last open
     * one, one page per call. Until it has, the answer is the highest troll
     * known to be open, 0 at first, which fights nothing rather than a troll
     * the game refuses.
     */
    static getMainTrollIdOnSideAdventure(): number {
        const mainWorld = Troll.getStoredMainWorld();
        if (mainWorld > 0) return Troll.getMainTrollIdForWorld(mainWorld);
        const trollz = ConfigHelper.getHHScriptVars("trollzList");
        const mainTrolls: number[] = [];
        for (let trollId = 1; trollId < trollz.length; trollId++) {
            // Empty or 'EMPTY': a slot without a troll (side trolls on hentaiheroes, 10 and 16 on Pornstar Harem).
            if (trollz[trollId] && trollz[trollId] !== 'EMPTY' && !Troll.isSideTroll(trollId)) mainTrolls.push(trollId);
        }
        let open = -1;
        let closed = mainTrolls.length;
        while (closed - open > 1) {
            const middle = (open + closed) >> 1;
            const answer = Troll.getProbedTroll(mainTrolls[middle]);
            if (answer === undefined) {
                Troll.probeTroll(mainTrolls[middle]);
                break;
            }
            if (answer) open = middle;
            else closed = middle;
        }
        return open >= 0 ? mainTrolls[open] : 0;
    }

    /** The last main troll a main-adventure world unlocks. */
    static getMainTrollIdForWorld(id_world: number, logging = false): number {
        const trollIdMapping = ConfigHelper.getHHScriptVars("trollIdMapping");
        if (ConfigHelper.isPshEnvironnement() && id_world > 10) {
            if (trollIdMapping.hasOwnProperty(id_world)) {
                return trollIdMapping[id_world] // PSH parallel adventures
            }
            if (logging) logHHAuto(`Error Troll ID mapping need to be updated with world ${id_world}`);
        }
        if (Object.keys(trollIdMapping).length > 0 && trollIdMapping.hasOwnProperty(id_world)) {
            if (logging) logHHAuto(`Troll ID mapping (${trollIdMapping[id_world]}) found for world ${id_world}`);
            return trollIdMapping[id_world];
        }
        return id_world - 1;
    }

    static getLastTrollIdAvailable(logging = false, id_world: number = undefined as any): number {
        const isMainAdventure = Troll.isMainAdventure();
        if (!id_world) {
            id_world = Number(getHHVars('Hero.infos.questing.id_world'));
        } else if (id_world <= 0) {
            logHHAuto(`id_world given ${id_world} must be wrong, default to current world`);
            id_world = Number(getHHVars('Hero.infos.questing.id_world'));
        }
        if (isMainAdventure) return Troll.getMainTrollIdForWorld(id_world, logging);

        if (logging) logHHAuto(`Side adventure detected with world ${id_world}`);
        const trollIdMapping = ConfigHelper.getHHScriptVars("sideTrollIdMapping");
        if (Object.keys(trollIdMapping).length > 0 && trollIdMapping.hasOwnProperty(id_world)) {
            if (logging) logHHAuto(`Troll ID mapping (${trollIdMapping[id_world]}) found for world ${id_world}`);
            return trollIdMapping[id_world];
        }
        // A world of a side adventure without a troll of its own: world 20
        // on hentaiheroes, every side world on Pornstar, Gay and Trans Pornstar
        // Harem. id_world - 1 named a troll of another world there, on Gay
        // Pornstar Harem one that does not exist, and the fallback fought troll 1.
        const mainTroll = Troll.getMainTrollIdOnSideAdventure();
        if (logging) logHHAuto(`No troll in side world ${id_world}, last main troll: ${mainTroll}`);
        return mainTroll;
    }

    static getTrollIdFromEvent(eventGirl:StoredEventGirl){
        if(eventGirl && EventModule.isEventActive(eventGirl.event_id)) {
            return eventGirl.troll_id;
        }else {
            if(eventGirl) EventModule.clearEventData(eventGirl.event_id);
            logHHAuto("Event troll completed, clear event and get new troll ID");
            return Troll.getTrollIdToFight();
        }
    }

    static getTrollSelectedIndex(){
        let autoTrollSelectedIndex = getStoredValue(HHStoredVarPrefixKey + SK.autoTrollSelectedIndex);
        if (autoTrollSelectedIndex === undefined || isNaN(autoTrollSelectedIndex)) {
            autoTrollSelectedIndex = -1;
        } else {
            autoTrollSelectedIndex = Number(autoTrollSelectedIndex);
        }
        return autoTrollSelectedIndex;
    }

    static getTrollIdToFight(logging=true, allowSideEffects=true): number {

        const debugEnabled = getStoredValue(HHStoredVarPrefixKey + TK.Debug) === 'true';
        let trollWithGirls = getStoredJSON<number[]>(HHStoredVarPrefixKey+TK.trollWithGirls, []);
        const autoTrollSelectedIndex = Troll.getTrollSelectedIndex();

        let TTF: number = 0;
        const lastTrollIdAvailable = Troll.getLastTrollIdAvailable(logging);
        const eventGirl = readEventGirl();
        const eventMythicGirl = readMythicEventGirl();
        const allTrollRaids:LoveRaid[] = LoveRaidManager.isAnyActivated() ? LoveRaidManager.getTrollRaids() : [];
        const raidStarsRaids:LoveRaid[] = LoveRaidManager.filterByRaidStars(allTrollRaids);
        // +Raid: user-selected girl bypasses grade filter, auto-mode ("first") respects it
        const loveRaids:LoveRaid[] = LoveRaidManager.isActivated() ? allTrollRaids : [];
        if (debugEnabled && logging) {
            logHHAuto('eventGirl', eventGirl);
            logHHAuto('eventMythicGirl', eventMythicGirl);
            logHHAuto('loveRaids', loveRaids);
        }
        if (getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === "true" && !checkTimer("eventMythicGoing") && eventMythicGirl.girl_id && eventMythicGirl.is_mythic)
        {
            if (logging) logHHAuto("Mythic Event troll fight");
            TTF = Troll.getTrollIdFromEvent(eventMythicGirl);
        }
        else if (raidStarsRaids.length > 0){
            if (logging) logHHAuto("Raid Stars troll fight (selection " + LoveRaidManager.getRaidStarsSelection() + ")");
            const loveRaid = LoveRaidManager.getRaidStarsRaidToFight(raidStarsRaids, logging);
            if (loveRaid) {
                TTF = loveRaid.trollId;
            }
        }
        else if (getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === "true" && !checkTimer("eventGoing") && eventGirl.girl_id && !eventGirl.is_mythic) {
            if (logging) logHHAuto("Event troll fight");
            TTF = Troll.getTrollIdFromEvent(eventGirl);
        }
        else if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true" && (autoTrollSelectedIndex === 98 || autoTrollSelectedIndex === 99)) {
            // Rebuild the "troll with girls" snapshot from the current harem
            // whenever the girl list is available, instead of caching it once for
            // the whole browser-tab lifetime. The old code only built it when the
            // cache was empty, so girls completed later were never reflected: a
            // fully-farmed troll kept being selected and Love Raids never got a
            // turn (issue #1780). getTrollWithGirls() returns a non-empty array
            // only when the girl list is loaded; otherwise fall back to the cached
            // snapshot, or fetch the list from the Waifu page.
            const freshTrollWithGirls = Troll.getTrollWithGirls();
            let waifuGaveNoList = false;
            if (freshTrollWithGirls.length > 0) {
                trollWithGirls = freshTrollWithGirls;
                if (allowSideEffects) setStoredValue(HHStoredVarPrefixKey+TK.trollWithGirls, JSON.stringify(trollWithGirls));
            } else if (trollWithGirls === undefined || trollWithGirls.length === 0) {
                if (getPage() === ConfigHelper.getHHScriptVars("pagesIDWaifu")) {
                    // Already on the page that is meant to supply the list, and it
                    // gave none. Going there again only reloads it -- in the log
                    // above every four seconds, with a stat purchase on each load --
                    // and the home-page fallback below would only swap that for a
                    // waifu<->home loop. No target; the love-raid fallback still runs.
                    if (logging) logHHAuto("The waifu page gave no usable girl list either; no troll target for now.");
                    waifuGaveNoList = true;
                    // Hold the way back as well: handleGoHome takes the run home,
                    // and from there this branch sent it straight back -- measured
                    // 2026-09-11 as a waifu<->home cycle every ~14 s.
                    if (allowSideEffects) setTimer(Troll.WAIFU_LIST_RETRY_TIMER, Troll.WAIFU_LIST_RETRY_SECS);
                } else if (!checkTimer(Troll.WAIFU_LIST_RETRY_TIMER)) {
                    if (logging) logHHAuto("The waifu page gave no usable girl list a moment ago; not going back before its timer runs out.");
                    waifuGaveNoList = true;
                } else {
                    if (logging) logHHAuto("Need girls list, going to Waifu page to get them");
                    if (!allowSideEffects) return 0;
                    setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDWaifu"));
                    return -1;
                }
            }

            if (trollWithGirls !== undefined && trollWithGirls.length > 0) {
                // Only trolls the player can open count: on a side adventure
                // that is not every troll up to lastTrollIdAvailable.
                const withGirls = (troll: number, idx: number) => troll > 0 && Troll.isTrollAvailable(idx + 1, lastTrollIdAvailable);
                if (autoTrollSelectedIndex === 98) {
                    if (debugEnabled && logging) logHHAuto("First troll with girls from storage");
                    TTF = trollWithGirls.findIndex(withGirls) + 1;
                }
                else if (autoTrollSelectedIndex === 99) {
                    if (debugEnabled && logging) logHHAuto("Last troll with girls from storage");
                    TTF = trollWithGirls.findLastIndex(withGirls) + 1;
                }
                if (TTF <= 0 && logging) logHHAuto(`No available troll has girls (last available: ${lastTrollIdAvailable}), no valid troll target.`);
            } else if (waifuGaveNoList) {
                TTF = 0;
            } else if(getPage()!==ConfigHelper.getHHScriptVars("pagesIDHome")) {
                if (logging) logHHAuto("Can't get troll with girls, going to home page to get girl list.");
                if (allowSideEffects) gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            } else {
                if (logging) logHHAuto("Can't get troll with girls, going to last troll.");
                TTF=lastTrollIdAvailable;
            }

            // No troll with girls found - fall through to love raids before giving up
            if (TTF <= 0 && LoveRaidManager.isActivated() && loveRaids.length > 0) {
                if (logging) logHHAuto("No troll with girls, checking love raids as fallback.");
                const loveRaid = LoveRaidManager.getRaidToFight(loveRaids, logging);
                if (loveRaid) {
                    TTF = loveRaid.trollId;
                    if (logging) logHHAuto(`Love raid fallback: fighting troll ${TTF} for raid girl ${loveRaid.id_girl}.`);
                }
            }
        }
        else if (LoveRaidManager.isActivated() && loveRaids.length > 0){
            const loveRaid = LoveRaidManager.getRaidToFight(loveRaids, logging);
            if (loveRaid) {
                TTF = loveRaid.trollId;
            }
        }
        else if(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true" && autoTrollSelectedIndex > 0 && autoTrollSelectedIndex < 98)
        {
            TTF=autoTrollSelectedIndex;
            if (logging) logHHAuto("Custom troll fight.");
        }
        else if(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true")
        {
            TTF = lastTrollIdAvailable;
            if (logging) logHHAuto("Last troll fight: " + TTF);
        }

        // A quest step that demands a battle is its own reason to fight, which
        // is why isTrollFightActivated() lists autoTrollBattleSaveQuest next to
        // autoTrollBattle instead of under it, and why handleQuest calls
        // doBossBattle() precisely when autoTrollBattle is off. Requiring
        // autoTrollBattle here contradicted both: with troll farming switched
        // off no branch above ever set a target, so the quest battle resolved
        // to 0 and the main quest stopped for good. Measured 2026-09-09 on a
        // world-4 account -- one "No valid troll target found, skipping.", then
        // twelve minutes of empty handleQuest ticks.
        if (getStoredValue(HHStoredVarPrefixKey+TK.autoTrollBattleSaveQuest) === "true")
        {
            TTF = lastTrollIdAvailable;
            if (logging) logHHAuto("Last troll fight for quest item: " + TTF);
            if (allowSideEffects) setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "none");
        }
        const trollz = ConfigHelper.getHHScriptVars("trollzList");
        const sideTrollz = ConfigHelper.getHHScriptVars("sideTrollzList");

        // Events, love raids and a menu selection all reach this point, so the
        // resolved target is checked instead of each source. A side troll is
        // fought only inside its own side adventure, once its world is reached.
        if (TTF > 0 && Troll.isSideTroll(TTF)) {
            if (!Troll.isTrollAvailable(TTF, lastTrollIdAvailable)) {
                // Still being asked: wait for the answer instead of fighting
                // the fallback troll in the meantime.
                if (Troll.getProbedTroll(TTF) === undefined) return -1;
                if (logging) logHHAuto(`Troll ${TTF} (${sideTrollz[Number(TTF)]}) is not open yet.`);
                TTF = 0;
            }
        }
        // Check if selected troll is actually unlocked (love raid girls can be on locked trolls)
        else if (TTF > 0 && !Troll.isTrollAvailable(TTF, lastTrollIdAvailable)) {
            if (logging) logHHAuto(`Troll ${TTF} (${Troll.getTrollName(TTF)}) not unlocked (last available: ${lastTrollIdAvailable}), resetting raid selector to "Choose a girl".`);
            if (allowSideEffects) setStoredValue(HHStoredVarPrefixKey + SK.autoLoveRaidSelectedIndex, "0");
            TTF = 0;
        }

        if (TTF <= 0) {
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true"
                && autoTrollSelectedIndex !== 98 && autoTrollSelectedIndex !== 99) {
                // In world 1 nothing is unlocked yet: getLastTrollIdAvailable
                // returns id_world - 1 = 0, and that 0 is the answer, not a
                // failure to find a target. The old backup replaced it with a
                // hard-wired 1; the game then answers "Troll not available
                // yet!" on a page the script does not initialise on, so no
                // handler can leave it -- the dead end of issue #1875, reached
                // from the main fallback instead of a side troll. Measured
                // 2026-09-09 on a level-5 account in world 1, quest 7.
                if (lastTrollIdAvailable <= 0) {
                    if (logging) logHHAuto('No troll unlocked in this world yet, skipping.');
                    return 0;
                }
                // Only fallback to last troll when not using first/last troll with girls mode
                TTF = lastTrollIdAvailable;
                if (logging) logHHAuto(`Error: wrong troll target found. Backup to ${TTF}`);
            } else {
                // First/last troll with girls found no valid target, or events/raids only mode
                if (logging) logHHAuto("No valid troll target found, skipping.");
                return 0;
            }
        }
        if (TTF > 0 && !trollz.hasOwnProperty(TTF) && !sideTrollz.hasOwnProperty(TTF)) {
            if (logging) logHHAuto("Error: New troll implemented '"+TTF+"' (List to be updated) or wrong troll target found");
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true") {
                TTF = 1;
            } else {
                return 0;
            }
        }
        return TTF;
    }

    static debugNextTrollToFight() {
        const TTF = Troll.getTrollIdToFight(false, false);
        return `Next troll: ${Troll.getTrollName(TTF)} (${TTF})`;
    }

    static async doBossBattle()
    {
        var currentPower = Troll.getEnergy();
        if(currentPower < 1)
        {
            const eventGirl = readEventGirl();
            const eventMythicGirl = readMythicEventGirl();
            const allTrollRaids = LoveRaidManager.isAnyActivated() ? LoveRaidManager.getTrollRaids() : [];
            const raidStarsFiltered = LoveRaidManager.filterByRaidStars(allTrollRaids);
            const raidStarsRaid: LoveRaid | undefined = LoveRaidManager.getRaidStarsRaidToFight(raidStarsFiltered);
            const loveRaid: LoveRaid | undefined = LoveRaidManager.isActivated()
                ? LoveRaidManager.getRaidToFight(allTrollRaids, false)
                : undefined;
            if (
                !Troll.canBuyFight(eventGirl, false).canBuy && !Troll.canBuyFight(eventMythicGirl, false).canBuy &&
                !Troll.canBuyFightForRaid(loveRaid as LoveRaid, false).canBuy && !Troll.canBuyFightForRaid(raidStarsRaid as LoveRaid, false).canBuy)
            {
                return false;
            }
        }

        const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollRunThreshold)) || 0;
        if (runThreshold > 0 && currentPower === runThreshold) {
            setStoredValue(HHStoredVarPrefixKey+TK.TrollHumanLikeRun, "true");
        }

        let TTF = Troll.getTrollIdToFight();
        const currentPage = getPage();

        // -1: getTrollIdToFight is on its way to the waifu page for the girl
        // list. That is not "no target"; saying so in the log read like a
        // decision right after the navigation line.
        if (TTF === -1) return false;

        if (!TTF || TTF <= 0) {
            const autoTrollSelectedIndex = Troll.getTrollSelectedIndex();
            // The retry-then-troll-1 path below assumes some troll is unlocked.
            // On a world-1 account none is, and troll 1 is the dead page
            // described in getTrollIdToFight. Leave before the retry: it would
            // only delay the same navigation by one run.
            if (Troll.getLastTrollIdAvailable(false) <= 0) {
                logHHAuto('No troll unlocked in this world yet, skipping fight.');
                return false;
            }
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true"
                && autoTrollSelectedIndex !== 98 && autoTrollSelectedIndex !== 99) {
                // Fixed troll or "last troll" mode: retry once, then fallback to troll 1
                if (getStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid) === "true") {
                    logHHAuto(`ERROR: Invalid troll N°${TTF}, again, going to first troll`);
                    TTF = 1;
                } else {
                    logHHAuto(`ERROR: Invalid troll N°${TTF}, do not fight, retry...`);
                    setStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid, "true");
                    return true;
                }
            } else {
                // First/last troll with girls found no valid target, or events/raids only mode
                logHHAuto("No troll target found, skipping fight.");
                return false;
            }
        }

        // Valid troll resolved: clear the one-shot invalid-retry guard so a future
        // invalid target can retry once again.
        if (getStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid) === "true") {
            setStoredValue(HHStoredVarPrefixKey + TK.TrollInvalid, "false");
        }

        const needSW = Booster.needSandalWoodEquipped(TTF);
        if (needSW)
        {
            if (currentPage !== ConfigHelper.getHHScriptVars("pagesIDShop")) {
                logHHAuto('Sandalwood needed: going to Shop page to update booster status');
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
                return true;
            } else {
                Booster.collectBoostersFromMarket();
                const equipped = await Booster.equipeSandalWoodIfNeeded(TTF);
                if(equipped) {
                    Booster.collectBoostersFromMarket();
                }
            }
        }

        logHHAuto(`Fighting troll N°${TTF}, ${Troll.getTrollName(TTF)}`);

        // Battles the latest boss.
        // Navigate to latest boss.
        if (currentPage === ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle") && window.location.search.includes("id_opponent=" + TTF))
        {
            // On the battle screen.
            await Troll.CrushThemFights();
            return true;
        }
        else
        {
            logHHAuto("Navigating to chosen Troll.");
            setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
            logHHAuto("setting autoloop to false");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"),{id_opponent:TTF});
            return true;
        }
    }

    static async CrushThemFights()
    {
        if (getPage() === ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle")) {
            logHHAuto("On Pre battle page.");
            const TTF:number = Number(queryStringGetParam(window.location.search,'id_opponent'));

            const battleButton = $('#pre-battle .battle-buttons .green_button_L.battle-action-button');
            const battleButtonX10 = $('#pre-battle .battle-buttons button.autofight[data-battles="10"]');
            const battleButtonX50 = $('#pre-battle .battle-buttons button.autofight[data-battles="50"]');
            const battleButtonX10Price = Number(battleButtonX10.attr('price'));
            const battleButtonX50Price = Number(battleButtonX50.attr('price'));
            const hcConfirmValue = getHHVars('Hero.infos.hc_confirm');
            const previousPower = Number(getStoredValue(HHStoredVarPrefixKey+TK.trollPoints)) || 0;
            const currentPower = Troll.getEnergy();

            var checkPreviousFightDone = function(){
                // The goal of this function is to detect slow server response to avoid loop without fight
                if(previousPower > 0 && previousPower === currentPower) {
                    setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                    logHHAuto("Server seems slow to reply, setting autoloop to false to wait for troll page to load");
                }
            }

            //check if girl still available at troll in case of event
            if (TTF !== null)
            {
                let eventTrollGirl: StoredEventGirl | undefined;
                const eventGirl = readEventGirl();
                const eventMythicGirl = readMythicEventGirl();
                let loveRaid: LoveRaid | null | undefined = null;
                const rewardGirlz = $("#pre-battle .oponnent-panel .opponent_rewards .rewards_list .slot.girl_ico[data-rewards]");
                const trollGirlRewards = rewardGirlz.attr('data-rewards') || '';
                const autoTrollSelectedIndex = Troll.getTrollSelectedIndex();
                if (eventMythicGirl.girl_id && TTF === eventMythicGirl.troll_id && eventMythicGirl.is_mythic && getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === "true")
                {
                    eventTrollGirl = eventMythicGirl;
                    if (rewardGirlz.length === 0 || !trollGirlRewards.includes('"id_girl":' + eventMythicGirl.girl_id))
                    {
                        logHHAuto(`Seems ${eventMythicGirl.name} is no more available at troll ${Troll.getTrollName(TTF)}. Going to event page.`);
                        EventModule.parseEventPage(eventMythicGirl.event_id);
                        return true;
                    }
                }
                if (eventGirl.girl_id && TTF === eventGirl.troll_id && !eventGirl.is_mythic && getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === "true")
                {
                    eventTrollGirl = eventGirl;
                    if (rewardGirlz.length === 0 || !trollGirlRewards.includes('"id_girl":' + eventGirl.girl_id)) {
                        logHHAuto(`Seems ${eventGirl.name} is no more available at troll ${Troll.getTrollName(TTF)}. Going to event page.`);
                        EventModule.parseEventPage(eventGirl.event_id);
                        return true;
                    }
                }
                if (rewardGirlz.length === 0 && (autoTrollSelectedIndex === 98 || autoTrollSelectedIndex === 99))
                {
                    logHHAuto(`Seems no more girls available at troll ${Troll.getTrollName(TTF)}, looking for next troll.`);
                    const trollWithGirls = getStoredJSON<number[]>(HHStoredVarPrefixKey + TK.trollWithGirls, []);
                    trollWithGirls[TTF - 1] = 0;
                    setStoredValue(HHStoredVarPrefixKey + TK.trollWithGirls, JSON.stringify(trollWithGirls));
                    const newTroll = Troll.getTrollIdToFight();
                    if (newTroll > 0 && TTF !== newTroll) {
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: newTroll });
                        return true;
                    } else {
                        logHHAuto(`Same troll found and no girls available, stopping troll fight.`);
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return;
                    }
                }
                const canBuyFightsResult = Troll.canBuyFight(eventTrollGirl as StoredEventGirl);
                if (
                    (canBuyFightsResult.canBuy && currentPower === 0)
                    ||
                    (
                        canBuyFightsResult.canBuy
                        && currentPower < 50
                        && canBuyFightsResult.max === 50
                        && getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true"
                        && (eventTrollGirl?.is_mythic || getStoredValue(HHStoredVarPrefixKey+SK.useX50FightsAllowNormalEvent) === "true")
                        && TTF === eventTrollGirl?.troll_id
                    )
                    ||
                    (
                        canBuyFightsResult.canBuy
                        && currentPower < 10
                        && canBuyFightsResult.max === 20
                        && getStoredValue(HHStoredVarPrefixKey + SK.useX10Fights) === "true"
                        && (eventTrollGirl?.is_mythic || getStoredValue(HHStoredVarPrefixKey+SK.useX10FightsAllowNormalEvent) === "true")
                        && TTF === eventTrollGirl?.troll_id
                    )
                )
                {
                    Troll.RechargeCombat(canBuyFightsResult);
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"),{id_opponent:TTF});
                    return true;
                }

                if (LoveRaidManager.isAnyActivated()) {
                    const trollRaids = LoveRaidManager.getTrollRaids();
                    loveRaid = trollRaids.find(raid => raid.trollId === TTF);
                    if (loveRaid && (rewardGirlz.length === 0 || !trollGirlRewards.includes('"id_girl":' + loveRaid.id_girl))) {
                        logHHAuto(`Seems girl ${loveRaid.id_girl} is no more available at troll ${Troll.getTrollName(TTF)}. Going to love Raid.`);
                        clearTimer('nextLoveRaidTime');
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDLoveRaid"));
                        return true;
                    }
                    const canBuyFightsResultLoveRaid = Troll.canBuyFightForRaid(loveRaid as LoveRaid);
                    if (
                        (canBuyFightsResultLoveRaid.canBuy && currentPower === 0)
                        ||
                        (
                            canBuyFightsResultLoveRaid.canBuy
                            && currentPower < 50
                            && canBuyFightsResultLoveRaid.max === 50
                            && getStoredValue(HHStoredVarPrefixKey + SK.useX50Fights) === "true"
                            && getStoredValue(HHStoredVarPrefixKey + SK.useX50FightsAllowNormalEvent) === "true"
                            && TTF === loveRaid?.trollId
                        )
                        ||
                        (
                            canBuyFightsResultLoveRaid.canBuy
                            && currentPower < 10
                            && canBuyFightsResultLoveRaid.max === 20
                            && getStoredValue(HHStoredVarPrefixKey + SK.useX10Fights) === "true"
                            && getStoredValue(HHStoredVarPrefixKey + SK.useX10FightsAllowNormalEvent) === "true"
                            && TTF === loveRaid?.trollId
                        )
                    )
                    {
                        Troll.RechargeCombat(canBuyFightsResultLoveRaid);
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: TTF });
                        return true;
                    }
                }


                if
                    (
                        (Number.isInteger(eventTrollGirl?.shards) || loveRaid?.girl_to_win)
                        && battleButtonX10.length > 0
                        && battleButtonX50.length > 0
                        && getStoredValue(HHStoredVarPrefixKey+TK.autoTrollBattleSaveQuest) !== "true"
                    )
                {

                    const remainingEventShards: number = eventTrollGirl ? Number(100 - eventTrollGirl?.shards): 0;
                    const remainingLoveRaidShards: number = loveRaid ? Number(100 - loveRaid?.girl_shards) : 0;
                    const remainingShards = remainingEventShards + remainingLoveRaidShards; // If Troll have both
                    const bypassThreshold = (
                        (eventTrollGirl?.is_mythic
                        && canBuyFightsResult.canBuy
                        ) // eventGirl available and buy comb true
                        || (eventTrollGirl?.is_mythic && getStoredValue(HHStoredVarPrefixKey+SK.plusEventMythic) ==="true"
                        )
                        || (loveRaid?.girl_to_win && getStoredValue(HHStoredVarPrefixKey+SK.autoTrollLoveRaidByPassThreshold) === "true"
                        )
                    );

                    const minShardsx50 = getStoredValue(HHStoredVarPrefixKey + SK.minShardsX50);
                    if (getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true"
                        && minShardsx50 && Number.isInteger(Number(minShardsx50)) && remainingShards >= Number(minShardsx50)
                        && (battleButtonX50Price === 0 || HeroHelper.getKoban()>=battleButtonX50Price+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank)))
                        && currentPower >= 50
                        && (currentPower >= (Number(getStoredValue(HHStoredVarPrefixKey+SK.autoTrollThreshold)) + 50)
                            || bypassThreshold
                        )
                        && (eventTrollGirl?.is_mythic || getStoredValue(HHStoredVarPrefixKey+SK.useX50FightsAllowNormalEvent) === "true")
                    )
                    {
                        logHHAuto("Going to crush 50 times: "+Troll.getTrollName(TTF)+' for '+battleButtonX50Price+' kobans.');

                        if (!acquirePostMutex('troll:battleX50')) {
                            logHHAuto('Troll: another POST in flight, deferring x50 battle');
                            return;
                        }
                        const x50Start = nowMs();
                        setHHVars('Hero.infos.hc_confirm',true);
                        Booster.resetBattleResponseFlag();
                        battleButtonX50[0].click();
                        setHHVars('Hero.infos.hc_confirm',hcConfirmValue);
                        logHHAuto(`Crushed 50 times: ${Troll.getTrollName(TTF)} for ${battleButtonX50Price} kobans.`);
                        if (getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle") {
                            // Battle Done.
                            setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "none");
                        }
                        RewardHelper.ObserveAndGetGirlRewards();
                        await Booster.waitForBattleResponse();
                        const x50Idle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                        const x50Duration = nowMs() - x50Start;
                        releasePostMutex();
                        if (x50Idle) await awaitServerSettleAfterPost(x50Duration);
                        else logHHAuto('Troll: x50 AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
                        return;
                    }
                    else
                    {
                        if (getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true")
                        {
                            logHHAuto(`Unable to use x50 for ${battleButtonX50Price} kobans,fights : ${Troll.getEnergy()}/50, remaining shards : ${remainingShards}/${getStoredValue(HHStoredVarPrefixKey + SK.minShardsX50)}, kobans : ${HeroHelper.getKoban()}/${Number(getStoredValue(HHStoredVarPrefixKey + SK.kobanBank))}`);
                        }
                    }

                    const minShardsX10 = getStoredValue(HHStoredVarPrefixKey + SK.minShardsX10);
                    if (getStoredValue(HHStoredVarPrefixKey+SK.useX10Fights) === "true"
                        && minShardsX10 && Number.isInteger(Number(minShardsX10)) && remainingShards >= Number(minShardsX10)
                        && (battleButtonX10Price === 0 || HeroHelper.getKoban()>=battleButtonX10Price+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank)))
                        && currentPower >= 10
                        && (currentPower >= (Number(getStoredValue(HHStoredVarPrefixKey+SK.autoTrollThreshold)) + 10)
                            || bypassThreshold
                        )
                        && (eventTrollGirl?.is_mythic || getStoredValue(HHStoredVarPrefixKey+SK.useX10FightsAllowNormalEvent) === "true")
                    )
                    {
                        logHHAuto(`Going to crush 10 times: ${Troll.getTrollName(TTF)} for ${battleButtonX10Price} kobans.`);

                        if (!acquirePostMutex('troll:battleX10')) {
                            logHHAuto('Troll: another POST in flight, deferring x10 battle');
                            return;
                        }
                        const x10Start = nowMs();
                        setHHVars('Hero.infos.hc_confirm',true);
                        Booster.resetBattleResponseFlag();
                        battleButtonX10[0].click();
                        setHHVars('Hero.infos.hc_confirm',hcConfirmValue);
                        logHHAuto(`Crushed 10 times: ${Troll.getTrollName(TTF)} for ${battleButtonX10Price} kobans.`);
                        if (getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle") {
                            // Battle Done.
                            setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "none");
                        }
                        RewardHelper.ObserveAndGetGirlRewards();
                        await Booster.waitForBattleResponse();
                        const x10Idle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                        const x10Duration = nowMs() - x10Start;
                        releasePostMutex();
                        if (x10Idle) await awaitServerSettleAfterPost(x10Duration);
                        else logHHAuto('Troll: x10 AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
                        return;
                    }
                    else
                    {
                        if (getStoredValue(HHStoredVarPrefixKey+SK.useX10Fights) === "true")
                        {
                            logHHAuto(`Unable to use x10 for ${battleButtonX10Price} kobans,fights : ${Troll.getEnergy()}/10, remaining shards : ${remainingShards}/${getStoredValue(HHStoredVarPrefixKey + SK.minShardsX10)}, kobans : ${HeroHelper.getKoban()}/${Number(getStoredValue(HHStoredVarPrefixKey + SK.kobanBank))}`);
                        }
                    }
                }

                //Crushing one by one


                if (currentPower > 0)
                {
                    if ($('#pre-battle div.battle-buttons a.single-battle-button[disabled]').length>0)
                    {
                        logHHAuto("Battle Button seems disabled, force reload of page.");
                        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                        return;
                    }
                    if(battleButton === undefined || battleButton.length === 0)
                    {
                        logHHAuto("Battle Button was undefined. Disabling all auto-battle.");
                        (<HTMLInputElement>document.getElementById("autoTrollBattle")).checked = false;
                        setStoredValue(HHStoredVarPrefixKey+SK.autoTrollBattle, "false");

                        if (getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle")
                        {
                            (<HTMLInputElement>document.getElementById("autoQuest")).checked = false;
                            setStoredValue(HHStoredVarPrefixKey+SK.autoQuest, "false");

                            logHHAuto("Auto-quest disabled since it requires battle and auto-battle has errors.");
                        }
                        return;
                    }
                    logHHAuto("Crushing: "+Troll.getTrollName(TTF));
                    checkPreviousFightDone();
                    setStoredValue(HHStoredVarPrefixKey+TK.trollPoints, currentPower);
                    if (!acquirePostMutex('troll:battle')) {
                        logHHAuto('Troll: another POST in flight, deferring single battle');
                        return;
                    }
                    const battleStart = nowMs();
                    battleButton[0].click();
                    const battleIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                    const battleDuration = nowMs() - battleStart;
                    releasePostMutex();
                    if (battleIdle) await awaitServerSettleAfterPost(battleDuration);
                    else logHHAuto('Troll: battle AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
                }
                else
                {
                    // We need more power.
                    const battle_price = 1; // TODO what is the expected value here ?
                    logHHAuto(`Battle requires ${battle_price} power, having ${currentPower}.`);
                    setStoredValue(HHStoredVarPrefixKey+TK.battlePowerRequired, battle_price);
                    if(getStoredValue(HHStoredVarPrefixKey+TK.questRequirement) === "battle")
                    {
                        setStoredValue(HHStoredVarPrefixKey+TK.questRequirement, "P"+battle_price);
                    }
                    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                    return;
                }
            }
            else
            {
                checkPreviousFightDone();
                setStoredValue(HHStoredVarPrefixKey+TK.trollPoints, currentPower);
                if (!acquirePostMutex('troll:battleNoEvent')) {
                    logHHAuto('Troll: another POST in flight, deferring single battle (no event)');
                    return;
                }
                const battleNoEventStart = nowMs();
                battleButton[0].click();
                const battleNoEventIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
                const battleNoEventDuration = nowMs() - battleNoEventStart;
                releasePostMutex();
                if (battleNoEventIdle) await awaitServerSettleAfterPost(battleNoEventDuration);
                else logHHAuto('Troll: battle (no event) AJAX still busy after ' + AJAX_IDLE_TIMEOUT_MS + 'ms, skipping settle');
            }
        }
        else
        {
            logHHAuto('Unable to identify page.');
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
            return;
        }
        return;
    }

    static RechargeCombat(canBuyResult:{canBuy:boolean, price:number, max:number, toBuy:number, event_mythic:string, type:string})
    {
        const Hero=getHero();

        if (canBuyResult.canBuy)
        {
            logHHAuto('Recharging '+canBuyResult.toBuy+' fights for '+canBuyResult.price+' kobans.');
            const hcConfirmValue = getHHVars('Hero.infos.hc_confirm');
            setHHVars('Hero.infos.hc_confirm',true);
            // We have the power.
            Hero.recharge($("button.orange_text_button.manual-recharge"), canBuyResult.type, canBuyResult.toBuy, canBuyResult.price);
            setHHVars('Hero.infos.hc_confirm',hcConfirmValue);
            logHHAuto('Recharged up to '+canBuyResult.max+' fights for '+canBuyResult.price+' kobans.');
        }
    }

    
    /**
     * Shared core for canBuyFight / canBuyFightForRaid.
     * Each public wrapper computes its strategy-specific buy amounts, the
     * activation predicate and the x50 gate, then delegates the common
     * shard/energy gate, x50-vs-x20 decision, koban check, logging and result
     * assembly here. Behavior-preserving: the raid path keeps its historical
     * max(=20)/toBuy(=eventAutoBuy) mismatch through separate maxx20 and
     * x20BuyAmount params.
     */
    private static evaluateFightPurchase(p: {
        shards: number | undefined;
        currentFight: number;
        pricePerFight: number;
        activated: boolean;
        eventMythic: string;
        maxx50: number;
        maxx20: number;
        x20BuyAmount: number;
        x50Allowed: boolean;
        logging: boolean;
    })
    {
        const result = {canBuy:false, price:0, max:0, toBuy:0, event_mythic:"false", type:"fight"};

        // #1565: only buy when energy is empty (0) and girl not yet won (shards < 100)
        if (Number.isInteger(p.shards) && p.currentFight === 0 && (p.shards as number) < 100)
        {
            if (!p.activated)
            {
                return result;
            }
            result.event_mythic = p.eventMythic;

            const remainingShards = Number(100 - (p.shards as number));
            const minShardsx50 = getStoredValue(HHStoredVarPrefixKey + SK.minShardsX50);
            if
                (
                    minShardsx50 !== undefined && Number.isInteger(Number(minShardsx50)) && remainingShards >= Number(minShardsx50)
                    && HeroHelper.getKoban()>= (p.pricePerFight * p.maxx50)+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank))
                    && getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true"
                    && p.currentFight < p.maxx50
                    && p.x50Allowed
                )
            {
                result.max = p.maxx50;
                result.canBuy = true;
                result.price = p.pricePerFight * p.maxx50;
                result.toBuy = p.maxx50;
            }
            else
            {

                if (p.logging && getStoredValue(HHStoredVarPrefixKey+SK.useX50Fights) === "true")
                {
                    logHHAuto(`Unable to recharge up to ${p.maxx50} for ${p.pricePerFight * p.maxx50} kobans : current energy : ${p.currentFight}, remaining shards : ${remainingShards}/${getStoredValue(HHStoredVarPrefixKey + SK.minShardsX50)}, kobans : ${HeroHelper.getKoban()}/${Number(getStoredValue(HHStoredVarPrefixKey + SK.kobanBank))}`);
                }
                if (HeroHelper.getKoban()>=(p.pricePerFight * p.x20BuyAmount)+Number(getStoredValue(HHStoredVarPrefixKey+SK.kobanBank)))
                {
                    result.max = p.maxx20;
                    result.canBuy = true;
                    result.price = p.pricePerFight * p.x20BuyAmount;
                    result.toBuy = p.x20BuyAmount;
                }
                else if (p.logging)
                {
                    logHHAuto(`Unable to recharge up to ${p.x20BuyAmount} for ${p.pricePerFight * p.x20BuyAmount} kobans : current energy : ${p.currentFight}, kobans : ${HeroHelper.getKoban()}, Kobans Bank : ${Number(getStoredValue(HHStoredVarPrefixKey + SK.kobanBank))}`);
                }
            }
        }

        return result;
    }

    static canBuyFight(eventGirl:StoredEventGirl, logging=true)
    {
        const type="fight";
        const hero=getHero();
        const MAX_BUY = 200;
        const currentFight = Troll.getEnergy();
        const eventAutoBuy =  Math.min(Number(getStoredValue(HHStoredVarPrefixKey+SK.autoBuyTrollNumber))       || 20, MAX_BUY-currentFight);
        const mythicAutoBuy = Math.min(Number(getStoredValue(HHStoredVarPrefixKey+SK.autoBuyMythicTrollNumber)) || 20, MAX_BUY-currentFight);
        const pricePerFight = hero.energies[type].seconds_per_point * (readPrices()![type + '_cost_per_minute'] / 60);

        let activated = false;
        let eventMythic = "false";
        if (
            (
                getStoredValue(HHStoredVarPrefixKey+SK.buyCombat) ==="true"
                && getStoredValue(HHStoredVarPrefixKey+SK.plusEvent) ==="true"
                && getSecondsLeft("eventGoing") !== 0
                && (Number(getStoredValue(HHStoredVarPrefixKey+SK.buyCombTimer)) === 0 || getSecondsLeft("eventGoing") <= Number(getStoredValue(HHStoredVarPrefixKey+SK.buyCombTimer)) * 3600)
                && eventGirl?.girl_id && !eventGirl?.is_mythic
            )
            ||
            (
                getStoredValue(HHStoredVarPrefixKey+SK.plusEventMythic) ==="true"
                && getStoredValue(HHStoredVarPrefixKey+SK.buyMythicCombat) === "true"
                && getSecondsLeft("eventMythicGoing") !== 0
                && (Number(getStoredValue(HHStoredVarPrefixKey+SK.buyMythicCombTimer)) === 0 || getSecondsLeft("eventMythicGoing") <= Number(getStoredValue(HHStoredVarPrefixKey+SK.buyMythicCombTimer)) * 3600)
                && eventGirl?.is_mythic
            )
        )
        {
            activated = true;
            eventMythic = eventGirl.is_mythic.toString();
        }

        const maxx50 = eventMythic === "true" ? Math.max(50, mythicAutoBuy) : Math.max(50, eventAutoBuy);
        const maxx20 = eventMythic === "true" ? mythicAutoBuy : eventAutoBuy;

        return Troll.evaluateFightPurchase({
            shards: eventGirl?.shards,
            currentFight,
            pricePerFight,
            activated,
            eventMythic,
            maxx50,
            maxx20,
            x20BuyAmount: maxx20,
            x50Allowed: (eventMythic === "true" || getStoredValue(HHStoredVarPrefixKey+SK.useX50FightsAllowNormalEvent) === "true"),
            logging,
        });
    }

    static canBuyFightForRaid(raid:LoveRaid, logging=true)
    {
        const type="fight";
        const hero=getHero();
        const MAX_BUY = 200;
        const maxx20 = 20;
        const currentFight = Troll.getEnergy();
        const eventAutoBuy = Math.min(Number(getStoredValue(HHStoredVarPrefixKey + SK.autoBuyLoveRaidTrollNumber)) || maxx20, MAX_BUY - currentFight);
        const maxx50 = Math.max(50, eventAutoBuy);
        const pricePerFight = hero.energies[type].seconds_per_point * (readPrices()![type + '_cost_per_minute'] / 60);

        const activated = !!(
            getStoredValue(HHStoredVarPrefixKey + SK.buyLoveRaidCombat) === "true"
            && LoveRaidManager.isAnyActivated()
            && raid?.seconds_until_event_end > 0
            && raid?.id_girl
        );

        return Troll.evaluateFightPurchase({
            shards: raid?.girl_shards,
            currentFight,
            pricePerFight,
            activated,
            eventMythic: "false",
            maxx50,
            maxx20,
            x20BuyAmount: eventAutoBuy,
            x50Allowed: true,
            logging,
        });
    }
}
