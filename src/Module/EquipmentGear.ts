// EquipmentGear.ts -- The gear menu on the market page: pick the best armor
// for the hero's six slots and put it on, level the worn mythics, and mark
// the mythics worth keeping. Also "Level-up gear" from the team page, which
// levels the team girls' worn mythics on the same machinery.
//
// One button opens a menu with four actions: Current Best Gear, Possible
// Best Gear, Upgrade Gear and Mark Keepers. The two "best" actions follow
// the theme of the team last fielded (see resolveTheme).
//
// The ranking itself lives in Service/EquipmentOptimizerService.ts and is
// pure. This file only does the impure half: read the game's globals and
// DOM, page through the inventory, show the preview, and fire the equip
// calls.
//
// Background, data model and the measurement traps:
// docs/reference/equipment-resonance.md.
//
// Opening the HH Gear menu starts the work pause for the market (WorkPause.ts),
// and a run of Upgrade Gear or Level-up gear stands under it on every page it
// passes, so no pipeline block takes the player off the market or the run off
// the upgrade page. A run the material or the money cannot take further
// goes back where it started, like a finished one -- Level-up gear to
// edit-team, so Stuff Team can follow (#1914). A run that fails -- an error,
// an item that is not the one queued -- ends the pause and goes home
// (abortRun).
//
// Used by: Service/AutoLoopPageHandlers.ts (market page, girl page, and the
// two upgrade pages), Module/TeamModule.ts (Level-up gear)

import { ConfigHelper } from "../game/ConfigHelper";
import { keepKey, keepKeyFromRaw, pickKeepers } from "../Service/EquipmentKeepService";
import { HeroHelper } from "../game/HeroHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getPage } from "../game/PageHelper";
import { readArmorInventory, readItemToUpgrade, readTeams } from "../game/pageData";
import { deleteStoredValue, getStoredValue, getStoredJSON, setStoredValue } from "../core/storage/storage";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { addNutakuSession, gotoPage, safeReload } from "../game/PageNavigationService";
import { endWorkPause, isWorkPauseActive, startWorkPause, workPauseReturnToZone } from "../Service/WorkPause";
import {
    ArmorItem,
    GearPlan,
    GearTheme,
    parseArmorItem,
    parseTheme,
    GearMode,
    planCurrentBest,
    planPossibleBest,
    MYTHIC_MAX_LEVEL,
    themeFromTeamData,
} from "../Service/EquipmentOptimizerService";
import {
    GIRL_GEAR_MAX_LEVEL,
    GIRL_UPGRADE_PATH,
    type GirlUpgradeTarget,
    type RawGirlArmor,
    UPGRADE_PATH,
    UpgradeTarget,
    countMaterialStock,
    decideNextLevelUp,
    girlUpgradePageUrl,
    parseRequirement,
    pickGirlUpgradeTargets,
    pickUpgradeTargets,
    summariseNoTargets,
    type NoUpgradeSummary,
    upgradePageUrl,
} from "../Service/EquipmentUpgradeService";
import type { PlayerClass } from "../Service/TeamScoringService";
import { fillHHPopUp } from "../Utils/HHPopup";
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "../game/ajax";
import { safeJsonParse } from "../core/json";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";

/** Hard stop for the inventory walk. The test account held 1614 armors; at
 *  the page sizes the game uses that is well under 100 requests. A cap this
 *  side of infinity keeps a changed response shape from looping forever. */
const MAX_INVENTORY_PAGES = 120;

/** One queued item.
 *
 *  `tries` is what bounds the hand-off between the two pages. At the cap the
 *  game navigates off the upgrade page by itself, so the queue is handed on
 *  from the market instead, and a head that cannot be opened at all would
 *  otherwise bounce between the two forever. */
interface UpgradeQueueEntry {
    id: number;
    name: string;
    slot: number;
    startedAt?: number;
    tries?: number;
    /** Level-up gear only: the money the run must leave. */
    moneyToKeep?: number;
}

/**
 * What differs between the two upgrade pages. The page code is the same game
 * bundle; the run differs in where it starts, where the game drops it after a
 * capped item, and the cap.
 *
 *   hero: /mythic-equipment-upgrade.html, cap 20; after the cap the game goes
 *         to the market, which hands the queue on.
 *   girl: /girl-equipment-upgrade.html, cap 10; after the cap the game goes
 *         to /girl/<id>?resource=equipment (measured in mythic_equipment.js),
 *         so the girl page hands the queue on.
 *
 * Two queue keys, so neither hand-off page picks up the other run's queue and
 * sends it to a page that would bounce it.
 */
interface UpgradeProfile {
    queueKey: string;
    maxLevel: number;
    path: string;
    url: (id: number) => string;
    idOnPage: () => number;
}

const HERO_UPGRADE: UpgradeProfile = {
    queueKey: TK.gearUpgradeQueue,
    maxLevel: MYTHIC_MAX_LEVEL,
    path: UPGRADE_PATH,
    url: id => upgradePageUrl({ id_member_armor: id }),
    // A worn item reports its id under id_member_armor_equipped, and the
    // game sends it back as a string.
    idOnPage: () => Number(readItemToUpgrade()?.id_member_armor_equipped
        ?? readItemToUpgrade()?.id_member_armor),
};

const GIRL_UPGRADE: UpgradeProfile = {
    queueKey: TK.girlGearUpgradeQueue,
    maxLevel: GIRL_GEAR_MAX_LEVEL,
    path: GIRL_UPGRADE_PATH,
    url: girlUpgradePageUrl,
    idOnPage: () => Number(readItemToUpgrade()?.id_girl_armor_equipped),
};

/** Stuff Team's default, so the two team buttons start from the same floor. */
const DEFAULT_MONEY_TO_KEEP = 500_000_000;

/** How long a queue may sit untouched before the market page forgets it.
 *  Long enough to survive the navigation the Start button triggers. */
const STALE_QUEUE_MS = 90_000;

/** How often the market list may be scrolled before accepting that nothing
 *  more arrives. The game pages it in batches (measured: 100 slots on
 *  arrival, 299 after scrolling to the end) and the test account held 1614
 *  armors, so this has to allow a lot of passes; it bounds a changed page,
 *  not a normal inventory. */
const MAX_MATERIAL_SCROLLS = 60;

/** How many scroll passes between two Auto Select attempts while the list is
 *  still filling. Asking after every pass would add its own wait to each of
 *  the 60, which is the cost paid in the case that needs the passes least --
 *  the one where the material never suffices. Asking every fifth pass ends
 *  the common case within seconds and adds twelve attempts to the rare one. */
const AUTO_SELECT_EVERY = 5;

/** How often the market page may re-open the same head before giving up on
 *  it. Two chances, because the first may be the hand-off after the game's
 *  own redirect and the second a genuine retry; a third means the page is
 *  not opening at all. */
const MAX_QUEUE_HEAD_TRIES = 3;

const SLOT_NAMES: Record<number, string> = {
    1: 'Head', 2: 'Body', 3: 'Legs', 4: 'Flag', 5: 'Pet', 6: 'Weapon',
};

/** What each priority tier means, for the log and the preview. */
const TIER_NAMES: Record<number, string> = {
    1: 'mythic, class + theme',
    2: 'mythic, class',
    3: 'mythic, theme',
    4: 'mythic',
    5: 'no capped mythic for this slot',
};

// The same two tables as language keys for the popups; the English names
// above stay for the log, which is what bug reports are read from.
const SLOT_KEYS: Record<number, string> = {
    1: 'HHGearSlotHead', 2: 'HHGearSlotBody', 3: 'HHGearSlotLegs',
    4: 'HHGearSlotFlag', 5: 'HHGearSlotPet', 6: 'HHGearSlotWeapon',
};

const TIER_KEYS: Record<number, string> = {
    1: 'HHGearTierClassTheme', 2: 'HHGearTierClass', 3: 'HHGearTierTheme',
    4: 'HHGearTierMythic', 5: 'HHGearTierNone',
};

export class EquipmentGear {

    /** Guards against a second injection when the page handler runs again. */
    private static running = false;

    /**
     * Inject the gear menu button next to the armor inventory, or take it
     * away again when the player is on one of the other market tabs. Called
     * from the shop page handler and re-entered on every tab switch.
     */
    static moduleGearActions(): void {
        if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDShop")) return;

        EquipmentGear.resumeUpgradeQueue(HERO_UPGRADE);
        EquipmentGear.watchTabSwitch();

        // After an equip the market reloads, and an upgrade run ends by
        // opening it again; either way it opens My Hero on Boosters
        // (measured; no URL parameter picks the tab). The armor tab is where
        // the new stats show and where HH Gear lives.
        // Like the manual collect-all flags of the events, the key goes only
        // once the work is done: the tab clicked on this page and open. An
        // armor tab open without a click is the page before the reload.
        if (getStoredValue(HHStoredVarPrefixKey + TK.gearReopenArmorTab) === 'true') {
            const armorTab = $('.my-hero-switch-tab[type="armor"]');
            if (EquipmentGear.armorTabClicks > 0 && (armorTab.hasClass('active') || EquipmentGear.armorTabClicks >= 10)) {
                logHHAuto(`Gear: armor tab ${armorTab.hasClass('active') ? 'open' : 'still closed'} after ${EquipmentGear.armorTabClicks} click(s).`);
                deleteStoredValue(HHStoredVarPrefixKey + TK.gearReopenArmorTab);
            } else if (armorTab.length > 0 && !armorTab.hasClass('active')) {
                if (nowMs() - EquipmentGear.armorTabClickedAt >= 1500) {
                    EquipmentGear.armorTabClickedAt = nowMs();
                    EquipmentGear.armorTabClicks++;
                    logHHAuto(`Gear: opening the armor tab after the reload (try ${EquipmentGear.armorTabClicks}).`);
                    armorTab.first().trigger('click');
                }
                return;
            }
        }

        // The player's own inventory has its own tab strip
        // (.my-hero-switch-tab: booster / armor / player-stats), separate
        // from the merchant's five .market-menu-switch-tab tabs that Shop.ts
        // reads. The tab type is the gate.
        if ($('.my-hero-switch-tab.active[type="armor"]').length === 0) {
            $('#HHGearButtons').remove();
            return;
        }

        // shop.html carries two separate equipment UIs (measured on the live
        // page). The merchant tree (#shops .shop-container
        // #equipement-tab-container) holds `#player-inventory.armor` with every
        // owned item, but is not rendered at all -- every node in it measures
        // 0x0. The visible one is the My Hero tree,
        // `#my-hero-equipement-tab-container`, whose `.bottom-container` hosts
        // the game's own Level-up and Equip buttons. Anchoring to the inventory
        // container puts the buttons in the dead tree, where they exist but can
        // never be clicked.
        const host = $('#my-hero-equipement-tab-container .bottom-container');
        if (host.length === 0) return;
        // Already injected? Then stop -- and clear any extra copies first.
        //
        // The test is on the container, not on a button id: an id tied to one
        // particular button goes stale as soon as the buttons change, the check
        // then never fires, and every tab switch appends another block until
        // the row is full of copies. Sweeping the extras also lets a page that
        // already collected some repair itself instead of needing a reload.
        const existing = document.querySelectorAll('#HHGearButtons');
        if (existing.length > 0) {
            for (let i = 1; i < existing.length; i++) existing[i].remove();
            return;
        }

        // One narrow button: on the live page only 150 device px of width and
        // 115 of height are left in this row beside the game's own buttons
        // (measured), so the actions live in a menu (see showMenu).
        GM_addStyle('#HHGearButtons{display:flex;margin-left:10px;align-items:center;}'
            + '#HHGearButtons .tooltipHH{margin:0;padding:0;}'
            + '#HHGearButtons .myButton{display:flex;align-items:center;justify-content:center;'
            + 'box-sizing:border-box;width:90px;height:34px;margin:0;padding:2px 4px;'
            + 'font-size:11px;line-height:12px;text-align:center;overflow:hidden;}'
            + '#HHGearMenuList{list-style:none;margin:0;padding:0;}'
            + '#HHGearMenuList li{padding:0;margin:0 0 6px 0;}'
            + '#HHGearMenuList a{display:block;padding:7px 10px;border:1px solid #ffa23e;'
            + 'border-radius:4px;color:#000;font-weight:bold;text-decoration:none;cursor:pointer;}'
            + '#HHGearMenuList a:hover{background:rgba(255,162,62,.18);}'
            + '#HHGearMenuList .sub{display:block;color:#444;font-weight:normal;'
            + 'font-size:11px;margin-top:2px;}'
            // The keep marker. Anchored to the slot itself so it rides along
            // when the inventory re-renders a row.
            + '#player-inventory-armor .slot{position:relative;}'
            + '.HHKeepMark{position:absolute;top:0;right:0;width:22px;height:22px;z-index:5;'
            + 'pointer-events:none;background-repeat:no-repeat;background-size:22px 22px;}');

        EquipmentGear.addPreviewStyles();

        // One button, not four. Measured on the live page: between the game's
        // own Level-up/Equip buttons and the right edge of .bottom-container
        // there are 150 device px (~98 CSS px) of width and 115 (~75) of
        // height -- room for two buttons, not four, and the fourth was drawn
        // over the Equipped Items panel where it could not be clicked. The
        // actions moved into a menu, which also means the next one costs no
        // space at all.
        host.append('<div id="HHGearButtons">' + gearButton('HHGearMenu') + '</div>');
        // The gear work on the market is a sequence like the team's: preview,
        // Equip (a reload), Upgrade Gear over the upgrade pages. The pipeline
        // waits from the first click (WorkPause.ts).
        $("#HHGearMenu").on("click", () => { startWorkPause('gear'); EquipmentGear.showMenu(); });

        // Delegated: the entries live in the popup, which is rebuilt each time.
        $(document).off('click.hhgear').on('click.hhgear', '#HHGearPreview [data-gear-action]', function () {
            const action = (this as HTMLElement).dataset.gearAction;
            if (action === 'current') void EquipmentGear.preview('current');
            else if (action === 'possible') void EquipmentGear.preview('possible');
            else if (action === 'upgrade') void EquipmentGear.previewUpgrade();
            else if (action === 'keep') void EquipmentGear.markKeepers();
        });
    }

    /**
     * Carry an upgrade run on from the page the game lands on, or forget it.
     *
     * For the hero that is the market, for the girls the girl page (see
     * UpgradeProfile). The market is where a hero run both starts and lands: at the cap the game
     * navigates off the upgrade page by itself, so the hand-off to the next
     * item cannot happen there -- the upgrade page writes the remaining queue
     * before it triggers that redirect, and this opens whatever it left. The
     * Start button leaves the same state behind, so both cases are one code
     * path.
     *
     * An old queue is dropped instead: being back here with one means the run
     * is over one way or another. The age check is what keeps that from
     * eating the queue the Start button just wrote, one navigation earlier.
     */
    private static resumeUpgradeQueue(profile: UpgradeProfile): void {
        if (EquipmentGear.resumeNavigating) return;
        const queue = getStoredJSON<UpgradeQueueEntry[]>(HHStoredVarPrefixKey + profile.queueKey, []);
        if (!Array.isArray(queue) || queue.length === 0) return;

        const startedAt = Number(queue[0]?.startedAt) || 0;
        if (nowMs() - startedAt >= STALE_QUEUE_MS) {
            EquipmentGear.resumeNavigating = true;
            EquipmentGear.abortRun(profile, `dropping a stale upgrade queue (${queue.length} item(s) left);`
                + ' the run is no longer on the upgrade page.');
            return;
        }

        const head = queue[0];
        const tries = (Number(head.tries) || 0) + 1;
        if (tries > MAX_QUEUE_HEAD_TRIES) {
            // The upgrade page for this item does not open -- it bounces
            // straight back here, so nothing was spent on it. Skipping it is
            // the only way the rest of the queue gets its turn.
            const rest = queue.slice(1);
            logHHAuto(`Gear: ${head.name} (slot ${head.slot}) did not open after`
                + ` ${MAX_QUEUE_HEAD_TRIES} attempt(s); skipping it,`
                + ` ${rest.length} item(s) left.`);
            if (rest.length === 0) {
                EquipmentGear.finishRun(profile, 'nothing left to open.');
                return;
            }
            setStoredValue(HHStoredVarPrefixKey + profile.queueKey,
                JSON.stringify(rest.map(r => ({ ...r, startedAt: nowMs(), tries: 0 }))));
            EquipmentGear.resumeNavigating = true;
            EquipmentGear.gotoUpgradePage(profile, rest[0].id);
            return;
        }

        setStoredValue(HHStoredVarPrefixKey + profile.queueKey,
            JSON.stringify([{ ...head, tries }, ...queue.slice(1)]));
        logHHAuto(`Gear: upgrade run continues with ${head.name} (slot ${head.slot});`
            + ` ${queue.length} item(s) left.`);
        EquipmentGear.resumeNavigating = true;
        EquipmentGear.gotoUpgradePage(profile, head.id);
    }

    /** The girl page's half of Level-up gear: the game lands here after every
     *  item that reached level 10. A no-op without a queue. */
    static resumeGirlUpgradeQueue(): void {
        EquipmentGear.resumeUpgradeQueue(GIRL_UPGRADE);
    }

    /** One navigation per page load. The market handler runs on every autoloop
     *  tick, and `location.href` does not take effect before the next one --
     *  without this the retry budget would be spent waiting for the browser. */
    private static resumeNavigating = false;

    private static armorTabClickedAt = 0;
    private static armorTabClicks = 0;
    private static tabWatcherBound = false;

    private static previewStylesAdded = false;

    /** The popup's styles, apart from the market button's: Level-up gear
     *  opens the same popup on the team page. */
    private static addPreviewStyles(): void {
        if (EquipmentGear.previewStylesAdded) return;
        EquipmentGear.previewStylesAdded = true;
        // The popup sits on white (#HHAutoPopupGlobalPopup is
        // rgb(255,255,255), measured), so everything in here is dark on
        // light -- white borders would not show at all.
        GM_addStyle('#HHGearPreview{color:#000;}'
            + '#HHGearPreview h1,#HHGearPreview h2,#HHGearPreview h3,#HHGearPreview th{color:#000;}'
            + '#HHGearPreview table{width:100%;border-collapse:collapse;font-size:12px;}'
            + '#HHGearPreview th,#HHGearPreview td{padding:2px 6px;text-align:left;'
            + 'border-bottom:1px solid rgba(0,0,0,0.15);}'
            + '#HHGearPreview td.num{text-align:right;font-variant-numeric:tabular-nums;}');
    }

    /** Re-run the injection after a tab switch. The market swaps tabs without
     *  a page load, and it opens on Boosters -- so a one-shot injection from
     *  the page handler would never see the armor tab at all. */
    private static watchTabSwitch(): void {
        if (EquipmentGear.tabWatcherBound) return;
        EquipmentGear.tabWatcherBound = true;
        $(document).on('click', '.my-hero-switch-tab', () => {
            setTimeout(() => EquipmentGear.moduleGearActions(), 400);
        });
    }

    // ---------------------------------------------------------------- data

    /**
     * The theme the resonance is matched against.
     *
     * Primary source is what TeamModule stored when it last fielded a team.
     * The fallback recomputes it from `teams_data`, which the market page
     * does not have -- so it usually returns null there, and null means
     * "do nothing and say so". Acting on a guessed theme would equip the
     * wrong six items.
     */
    static resolveTheme(): GearTheme | null {
        const stored = parseTheme(getStoredValue(HHStoredVarPrefixKey + TK.teamTheme));
        if (stored) return stored;
        // `teams_data` does not exist on the market page (measured), so this
        // only ever fires if the game starts shipping it there.
        return EquipmentGear.readThemeFromTeamsData();
    }

    /**
     * Theme of the team the game has selected for battle, straight out of
     * `teams_data`. Runs on the teams page, where TeamModule's own writer
     * does not: a player who never presses HHauto's team buttons still ends
     * up with a usable theme.
     */
    static recordTeamTheme(): void {
        const theme = EquipmentGear.readThemeFromTeamsData();
        if (!theme) return;
        if (parseTheme(getStoredValue(HHStoredVarPrefixKey + TK.teamTheme)) === theme) return;
        setStoredValue(HHStoredVarPrefixKey + TK.teamTheme, theme);
        logHHAuto('Gear: team theme is "' + theme + '" (from teams_data); the gear buttons will match resonance against it.');
    }

    /** Prefers the team the game marks as fielded; falls back to the first
     *  team that actually holds girls. */
    private static readThemeFromTeamsData(): GearTheme | null {
        const teams = readTeams();
        if (!teams || typeof teams !== 'object') return null;
        const entries = Object.values(teams) as any[];
        const fielded = entries.find(t => Array.isArray(t?.selected_for_battle_type)
            && t.selected_for_battle_type.length > 0);
        return themeFromTeamData(fielded)
            ?? themeFromTeamData(entries.find(t => Array.isArray(t?.girls) && t.girls.length > 0));
    }

    /** The six items the hero is wearing, read from the equipped panel.
     *  Present and complete on every market tab, so this does not depend on
     *  the armor tab being open. */
    private static readEquipped(): ArmorItem[] {
        const items: ArmorItem[] = [];
        $('#equiped .armor div[id_item]').each(function () {
            const raw = safeJsonParse<any>((this as HTMLElement).dataset.d ?? '', null);
            // true: these objects carry id_member_armor_equipped and no
            // id_member_armor at all.
            const parsed = raw ? parseArmorItem(raw, true) : null;
            if (parsed) items.push(parsed);
        });
        return items;
    }

    /**
     * Every armor in the inventory.
     *
     * The first page arrives with the document as `player_inventory.armor`;
     * the rest come from `market_get_armor`, which takes the last id seen.
     *
     * The response is `{items: [...], success: true}` with an empty `items`
     * marking the end of the list -- the same contract
     * `onInventoryAnswer` (features/market/sellLoading.ts) relies on. Anything else aborts loudly:
     * an optimiser that silently sees a third of the inventory would
     * quietly equip the wrong items.
     */
    private static async fetchInventory(): Promise<ArmorItem[] | null> {
        const ajax = getHHAjax();
        if (!ajax) {
            logHHAuto('Gear: shared.general.hh_ajax is missing, aborting -- nothing was changed.');
            return null;
        }

        const seen = new Set<number>();
        const items: ArmorItem[] = [];
        // Returns the last id the page carried -- including entries that
        // parseArmorItem rejects (girl equipment shares the inventory), so
        // paging keeps advancing instead of asking for the same page again.
        const collect = (list: any[]): number => {
            let lastSeenId = 0;
            for (const raw of list) {
                const id = Number(raw?.id_member_armor);
                if (Number.isFinite(id)) lastSeenId = id;
                const parsed = parseArmorItem(raw);
                if (!parsed || seen.has(parsed.id_member_armor)) continue;
                seen.add(parsed.id_member_armor);
                items.push(parsed);
            }
            return lastSeenId;
        };

        const firstPage = readArmorInventory();
        if (!Array.isArray(firstPage)) {
            logHHAuto('Gear: player_inventory.armor is not an array on this page, aborting.');
            return null;
        }
        let lastId = collect(firstPage);
        let pages = 0;
        while (pages < MAX_INVENTORY_PAGES) {
            pages++;
            const data: any = await new Promise(resolve => {
                ajax({ action: 'market_get_armor', id_member_armor: lastId }, resolve);
            }).catch(() => null);

            if (!data) break;
            const list: any[] | null = Array.isArray(data.items) ? data.items : null;
            if (list === null) {
                logHHAuto('Gear: unexpected market_get_armor response, aborting after '
                    + items.length + ' items. Keys: ' + Object.keys(data).join(','));
                return null;
            }
            if (list.length === 0) break;
            const nextId = collect(list);
            // The game answers the same page when the cursor stops moving;
            // without this the loop would only end at the request cap.
            if (nextId === 0 || nextId === lastId) break;
            lastId = nextId;
        }
        if (pages >= MAX_INVENTORY_PAGES) {
            logHHAuto('Gear: stopped paging the inventory at the ' + MAX_INVENTORY_PAGES
                + '-request cap; the plan below only covers ' + items.length + ' items.');
        }

        logHHAuto('Gear: read ' + items.length + ' armors from the inventory in ' + pages + ' request(s).');
        return items;
    }

    // ------------------------------------------------------------- preview

    /** Gather everything, build the plan, and show it. Nothing is changed
     *  until the player presses the button in the preview. */
    private static async preview(mode: GearMode): Promise<void> {
        if (EquipmentGear.running) return;
        EquipmentGear.running = true;
        const modeName = mode === 'current' ? 'Current Best Gear' : 'Possible Best Gear';
        // The popup title follows the menu language; modeName stays English
        // for the log, which is what bug reports are read from.
        const modeTitle = EquipmentGear.gearTitle(mode === 'current' ? 'HHGearCurrentBest' : 'HHGearPossibleBest');
        try {
            const theme = EquipmentGear.resolveTheme();
            if (!theme) {
                const msg = 'No team theme known yet. Open your team page once -- the "Change team"'
                    + ' button on the league page gets you there -- and the theme is picked up on the'
                    + ' way in. Nothing needs to be built. Picking gear on a guessed theme would equip'
                    + ' the wrong items, which is why this stops instead.';
                logHHAuto('Gear: ' + msg + ' Nothing was changed.');
                EquipmentGear.showMessage(modeTitle, EquipmentGear.gearText('HHGearMsgNoTheme'));
                return;
            }

            const rawClass = Number(HeroHelper.getClass());
            if (rawClass !== 1 && rawClass !== 2 && rawClass !== 3) {
                logHHAuto('Gear: hero class is ' + rawClass + ', aborting -- nothing was changed.');
                EquipmentGear.showMessage(modeTitle, EquipmentGear.gearText('HHGearMsgNoClass'));
                return;
            }
            const playerClass = rawClass as PlayerClass;

            EquipmentGear.showMessage(modeTitle, EquipmentGear.gearText('HHGearMsgReading'));
            const inventory = await EquipmentGear.fetchInventory();
            if (inventory === null) {
                EquipmentGear.showMessage(modeTitle,
                    EquipmentGear.gearText('HHGearMsgNoInventory'));
                return;
            }

            const equipped = EquipmentGear.readEquipped();
            if (equipped.length === 0) {
                // Either the hero really wears nothing, or the equipped panel
                // moved. Both end with a plan whose "costs you today" column
                // is measured against an empty slot, so say so out loud.
                logHHAuto('Gear: read 0 equipped items from #equiped .armor div[id_item].'
                    + ' The per-slot cost below is measured against an empty slot.');
            }
            // Keyed by source as well as id. The worn panel and the
            // inventory draw their ids from two different spaces that
            // overlap in range (measured: inventory 567,162..2,136,163,515,
            // worn 464,128..2,806,648), so a bare numeric key can collide
            // and silently drop whichever item lost the merge -- taking a
            // candidate out of the running with no error anywhere.
            const byKey = new Map<string, ArmorItem>();
            for (const item of [...equipped, ...inventory]) {
                const key = `${item.equipped ? 'eq' : 'inv'}:${item.id_member_armor}`;
                if (!byKey.has(key)) byKey.set(key, item);
            }
            const all = [...byKey.values()];

            const plan = mode === 'current'
                ? planCurrentBest(all, playerClass, theme)
                : planPossibleBest(all, playerClass, theme);

            EquipmentGear.logPlan(modeName, theme, plan, mode);
            EquipmentGear.showPlan(modeTitle, theme, plan, mode);
        } catch (err) {
            logHHAuto('Gear: ' + modeName + ' failed before any change was made: ' + err);
            EquipmentGear.showMessage(modeTitle, EquipmentGear.gearText('HHGearMsgFailed'));
        } finally {
            EquipmentGear.running = false;
        }
    }

    /** One log line per planned swap, plus the totals. Written before the
     *  player can execute, so the log holds the plan even if the run is
     *  abandoned halfway. */
    private static logPlan(modeName: string, theme: GearTheme, plan: GearPlan, mode: GearMode): void {
        logHHAuto(`Gear [${modeName}]: theme=${theme}, ${plan.changes.length} of 6 slots would change.`);
        for (const pick of plan.picks) {
            const where = `  Slot ${pick.slot} (${SLOT_NAMES[pick.slot]})`;
            if (!pick.chosen) { logHHAuto(`${where}: no item owned.`); continue; }
            if (!pick.changed) {
                logHHAuto(`${where}: keeping ${EquipmentGear.describe(pick.chosen)}`
                    + ` -- ${TIER_NAMES[pick.tier]}.`);
                continue;
            }
            const from = pick.current ? EquipmentGear.describe(pick.current) : 'an empty slot';
            const projected = mode === 'possible'
                ? ` Once levelled: ${fmtSignedPct(pick.projectedResonanceDelta ?? 0)} resonance.`
                : '';
            const warn = pick.projectionUnreliable
                ? ' (this item does not follow the known mythic curve)'
                : '';
            logHHAuto(`${where}: ${EquipmentGear.describe(pick.chosen)} [${TIER_NAMES[pick.tier]}]`
                + ` replaces ${from}, ${fmtSigned(pick.caracDelta)} carac points today,`
                + ` ${fmtSignedPct(pick.resonanceDelta)} active resonance.${projected}${warn}`);
        }
        if (mode === 'possible') {
            logHHAuto(`  Total: ${fmtSigned(plan.totalCaracDelta)} carac points today,`
                + ` ${fmtSignedPct(plan.totalProjectedResonanceDelta ?? 0)} resonance once everything is levelled.`);
        } else {
            logHHAuto(`  Total: ${fmtSigned(plan.totalCaracDelta)} carac points,`
                + ` ${fmtSignedPct(plan.totalResonanceDelta)} active resonance.`);
        }
    }

    private static describe(item: ArmorItem): string {
        return `${item.name} (${item.rarity} lvl${item.level}, id ${item.id_member_armor})`;
    }

    /** The four gear actions as a list; they do not fit as buttons. */
    private static showMenu(): void {
        const entry = (action: string, key: string) =>
            `<li><a data-gear-action="${action}">${esc(getTextForUI(key, 'elementText'))}`
            + `<span class="sub">${esc(stripTags(getTextForUI(key, 'tooltip')))}</span></a></li>`;
        EquipmentGear.showMessage(getTextForUI('HHGearMenu', 'elementText'),
            '<ul id="HHGearMenuList">'
            + entry('current', 'HHGearCurrentBest')
            + entry('possible', 'HHGearPossibleBest')
            + entry('upgrade', 'HHGearUpgrade')
            + entry('keep', 'HHGearMarkKeep')
            + '</ul>');
    }

    /** A plain-text message from the language files, escaped for the popup. */
    private static gearText(key: string): string {
        return esc(getTextForUI(key, 'elementText'));
    }

    /** A popup title from the language files: the menu entry's own label. */
    private static gearTitle(key: string): string {
        return getTextForUI(key, 'elementText');
    }

    private static showMessage(title: string, message: string): void {
        fillHHPopUp('HHGearPreview', title,
            `<div id="HHGearPreview" style="padding:10px;max-width:640px;font-size:13px;">${message}</div>`);
    }

    private static showPlan(modeName: string, theme: GearTheme, plan: GearPlan, mode: GearMode): void {
        // Numbers are appended to the labels, not interpolated into them: the
        // translations carry no placeholders (see noTargetsMessage).
        const t = (key: string) => EquipmentGear.gearText(key);
        const rows = plan.picks.map(pick => {
            const slot = `${pick.slot} ${t(SLOT_KEYS[pick.slot])}`;
            if (!pick.chosen) {
                return `<tr><td>${slot}</td><td colspan="4" style="color:#aaa;">${t('HHGearNoItemOwned')}</td></tr>`;
            }
            const label = `${esc(pick.chosen.name)} (${pick.chosen.rarity} lvl${pick.chosen.level})`;
            const tier = `<span style="color:#aaa;">${t(TIER_KEYS[pick.tier])}</span>`;
            if (!pick.changed) {
                return `<tr style="color:#aaa;"><td>${slot}</td><td>${t('HHGearKeepLabel')} ${label}</td>`
                    + `<td>${tier}</td><td class="num">&mdash;</td><td class="num">&mdash;</td></tr>`;
            }
            const warn = pick.projectionUnreliable
                ? ` <span style="color:#fc6;" title="${t('HHGearCurveWarning')}">&#9888;</span>`
                : '';
            const resonance = mode === 'possible'
                ? `${fmtSignedPct(pick.projectedResonanceDelta ?? 0)}`
                  + `<br/><span style="color:#aaa;font-size:10px;">${t('HHGearNowLabel')} ${fmtSignedPct(pick.resonanceDelta)}</span>`
                : fmtSignedPct(pick.resonanceDelta);
            return `<tr><td>${slot}</td><td>${label}${warn}</td><td>${tier}</td>`
                + `<td class="num" style="color:${pick.caracDelta < 0 ? '#f88' : '#7f7'};">${fmtSigned(pick.caracDelta)}</td>`
                + `<td class="num">${resonance}</td></tr>`;
        }).join('');

        const summary = mode === 'possible'
            ? `<p><b>${t('HHGearCaracPointsToday')}: ${fmtSigned(plan.totalCaracDelta)}</b><br/>`
              + `${t('HHGearResonanceOnceLevelled')}: ${fmtSignedPct(plan.totalProjectedResonanceDelta ?? 0)}</p>`
              + `<p>${t('HHGearGapNote')}</p>`
            : `<p><b>${t('HHGearCaracPoints')}: ${fmtSigned(plan.totalCaracDelta)},`
              + ` ${t('HHGearActiveResonance')}: ${fmtSignedPct(plan.totalResonanceDelta)}</b></p>`;

        const resonanceHead = t(mode === 'possible' ? 'HHGearColResonanceAtCap' : 'HHGearColResonance');
        const button = plan.changes.length === 0
            ? `<p style="color:#7f7;">${t('HHGearNothingToChange')}</p>`
            : `<label class="myButton" id="HHGearExecute" style="font-size:14px;width:100%;text-align:center;">`
              + `${t('HHGearEquipPlanned')} (${plan.changes.length})</label>`;

        fillHHPopUp('HHGearPreview', modeName, `
        <div id="HHGearPreview" style="padding:10px;max-width:760px;font-size:13px;">
            <p>${t('HHGearHeroClass')}: <b>${HeroHelper.getClass()}</b>, ${t('HHGearTeamTheme')}: <b>${esc(theme)}</b>.
               ${t('HHGearRankingNote')}</p>
            <table>
                <tr><th>${t('HHGearColSlot')}</th><th>${t('HHGearColItem')}</th><th>${t('HHGearColWhy')}</th>`
                + `<th>${t('HHGearColCaracs')}</th><th>${resonanceHead}</th></tr>
                ${rows}
            </table>
            ${summary}
            <p id="HHGearStatus" style="color:#ffb827;"></p>
            ${button}
        </div>`);

        $('#HHGearExecute').on('click', function () {
            $(this).attr('disabled', 'disabled').css('opacity', '0.5');
            void EquipmentGear.execute(plan);
        });
    }

    // ------------------------------------------------------------- upgrade

    /**
     * Mark the mythics worth keeping, so everything unmarked is safe to spend
     * by hand as upgrade material.
     *
     * Display only: nothing is equipped, sold or consumed here, and the
     * automation never feeds mythics to anything either. The rule lives in
     * EquipmentKeepService -- one piece per slot and element.
     */
    private static async markKeepers(): Promise<void> {
        if (EquipmentGear.running) return;
        EquipmentGear.running = true;
        try {
            const rawClass = Number(HeroHelper.getClass());
            if (rawClass !== 1 && rawClass !== 2 && rawClass !== 3) {
                EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearMarkKeep'), EquipmentGear.gearText('HHGearMsgNoClass'));
                return;
            }

            EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearMarkKeep'), EquipmentGear.gearText('HHGearMsgReading'));
            const inventory = await EquipmentGear.fetchInventory();
            if (inventory === null) {
                EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearMarkKeep'),
                    EquipmentGear.gearText('HHGearMsgNoInventoryMark'));
                return;
            }

            const decision = pickKeepers(inventory, rawClass as PlayerClass);
            // Stored as level-independent keys, not ids: ids change when a
            // piece is unequipped, and the marks have to survive both the walk
            // to the upgrade page and the levelling itself.
            const keys = inventory
                .filter(i => decision.keep.has(i.id_member_armor))
                .map(keepKey);
            setStoredValue(HHStoredVarPrefixKey + TK.gearKeepKeys, JSON.stringify(keys));
            const painted = EquipmentGear.paintKeepMarks(decision.keep);
            const freed = inventory.filter(i =>
                !i.equipped && i.rarity === 'mythic' && !decision.keep.has(i.id_member_armor)).length;

            logHHAuto(`Gear [Mark Keepers]: ${decision.keep.size} mythic(s) marked to keep,`
                + ` ${freed} free as material; ${painted} marker(s) drawn.`);
            for (const g of decision.groups) {
                if (g.freed > 0) {
                    logHHAuto(`  slot ${g.slot} ${g.element}: keeping ${g.keptId}, ${g.freed} free`);
                }
            }

            const t = (key: string) => EquipmentGear.gearText(key);
            const rows = decision.groups
                .map(g => `<tr><td>${g.slot}</td><td>${g.element}</td><td class="num">${g.freed}</td></tr>`)
                .join('');
            EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearMarkKeep'),
                `<p>${t('HHGearMarkedCount')}: ${decision.keep.size}, ${t('HHGearFreeCount')}: ${freed}</p>`
                + `<p>${t('HHGearMarkNote')}</p>`
                + `<table id="HHGearPreview"><tr><th>${t('HHGearColSlot')}</th><th>${t('HHGearColElement')}</th>`
                + `<th>${t('HHGearColFree')}</th></tr>`
                + rows + '</table>');
        } catch (err) {
            logHHAuto('Gear: Mark Keepers failed -- ' + String(err));
        } finally {
            EquipmentGear.running = false;
        }
    }

    /** The stored keep keys, or an empty set when nothing was marked yet. */
    private static storedKeepKeys(): Set<string> {
        const raw = getStoredJSON<string[]>(HHStoredVarPrefixKey + TK.gearKeepKeys, []);
        return new Set(Array.isArray(raw) ? raw.map(String) : []);
    }

    /**
     * Redraw the keep marks in the upgrade page's material list.
     *
     * This is the page where the material is actually chosen by hand, so it is
     * where the marks matter most -- and it is a different document, so the
     * ones painted on the market are gone. Matching is by key rather than by
     * id: the two pages hand out different id spaces, and a levelled piece
     * keeps its key but changes everything else.
     *
     * The list loads lazily while scrolling (measured: 100 slots on arrival,
     * 299 after scrolling to the end), so this observes the container instead
     * of running once.
     */
    static markKeepersOnUpgradePage(): void {
        const keys = EquipmentGear.storedKeepKeys();
        if (keys.size === 0) return;

        const paint = () => {
            let painted = 0;
            document.querySelectorAll('.slot[data-d]').forEach(el => {
                if (el.querySelector('.HHKeepMark') !== null) return;
                const raw = safeJsonParse<unknown>((el as HTMLElement).dataset.d ?? '', null);
                const key = raw ? keepKeyFromRaw(raw) : null;
                if (key === null || !keys.has(key)) return;
                const star = document.createElement('div');
                star.className = 'HHKeepMark';
                star.style.backgroundImage =
                    `url("${ConfigHelper.getHHScriptVars('baseImgPath')}/design/ic_star_orange.svg")`;
                el.appendChild(star);
                painted++;
            });
            return painted;
        };

        GM_addStyle('.slot{position:relative;}'
            + '.HHKeepMark{position:absolute;top:0;right:0;width:22px;height:22px;z-index:5;'
            + 'pointer-events:none;background-repeat:no-repeat;background-size:22px 22px;}');

        paint();
        // The page handler runs on every AutoLoop tick, so this says its piece
        // once. It deliberately reports no count: the material list arrives
        // lazily (measured: 100 slots on load, 299 after scrolling to the end),
        // so any number taken here would be the number of pieces that happened
        // to be rendered in the first second, not the number that will be
        // marked.
        if (!EquipmentGear.upgradeMarksLogged) {
            EquipmentGear.upgradeMarksLogged = true;
            logHHAuto(`Gear: ${keys.size} piece(s) marked to keep; the material list`
                + ' loads while you scroll and gets its markers as it does.');
        }

        const list = document.querySelector('.items-container');
        if (list === null || EquipmentGear.upgradeObserver !== null) return;
        EquipmentGear.upgradeObserver = new MutationObserver(() => { paint(); });
        EquipmentGear.upgradeObserver.observe(list, { childList: true, subtree: true });
    }

    private static upgradeObserver: MutationObserver | null = null;
    private static upgradeMarksLogged = false;

    /**
     * Draw the marker on every kept piece and clear it everywhere else.
     * Returns how many markers ended up on screen, which is what tells the log
     * whether the ids actually matched the rendered slots.
     */
    private static paintKeepMarks(keep: Set<number>): number {
        $('.HHKeepMark').remove();
        let painted = 0;
        $('#player-inventory-armor .slot[id_item]').each(function () {
            const id = Number((this as HTMLElement).getAttribute('id_item'));
            if (!keep.has(id)) return;
            const star = document.createElement('div');
            star.className = 'HHKeepMark';
            // The game's own star, same asset the market UI uses.
            star.style.backgroundImage =
                `url("${ConfigHelper.getHHScriptVars('baseImgPath')}/design/ic_star_orange.svg")`;
            this.appendChild(star);
            painted++;
        });
        return painted;
    }

    /**
     * "Upgrade Gear": level the mythics the hero is wearing towards the cap.
     *
     * The plan is deliberately thin. How much material a level costs is not
     * derivable (see EquipmentUpgradeService) and the upgrade page states it
     * per item, so the preview lists the targets and the stock behind them
     * and leaves the arithmetic to the page that knows it.
     */
    private static async previewUpgrade(): Promise<void> {
        if (EquipmentGear.running) return;
        EquipmentGear.running = true;
        try {
            // A missing theme does not stop this button. What gets upgraded
            // is what the player is wearing, and that is known without a
            // team; the theme only sharpens the order. The equip buttons do
            // stop, because they choose items and a guessed theme would put
            // the wrong one on -- this one only chooses a sequence.
            const theme = EquipmentGear.resolveTheme();
            const rawClass = Number(HeroHelper.getClass());
            if (rawClass !== 1 && rawClass !== 2 && rawClass !== 3) {
                EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearUpgrade'), EquipmentGear.gearText('HHGearMsgNoClass'));
                return;
            }

            EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearUpgrade'), EquipmentGear.gearText('HHGearMsgReading'));
            const inventory = await EquipmentGear.fetchInventory();
            if (inventory === null) {
                EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearUpgrade'),
                    EquipmentGear.gearText('HHGearMsgNoInventory'));
                return;
            }
            const all = [...EquipmentGear.readEquipped(), ...inventory];
            const targets = pickUpgradeTargets(all, rawClass as PlayerClass, theme);
            const stock = countMaterialStock(all);

            logHHAuto(`Gear [Upgrade Gear]: ${targets.length} worn mythic(s) below level ${MYTHIC_MAX_LEVEL},`
                + ` material stock ${stock.legendary} legendary + ${stock.epic} epic.`
                + (theme ? ` Order by team theme "${theme}" and class.`
                    : ' No team theme known, so the order is by class match and slot only.'));
            for (const t of targets) {
                logHHAuto(`  Slot ${t.slot} (${SLOT_NAMES[t.slot]}): ${t.name} at level ${t.level}`
                    + ` [${TIER_NAMES[t.tier]}]`);
            }

            EquipmentGear.showUpgradePlan(targets, stock, theme, summariseNoTargets(all));
        } catch (err) {
            logHHAuto('Gear: Upgrade Gear failed before any change was made: ' + err);
            EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearUpgrade'), EquipmentGear.gearText('HHGearMsgFailed'));
        } finally {
            EquipmentGear.running = false;
        }
    }

    /** The three ways the list comes back empty read as three different
     *  situations, and only one of them is "you are done". Measured
     *  2026-09-11: the game turns a worn legendary away from the upgrade page
     *  under either query parameter, so there is no version of this that can
     *  offer to level the rest of what the player wears. */
    private static noTargetsMessage(empty: NoUpgradeSummary): string {
        const text = (key: string) => esc(getTextForUI(key, 'elementText'));
        switch (empty.reason) {
            case 'none-equipped':
                // The count is appended, not interpolated: the translations
                // carry no placeholders anywhere, and "label: N" reads the
                // same in all four languages.
                return `<p>${text('HHGearUpgradeNoneEquipped')}</p>`
                    + `<p style="color:#aaa;">${text('HHGearUpgradeInInventory')}: ${empty.inInventory}</p>`;
            case 'no-mythic-owned':
                return `<p>${text('HHGearUpgradeNoneOwned')}</p>`;
            case 'all-at-cap':
            default:
                return `<p>${text('HHGearUpgradeAllAtCap')}</p>`;
        }
    }

    private static showUpgradePlan(
        targets: UpgradeTarget[],
        stock: { legendary: number; epic: number; other: number },
        theme: GearTheme | null,
        empty: NoUpgradeSummary,
    ): void {
        if (targets.length === 0) {
            EquipmentGear.showMessage(EquipmentGear.gearTitle('HHGearUpgrade'), EquipmentGear.noTargetsMessage(empty));
            return;
        }
        const t = (key: string) => EquipmentGear.gearText(key);
        const rows = targets.map(target =>
            `<tr><td>${target.slot} ${t(SLOT_KEYS[target.slot])}</td><td>${esc(target.name)}</td>`
            + `<td class="num">lvl ${target.level}</td>`
            + `<td style="color:#aaa;">${t(TIER_KEYS[target.tier])}</td></tr>`).join('');

        fillHHPopUp('HHGearPreview', EquipmentGear.gearTitle('HHGearUpgrade'), `
        <div id="HHGearPreview" style="padding:10px;max-width:720px;font-size:13px;">
            <p>${t('HHGearUpgradeIntro')} (${MYTHIC_MAX_LEVEL})</p>
            ${theme ? '' : `<p style="color:#aaa;">${t('HHGearUpgradeNoThemeNote')}</p>`}
            <table>
                <tr><th>${t('HHGearColSlot')}</th><th>${t('HHGearColItem')}</th><th>${t('HHGearColLevel')}</th>`
                + `<th>${t('HHGearColWorth')}</th></tr>
                ${rows}
            </table>
            <p><b>${t('HHGearMaterialLegendary')}:</b> ${stock.legendary.toLocaleString()},
               <b>${t('HHGearMaterialEpic')}:</b> ${stock.epic.toLocaleString()}. ${t('HHGearMythicsNeverUsed')}</p>
            <p style="color:#aaa;font-size:11px;">${t('HHGearUpgradeFootnote')}</p>
            <p id="HHGearStatus" style="color:#ffb827;"></p>
            <label class="myButton" id="HHGearUpgradeStart" style="font-size:14px;width:100%;text-align:center;">
                ${t('HHGearUpgradeStart')} (${targets.length}), ${t('HHGearStartingWith')} ${esc(targets[0].name)}
                (${t('HHGearColSlot')} ${targets[0].slot})</label>
        </div>`);

        $('#HHGearUpgradeStart').on('click', function () {
            $(this).attr('disabled', 'disabled').css('opacity', '0.5');
            const queue = targets.map(t => ({
                id: t.id_member_armor, name: t.name, slot: t.slot, startedAt: nowMs(),
            }));
            setStoredValue(HHStoredVarPrefixKey + TK.gearUpgradeQueue, JSON.stringify(queue));
            startWorkPause('gear');
            logHHAuto(`Gear: queued ${queue.length} item(s) for upgrade; going to the upgrade page.`);
            EquipmentGear.gotoUpgradePage(HERO_UPGRADE, queue[0].id);
        });
    }

    /**
     * "Level-up gear" on the team page: list the team's worn mythics below
     * level 10 and, on Start, level them one after the other.
     *
     * `girls` in team order, leader first, each with the armor the page
     * loaded with (availableGirls). The run stops for good at the first item
     * the material cannot take one level further -- a disabled Level-up after
     * Auto Select and a full scroll of the list -- because every later item
     * would find the same empty stock. The item it stops on keeps the levels
     * it got. It also stops before a level whose price would take the money
     * below the floor.
     */
    static previewGirlUpgrade(girls: { id_girl: number; name: string; armor: RawGirlArmor[] }[]): void {
        EquipmentGear.addPreviewStyles();
        const t = (key: string) => EquipmentGear.gearText(key);
        const title = EquipmentGear.gearTitle('HHGirlGearLevelUp');
        const targets = pickGirlUpgradeTargets(girls);
        logHHAuto(`Gear [Level-up gear]: ${targets.length} worn mythic(s) below level ${GIRL_GEAR_MAX_LEVEL}`
            + ` on ${girls.length} team girl(s).`);
        if (targets.length === 0) {
            EquipmentGear.showMessage(title, `<p>${t('HHGirlGearNone')}</p>`);
            return;
        }
        const nameOf = (target: GirlUpgradeTarget) => girls[target.position]?.name ?? String(target.girlId);
        const rows = targets.map(target => {
            logHHAuto(`  ${target.position + 1}. ${nameOf(target)}, slot ${target.slot}: ${target.name} at level ${target.level}`);
            return `<tr><td class="num">${target.position + 1}</td><td>${esc(nameOf(target))}</td>`
                + `<td>${target.slot} ${t(SLOT_KEYS[target.slot])}</td><td>${esc(target.name)}</td>`
                + `<td class="num">lvl ${target.level}</td></tr>`;
        }).join('');

        fillHHPopUp('HHGearPreview', title, `
        <div id="HHGearPreview" style="padding:10px;max-width:720px;font-size:13px;">
            <p>${t('HHGirlGearIntro')}</p>
            <table>
                <tr><th>#</th><th>${t('HHGirlGearColGirl')}</th><th>${t('HHGearColSlot')}</th>`
                + `<th>${t('HHGearColItem')}</th><th>${t('HHGearColLevel')}</th></tr>
                ${rows}
            </table>
            <div class="rowLine" style="display:flex;align-items:center;">
                <span class="hudSC_mix_icn"></span>
                <div style="padding:10px;" class="tooltipHH">
                    <span class="tooltipHHtext">${getTextForUI('StuffTeamMoney', 'tooltip')}</span>
                    <label for="HHGirlGearMoneyToKeep">${t('StuffTeamMoney')}</label>
                    <input id="HHGirlGearMoneyToKeep" class="maxMoneyInputField" style="width:150px;height:20px"
                        required pattern="[0-9 ]+" type="text" value="${DEFAULT_MONEY_TO_KEEP}">
                </div>
            </div>
            <p style="color:#aaa;font-size:11px;">${t('HHGirlGearFootnote')}</p>
            <label class="myButton" id="HHGirlGearStart" style="font-size:14px;width:100%;text-align:center;">
                ${t('HHGirlGearStart')} (${targets.length})</label>
        </div>`);

        $('#HHGirlGearStart').on('click', function () {
            const keep = Number(String($('#HHGirlGearMoneyToKeep').val()).replace(/\s/g, ''));
            if (!Number.isFinite(keep) || keep < 0) return;
            $(this).attr('disabled', 'disabled').css('opacity', '0.5');
            const queue: UpgradeQueueEntry[] = targets.map(target => ({
                id: target.id, name: `${nameOf(target)} / ${target.name}`, slot: target.slot,
                startedAt: nowMs(), moneyToKeep: keep,
            }));
            setStoredValue(HHStoredVarPrefixKey + GIRL_UPGRADE.queueKey, JSON.stringify(queue));
            startWorkPause('team');
            logHHAuto(`Gear: queued ${queue.length} girl item(s) for level-up, keeping ${keep} money;`
                + ' going to the upgrade page.');
            EquipmentGear.gotoUpgradePage(GIRL_UPGRADE, queue[0].id);
        });
    }

    /**
     * Go to an item's upgrade page.
     *
     * Parking the autoloop first is not optional. It issues its own
     * navigations (the market refresh alone sends you back to shop.html),
     * and a bare `location.href` assignment loses that race: the queue was
     * written, the log said "going to the upgrade page", and the browser
     * ended up back on the market with nothing done. gotoPage() sets the
     * same flag for the same reason.
     */
    private static gotoUpgradePage(profile: UpgradeProfile, id: number): void {
        const target = addNutakuSession(profile.url(id)) as string;
        setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "false");
        logHHAuto('Gear: navigating to ' + target);
        window.location.href = target;
    }

    /** Let the autoloop run again once the upgrade work is over. */
    private static releaseAutoLoop(): void {
        setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, "true");
    }

    /** Upgrade Gear ends on the market, which opens My Hero on Boosters
     *  (measured: the return after the material ran out landed there, with
     *  no click on the armor tab). The key has the market page open the
     *  armor tab, where the new stats and HH Gear are -- the same key the
     *  reload after an equip sets. Level-up gear ends on edit-team. */
    private static reopenArmorTabAfterRun(profile: UpgradeProfile): void {
        if (profile !== HERO_UPGRADE) return;
        setStoredValue(HHStoredVarPrefixKey + TK.gearReopenArmorTab, 'true');
    }

    /** The regular end: every queued item is done or skipped. The run goes
     *  back where it started under the work pause -- Level-up gear to
     *  edit-team, Upgrade Gear to the market. */
    private static finishRun(profile: UpgradeProfile, msg: string): void {
        setStoredValue(HHStoredVarPrefixKey + profile.queueKey, '[]');
        EquipmentGear.releaseAutoLoop();
        EquipmentGear.reopenArmorTabAfterRun(profile);
        workPauseReturnToZone();
        logHHAuto('Gear: upgrade run finished -- ' + msg);
    }

    /**
     * The material or the money does not cover the next level. The rest of
     * the queue goes, and the run goes back where it started, like a finished
     * one: the player left the team page to have the gear levelled and wants
     * to go on there -- Stuff Team is the next step (#1914). Going home
     * instead ended the work pause and left the player to find the way back.
     * The material is one pool for every slot (the girls' upgrade page loads
     * it with girl_equipment_list and no slot_index), so the other items in
     * the queue would not get further either.
     */
    private static stopShort(profile: UpgradeProfile, msg: string): void {
        setStoredValue(HHStoredVarPrefixKey + profile.queueKey, '[]');
        EquipmentGear.releaseAutoLoop();
        EquipmentGear.reopenArmorTabAfterRun(profile);
        workPauseReturnToZone();
        logHHAuto('Gear: upgrade run stopped -- ' + msg + ' Back to where it started.');
    }

    /**
     * A run that fails: an item that is not the one queued, an error. (Not
     * enough material or money ends in stopShort.) The queue goes,
     * and a live run -- one the work pause still stands for -- ends the pause
     * and goes home, where the pipeline takes over (#1888). Left on the
     * upgrade page, the player found the automation standing still.
     *
     * A queue found stale with no pause standing belongs to a run that ended
     * long ago; dropping it is all, the player is on a page of their choice.
     * The same with `goHome` false: the player opened another item by hand.
     */
    private static abortRun(profile: UpgradeProfile, msg: string, goHome = true): void {
        setStoredValue(HHStoredVarPrefixKey + profile.queueKey, '[]');
        EquipmentGear.releaseAutoLoop();
        if (!isWorkPauseActive()) {
            logHHAuto('Gear: upgrade run stopped -- ' + msg);
            return;
        }
        endWorkPause('an upgrade run stopped');
        if (!goHome) {
            logHHAuto('Gear: upgrade run stopped -- ' + msg);
            return;
        }
        logHHAuto('Gear: upgrade run stopped -- ' + msg + ' Going home.');
        gotoPage(ConfigHelper.getHHScriptVars('pagesIDHome'));
    }

    // --------------------------------------------------- the upgrade page

    /** The profile of the upgrade page open now, or null elsewhere. Matched
     *  on the path: /mythic-equipment-upgrade.html carries no `page`
     *  attribute, so getPage() cannot identify it. */
    private static currentUpgradeProfile(): UpgradeProfile | null {
        const path = window.location.pathname;
        if (path.indexOf(UPGRADE_PATH) !== -1) return HERO_UPGRADE;
        if (path.indexOf(GIRL_UPGRADE_PATH) !== -1) return GIRL_UPGRADE;
        return null;
    }

    /** True on either upgrade page. */
    static isUpgradePage(): boolean {
        return EquipmentGear.currentUpgradeProfile() !== null;
    }

    /** The game's own verdict on whether the picked material covers the next
     *  level. Read fresh every time: Auto Select and a scroll both change it. */
    private static levelUpEnabled(): boolean {
        const button = document.getElementById('level-up') as HTMLButtonElement | null;
        return button !== null && !button.disabled;
    }

    /** Material pieces the page has rendered so far. This is the number Auto
     *  Select works from, not the number the account owns. */
    private static countMaterialSlots(): number {
        return document.querySelectorAll('.slot[data-d]').length;
    }

    /**
     * The elements that actually scroll the material list.
     *
     * Anchored on the list and walked upwards rather than named by a fixed
     * selector: whether the overflow sits on `.items-container` itself or on
     * an ancestor is the page's business, and the window is included because
     * a list that fills the document scrolls with it.
     */
    private static materialScrollTargets(): HTMLElement[] {
        const out: HTMLElement[] = [];
        let el = document.querySelector('.items-container') as HTMLElement | null;
        while (el !== null) {
            if (el.scrollHeight > el.clientHeight + 20) {
                const overflow = getComputedStyle(el).overflowY;
                if (overflow === 'auto' || overflow === 'scroll') out.push(el);
            }
            el = el.parentElement;
        }
        return out;
    }

    /**
     * Scroll the material list until Auto Select can cover the next level, or
     * until the game stops adding to it.
     *
     * The list is paged and the game loads the next batch only in answer to a
     * scroll -- it never fills itself (confirmed on the live page; the counts
     * measured earlier were 100 slots on arrival and 299 after scrolling to
     * the end). Auto Select chooses among the rendered pieces, so everything
     * beyond the first batch is invisible to it until this has run.
     *
     * It stops at "enough", not at "everything". Scrolling the list to its
     * end regardless was the whole cost of a level: the requirement is
     * usually covered a few batches in, and the remaining passes bought
     * nothing while the player watched the page scroll. Every item in the
     * queue paid it again on its own page, which is where the minutes came
     * from. Auto Select is therefore asked again while the list grows, and
     * the first time the game lights up Level-up the scrolling ends.
     *
     * Two idle passes before stopping, not one: a batch that is still in
     * flight when the first pass is counted would otherwise end the loading
     * early, and stopping early is exactly the failure this exists to remove.
     *
     * `enough` is the game's verdict, not a count: nothing here weighs
     * material or reimplements the cost curve.
     */
    private static async loadMaterialUntilEnough(): Promise<{ count: number; enough: boolean }> {
        let count = EquipmentGear.countMaterialSlots();
        let idle = 0;
        for (let pass = 0; pass < MAX_MATERIAL_SCROLLS; pass++) {
            for (const target of EquipmentGear.materialScrollTargets()) {
                target.scrollTop = target.scrollHeight;
            }
            window.scrollTo(0, document.scrollingElement?.scrollHeight ?? 0);
            await new Promise(r => setTimeout(r, randomInterval(600, 900)));

            const now = EquipmentGear.countMaterialSlots();
            if (now === count) {
                if (++idle >= 2) return { count, enough: EquipmentGear.levelUpEnabled() };
                continue;
            }
            idle = 0;
            count = now;

            if (pass % AUTO_SELECT_EVERY === AUTO_SELECT_EVERY - 1) {
                $('#auto-select').trigger('click');
                await new Promise(r => setTimeout(r, randomInterval(700, 1200)));
                if (EquipmentGear.levelUpEnabled()) return { count, enough: true };
            }
        }
        logHHAuto(`Gear: stopped scrolling the material list at ${count} piece(s) after`
            + ` ${MAX_MATERIAL_SCROLLS} passes; it was still growing.`);
        return { count, enough: EquipmentGear.levelUpEnabled() };
    }

    /**
     * Work the queue on the upgrade page: Auto Select, then Level-up, until
     * the item is capped or the material runs out.
     *
     * Auto Select is the game's own material picker, and the Level-up button
     * only lights up once it has covered the requirement. Nothing here counts
     * material or reimplements the cost curve -- but a dark button is only
     * believed once the whole material list has been scrolled into the page,
     * because Auto Select can pick only from what is rendered.
     *
     * Does nothing at all while the queue is empty, which is the state
     * unless the player pressed the button.
     */
    static async runUpgradePage(): Promise<void> {
        const profile = EquipmentGear.currentUpgradeProfile();
        if (profile === null) return;
        const queue = getStoredJSON<UpgradeQueueEntry[]>(
            HHStoredVarPrefixKey + profile.queueKey, []);
        if (!Array.isArray(queue) || queue.length === 0) return;
        if (EquipmentGear.running) return;
        EquipmentGear.running = true;

        const finish = (msg: string) => EquipmentGear.finishRun(profile, msg);
        const abort = (msg: string, goHome = true) => EquipmentGear.abortRun(profile, msg, goHome);

        try {
            const head = queue[0];
            const onPage = profile.idOnPage();
            if (onPage !== head.id) {
                // Someone navigated by hand, or the queue is stale. Acting
                // here would spend material on an item nobody asked for.
                abort(`the page shows item ${onPage}, the queue expects ${head.id}. Stopped without spending anything.`, false);
                return;
            }

            const req = parseRequirement(document.body.innerText, profile.maxLevel);
            logHHAuto(`Gear: upgrading ${head.name} (slot ${head.slot}), level`
                + ` ${readItemToUpgrade()?.level}. Game asks ${req.toNextLevel ?? '?'}`
                + ` material for the next level, ${req.toMaxLevel ?? '?'} to reach the cap.`);

            // `item_to_upgrade.level` is a snapshot from page load and does
            // NOT move as levels are bought -- measured: it still read 1
            // after nineteen successful level-ups. Counting from the load
            // value is the only reliable level here. Over-counting a failed
            // call only makes this stop early, which is the safe direction.
            const startLevel = Number(readItemToUpgrade()?.level) || 0;
            const rest = queue.slice(1);

            // The money floor of Level-up gear. The money is read once and
            // the spending counted here, like the level: whether the game
            // refreshes Hero.currencies after each call does not matter then,
            // and counting a failed call only stops the run early.
            const keep = head.moneyToKeep;
            const moneyAtLoad = HeroHelper.getMoney();
            let spent = 0;
            const nextCost = () => Number($('#level-up').attr('cost')) || 0;

            /** Hand the queue on before the level that reaches the cap, not
             *  after: the game navigates off this page the moment an item is
             *  capped, so nothing below that click is guaranteed to run. The
             *  market page finds the next item waiting and opens it. When this
             *  was the last item there is no next page to clean up either, so
             *  the clean-up happens here too. */
            let handedOver = false;
            const handOver = (lastMsg: string) => {
                if (handedOver) return;
                handedOver = true;
                if (rest.length === 0) {
                    finish(lastMsg);
                    return;
                }
                setStoredValue(HHStoredVarPrefixKey + profile.queueKey,
                    JSON.stringify(rest.map(r => ({ ...r, startedAt: nowMs(), tries: 0 }))));
                logHHAuto(`Gear: moving on to ${rest[0].name} (slot ${rest[0].slot}).`);
            };

            let performed = 0;
            for (;;) {
                $('#auto-select').trigger('click');
                await new Promise(r => setTimeout(r, randomInterval(700, 1200)));

                if (!EquipmentGear.levelUpEnabled()) {
                    // A disabled button is not proof that the material is
                    // spent. The game renders the material list in batches and
                    // loads the next one only while it is scrolled, and Auto
                    // Select picks from what is rendered -- so an unscrolled
                    // list reads as "not enough material" for a level the
                    // stock covers. It shows up around 19 -> 20, where the
                    // requirement is largest and the first batch no longer
                    // carries it.
                    const before = EquipmentGear.countMaterialSlots();
                    const loaded = await EquipmentGear.loadMaterialUntilEnough();
                    logHHAuto(`Gear: material list ${before} -> ${loaded.count} piece(s) after`
                        + (loaded.enough
                            ? ' scrolling; Auto Select covers the next level.'
                            : ' scrolling; still not enough for the next level.'));
                }

                const cost = nextCost();
                const verdict = decideNextLevelUp({
                    currentLevel: startLevel + performed,
                    levelUpEnabled: EquipmentGear.levelUpEnabled(),
                    maxLevel: profile.maxLevel,
                    money: keep === undefined ? undefined
                        : { available: moneyAtLoad - spent, cost, keep },
                });
                if (!verdict.go) {
                    logHHAuto(`Gear: stopping on ${head.name} after ${performed} level(s) -- ${verdict.reason}.`);
                    if (!verdict.done) { EquipmentGear.stopShort(profile, verdict.reason + '.'); return; }
                    handOver('every queued item is done.');
                    break;
                }

                if (startLevel + performed + 1 >= profile.maxLevel) {
                    handOver(`${head.name} reaches level ${profile.maxLevel}`
                        + ' with the level-up going out now.');
                }
                $('#level-up').trigger('click');
                performed++;
                spent += cost;
                await new Promise(r => setTimeout(r, randomInterval(1500, 2500)));
                logHHAuto(`Gear: ${head.name} is now level ${startLevel + performed}`
                    + ` (${performed} level(s) this run).`);
            }

            if (rest.length === 0) return;
            EquipmentGear.gotoUpgradePage(profile, rest[0].id);
        } catch (err) {
            abort('error: ' + err);
        } finally {
            EquipmentGear.running = false;
        }
    }

    // ------------------------------------------------------------- execute

    /**
     * Put the planned items on, one call at a time.
     *
     * The inventory id of the item that comes off changes the moment it is
     * unequipped, so the only place a rollback id can come from is the
     * equip response itself (`unequipped_armor`). It is written to storage
     * as each swap lands.
     */
    private static async execute(plan: GearPlan): Promise<void> {
        const ajax = getHHAjax();
        if (!ajax) {
            logHHAuto('Gear: shared.general.hh_ajax disappeared, aborting -- nothing was changed.');
            $('#HHGearStatus').text(getTextForUI('HHGearAjaxMissing', 'elementText'));
            return;
        }

        const swapLog = getStoredJSON<any[]>(HHStoredVarPrefixKey + TK.gearSwapLog, []);
        let done = 0;
        for (const pick of plan.changes) {
            const item = pick.chosen!;
            $('#HHGearStatus').text(`${getTextForUI('HHGearEquippingSlot', 'elementText')} ${pick.slot} (${done + 1}/${plan.changes.length})...`);
            const data: any = await new Promise(resolve => {
                ajax({
                    action: 'market_equip_armor',
                    id_member_armor: item.id_member_armor,
                    rarity: item.rarity,
                }, resolve);
            }).catch(err => { logHHAuto('Gear: equip call failed: ' + err); return null; });

            if (!data || data.success === false) {
                logHHAuto(`Gear: slot ${pick.slot} refused by the game, stopping after ${done} swap(s).`);
                $('#HHGearStatus').text(`${getTextForUI('HHGearRefusedAtSlot', 'elementText')} ${pick.slot}.`
                    + ` ${done}/${plan.changes.length}`);
                break;
            }

            const removedId = data?.unequipped_armor?.id_member_armor ?? null;
            swapLog.push({
                ts: nowMs(),
                slot: pick.slot,
                equipped: item.id_member_armor,
                equippedName: item.name,
                // The rollback id. Only valid from this response -- it is
                // not the id the item had while it was worn.
                unequipped: removedId,
                unequippedName: pick.current?.name ?? null,
            });
            setStoredValue(HHStoredVarPrefixKey + TK.gearSwapLog, JSON.stringify(swapLog.slice(-60)));
            logHHAuto(`Gear: slot ${pick.slot} now holds ${EquipmentGear.describe(item)};`
                + ` the item that came off is back in the inventory as id ${removedId ?? 'unknown'}.`);
            done++;

            if (done < plan.changes.length) {
                await new Promise(resolve => setTimeout(resolve, randomInterval(600, 1200)));
            }
        }

        if (done === plan.changes.length) {
            // The game does not redraw the hero's stats after an equip; the
            // reload shows them, as Best gear does on the team page. The work
            // pause holds on the market through it (WorkPause.ts).
            $('#HHGearStatus').text(`${getTextForUI('HHGearDoneReload', 'elementText')} ${done}`);
            logHHAuto(`Gear: finished, ${done} slot(s) changed; reloading.`);
            setStoredValue(HHStoredVarPrefixKey + TK.gearReopenArmorTab, 'true');
            safeReload(randomInterval(1200, 1800));
        }
    }
}

/** Same markup hhButton produces, built here so this module does not have to
 *  import HHMenuHelper -- that import closes an AutoLoopPageHandlers cycle
 *  (docs/decisions/ADR-008-import-cycle-reduction.md). Shop.ts inlines its
 *  market buttons for the same reason. */
function gearButton(id: string): string {
    return `<div class="tooltipHH">`
        + `<span class="tooltipHHtext">${getTextForUI(id, "tooltip")}</span>`
        + `<label class="myButton" id="${id}">${getTextForUI(id, "elementText")}</label>`
        + `</div>`;
}

/** Tooltips carry markup now; the menu wants a one-line plain summary. */
function stripTags(value: string): string {
    return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function esc(value: string): string {
    return String(value).replace(/[&<>"]/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
}

function fmtSigned(value: number): string {
    const rounded = Math.round(value);
    return (rounded > 0 ? '+' : '') + rounded.toLocaleString();
}

function fmtSignedPct(value: number): string {
    return (value > 0 ? '+' : '') + value.toFixed(1) + 'pp';
}
