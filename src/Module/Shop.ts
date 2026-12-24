// Shop.ts -- The market page: when to visit it, what to read there, and the
// manual sell tools.
//
// Decides when the script walks to the market (isTimeToCheckShop), reads the
// merchant assortment and the player's inventory into storage for Market.ts
// and Booster.ts (updateShop), and draws the sell menu and its filters on the
// page (moduleShopActions). The buying itself lives in Market.ts.
//
// Used by: Service/AutoLoopPageHandlers.ts, Service/Pipeline.config.ts
//
import { POWER_CALC_IMAGES } from "../config/Images";
import { ConfigHelper } from "../Helper/ConfigHelper";
import { HeroHelper } from "../Helper/HeroHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getPage } from "../Helper/PageHelper";
import { getHHStoredVarDefault } from "../Helper/StorageHelper";
import { getStoredValue, getStoredJSON, setStoredValue } from "../core/storage/storage";
import { convertTimeToInt } from "../Helper/TimeHelper";
import { randomInterval } from "../core/random";
import { checkTimer, setTimer } from "../core/timers/timers";
import { gotoPage } from "../Service/PageNavigationService";
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "../game/ajax";
import { isJSON } from "../Utils/Utils";
import { safeJsonParse } from "../core/json";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { HHAuto_inputPattern } from "../config/InputPattern";
import { SK, TK } from "../config/StorageKeys";
import { Booster } from "./Booster";
import {
    armorIdFromSlotData, decideCheckShop, isSlotLocked, parseSellMaxItems, pruneLockOverrides, readSellMenuPrefs,
    ruleKeyFromCellFilter, ruleKeyFromSlotData, SellMenuPrefs, setLockOverride, setLockRules,
} from "./Shop.pure";

// Shapes of the JSON the game puts into a slot's data-d attribute. Only the
// fields this module reads are declared; the game ships more.
interface ValueStackSlotData {
    quantity: number;
    item: { value: number };
}
interface BoosterSlotData {
    quantity: number;
    item: { identifier: string; id_item?: string | number; name: string; rarity: string };
}
// The carac fields are addressed by a name built at runtime ('carac' + class),
// hence the open index signature next to the two fixed fields.
type ArmorSlotData = { id_equip: string; subtype: number } & Record<string, unknown>;

// Slot counts of the sell menu, keyed carac -> type -> rarity -> lock status.
type ItemLockCounts = Record<string, number>;
type ItemRarityCounts = Record<string, ItemLockCounts>;
type ItemTypeCounts = Record<number, ItemRarityCounts>;
type ItemCaracCounts = Record<string | number, ItemTypeCounts>;

export class Shop {

    static isTimeToCheckShop() {
        return decideCheckShop({
            updateMarket: getStoredValue(HHStoredVarPrefixKey+SK.updateMarket) === "true",
            needBoosterStatus: Booster.needBoosterStatusFromStore(),
            // Buying boosters needs the merchant assortment (storeContents),
            // which is only cached while standing on the market page. Without
            // this leg a user with only autoBuyBoosters enabled never got there
            // and Market.doShopping bailed out on its storeContents guard.
            autoBuyBoosters: getStoredValue(HHStoredVarPrefixKey+SK.autoBuyBoosters) === "true",
            // ?? not ||: an explicitly emptied filter means "buy nothing" and
            // must not silently fall back to the registered default.
            autoBuyBoostersFilter: getStoredValue(HHStoredVarPrefixKey+SK.autoBuyBoostersFilter)
                ?? getHHStoredVarDefault(HHStoredVarPrefixKey+SK.autoBuyBoostersFilter),
            paranoia: getStoredValue(HHStoredVarPrefixKey+SK.paranoia) === "true",
            paranoiaSwitchReady: checkTimer("paranoiaSwitch"),
        });
    }

    static updateShop()
    {
        if(getPage() !== ConfigHelper.getHHScriptVars("pagesIDShop"))
        {
            logHHAuto("Navigating to Market window.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDShop"));
            return true;
        }
        else {
            logHHAuto("Detected Market Screen. Fetching Assortment");
    
            var assA:Record<string, unknown>[]=[];
            var assB:Record<string, unknown>[]=[];
            var assG:Record<string, unknown>[]=[];
            var assP:Record<string, unknown>[]=[];
            $('#shops div.armor.merchant-inventory-item .slot').each(function(){if (this.dataset.d){const d=safeJsonParse<Record<string, unknown> | null>(this.dataset.d,null);if(d)assA.push(d);}});
            $('#shops div.booster.merchant-inventory-item .slot').each(function(){if (this.dataset.d){const d=safeJsonParse<Record<string, unknown> | null>(this.dataset.d,null);if(d)assB.push(d);}});
            $('#shops div.gift.merchant-inventory-item .slot').each(function(){if (this.dataset.d){const d=safeJsonParse<Record<string, unknown> | null>(this.dataset.d,null);if(d)assG.push(d);}});
            $('#shops div.potion.merchant-inventory-item .slot').each(function(){if (this.dataset.d){const d=safeJsonParse<Record<string, unknown> | null>(this.dataset.d,null);if(d)assP.push(d);}});
    
            var HaveAff=0;
            var HaveExp=0;
            var HaveBooster: Record<string, number>={};
            $('#shops div.gift.player-inventory-content .slot').each(function(){if (this.dataset.d) { const d=safeJsonParse<ValueStackSlotData | null>(this.dataset.d,null); if(d)HaveAff+=d.quantity*d.item.value;}});
            $('#shops div.potion.player-inventory-content .slot').each(function(){if (this.dataset.d) { const d=safeJsonParse<ValueStackSlotData | null>(this.dataset.d,null); if(d)HaveExp+=d.quantity*d.item.value;}});
    
            var BoosterIdMap: Record<string, { id_item: string; identifier: string; name: string; rarity: string }>={};
            $('#shops div.booster.player-inventory-content .slot').each(function(){ if (this.dataset.d) { const d=safeJsonParse<BoosterSlotData | null>(this.dataset.d,null); if(d){ HaveBooster[d.item.identifier] = d.quantity; if(d.item.id_item) BoosterIdMap[d.item.identifier] = { id_item: String(d.item.id_item), identifier: d.item.identifier, name: d.item.name, rarity: d.item.rarity };}}});
    
            setStoredValue(HHStoredVarPrefixKey+TK.haveAff, HaveAff);
            setStoredValue(HHStoredVarPrefixKey+TK.haveExp, HaveExp);
            setStoredValue(HHStoredVarPrefixKey+TK.haveBooster, JSON.stringify(HaveBooster));
            setStoredValue(HHStoredVarPrefixKey+TK.boosterIdMap, JSON.stringify(BoosterIdMap));

            logHHAuto('counted '+getStoredValue(HHStoredVarPrefixKey+TK.haveAff)+' Aff, '+getStoredValue(HHStoredVarPrefixKey+TK.haveExp)+' Exp, Booster: ' + JSON.stringify(HaveBooster));
            // Debug: log each booster found in player inventory with id_item and quantity
            for (const [identifier, data] of Object.entries(BoosterIdMap)) {
                const qty = HaveBooster[identifier] || 0;
                logHHAuto(`  Booster inventory: ${data.name} [${identifier}] id_item=${data.id_item} rarity=${data.rarity} qty=${qty}`);
            }
    
            setStoredValue(HHStoredVarPrefixKey+TK.storeContents, JSON.stringify([assA,assB,assG,assP]));
            setStoredValue(HHStoredVarPrefixKey+TK.charLevel, HeroHelper.getLevel());
    
            let nshop;
            const shopFrozenTimer = $('.shop div.shop_count span[rel="expires"]').first().text();
            if (shopFrozenTimer.length > 0)
            {
                nshop = convertTimeToInt(shopFrozenTimer);
            }
            let shopTimer=60;
            if(nshop !== undefined && nshop !== 0)
            {
                shopTimer=Number(nshop)+1;
            }
            setTimer('nextShopTime',shopTimer + randomInterval(60,180));
            if (isJSON(getStoredValue(HHStoredVarPrefixKey+TK.LastPageCalled))
                && getPage() === getStoredJSON(HHStoredVarPrefixKey+TK.LastPageCalled, {page:''}).page)
            {
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
                logHHAuto("Go to Home after Shopping");
            }
        }
        return false;
    }

    /**
     * Build a jQuery selector for armor inventory slots matching the given
     * carac/type/rarity/lock filter. A pure string builder, so it can be
     * unit-tested. "*" means
     * "any" for carac/type/rarity; inLockedValue true/"locked" selects locked
     * slots, anything else selects unlocked.
     *
     * `name_add` and `subtype` are numbers in data-d and are always followed
     * by a comma (measured 2026-09-11 on all 65 armour slots of an
     * inventory). Quoting them, as this did before, matched nothing; leaving
     * the comma off lets "name_add":1 match 10 to 16 as well.
     */
    private static buildSlotFilter(inCaracsValue: string, inTypeValue: string, inRarityValue: string, inLockedValue: string | boolean): string
    {
        let filter='#player-inventory.armor .slot:not(.empty)';
        if (inCaracsValue === "mythic")
        {
            // The mythic row of the table is not a stat: mythics are counted
            // there by their rarity, so they are selected by it as well.
            filter+='[data-d*=\'"rarity":"mythic"\']';
        }
        else if (inCaracsValue !== "*" )
        {
            filter+='[data-d*=\'"name_add":'+inCaracsValue+',\']';
        }
        if (inTypeValue !== "*" )
        {
            filter+='[data-d*=\'"subtype":'+inTypeValue+',\']';
        }
        if (inRarityValue !== "*" )
        {
            filter+='[data-d*=\'"rarity":"'+inRarityValue+'"\']';
        }
        if (inLockedValue === "locked" || inLockedValue === true)
        {
            filter+='[menuSellLocked]';
        }
        else
        {
            filter+=':not([menuSellLocked])';
        }
        return filter;
    }

    /**
     * Build a jQuery selector for the sell-menu table cells matching the given
     * carac/type/rarity filter. A pure string builder, so it can be
     * unit-tested. "*" means "any".
     */
    private static buildCellsFilter(inCaracsValue: string, inTypeValue: string, inRarityValue: string): string
    {
        let filter='table.tItems [menuSellFilter*="';
        if (inCaracsValue !== "*" )
        {
            filter+='c:'+inCaracsValue+';';
        }
        if (inTypeValue !== "*" )
        {
            filter+='t:'+inTypeValue+';';
        }
        if (inRarityValue !== "*" )
        {
            filter+='r:'+inRarityValue;
        }
        filter+='"]';
        return filter;
    }

    /**
     * Items the amount to load is compared with. The market sends every
     * mythic item with the page (hundreds on an old account) and pages only
     * the others, 100 at a time; mythics are never sold here, so counting
     * them would end the loading before it starts. Locked items count: the
     * amount is the size of the inventory to load, not what is left to sell.
     */
    static countLoadedItems(): number
    {
        return $('#player-inventory.armor .slot:not(.empty):not(.mythic)').length;
    }

    /**
     * Whether the market loads the next page when its list is scrolled down.
     * The game's shop.js registers that handler after it has built its bulk
     * sell buttons, and throws there when the button text is missing in the
     * player's language (Hentai Heroes in French): the page then has no
     * handler at all. True when it cannot be told, so that no page is
     * requested twice.
     */
    static marketLoadsOnScroll(): boolean
    {
        const list = document.querySelector('#player-inventory.armor');
        const gameJQuery = (unsafeWindow as unknown as { jQuery?: { _data?: (el: Element, name: string) => { scroll?: unknown[] } | undefined } }).jQuery;
        if (!list || typeof gameJQuery?._data !== 'function') return true;
        return (gameJQuery._data(list, 'events')?.scroll?.length ?? 0) > 0;
    }

    /** The id the next inventory page is asked with: the last item of the current one. */
    static lastArmorId(items: unknown): string | null
    {
        const last = Array.isArray(items) ? items[items.length - 1] as { id_member_armor?: string | number } | undefined : undefined;
        return last?.id_member_armor ? String(last.id_member_armor) : null;
    }

    /**
     * Load one inventory page the way the game's own scroll handler does:
     * same request, same slot markup, both lists of the page.
     */
    static requestArmorPage(cursor: string, onPage: (nextCursor: string) => void): void
    {
        const ajax = getHHAjax();
        const gameShop = (unsafeWindow as unknown as { shop?: { MarketSlots?: new () => { buildItemHtml(item: unknown): string } } }).shop;
        if (!ajax || !gameShop?.MarketSlots)
        {
            logHHAuto('The market offers no way to load the next items.');
            return;
        }
        const slots = new gameShop.MarketSlots();
        ajax({ action: 'market_get_armor', id_member_armor: cursor }, (data: { items?: unknown[] }) => {
            const next = Shop.lastArmorId(data?.items);
            if (next === null) return;
            const items = data.items as unknown[];
            const html = items.map(item => slots.buildItemHtml(item)).join('');
            const lists = $('#player-inventory-armor, #player-inventory.armor');
            lists.find('.empty').remove();
            lists.append(html);
            unsafeWindow.player_inventory?.armor?.push(...items);
            onPage(next);
        });
    }

    static moduleShopActions()
    {
        const itemsQuery = '#player-inventory.armor .slot:not(.empty):not([menuSellLocked]):not(.mythic)';
        const armorSlots = '#player-inventory.armor .slot:not(.empty)';
        const loadPrefs = (): SellMenuPrefs => readSellMenuPrefs(getStoredJSON(HHStoredVarPrefixKey+TK.menuSellPrefs, {}));
        const savePrefs = (prefs: SellMenuPrefs) => setStoredValue(HHStoredVarPrefixKey+TK.menuSellPrefs, JSON.stringify(prefs));
        appendMenuSell();

        function setSlotLock(slot: HTMLElement, lock: boolean)
        {
            const isLocked = slot.hasAttribute("menuSellLocked");
            if (lock && !isLocked)
            {
                slot.setAttribute("menuSellLocked", "");
                $(slot).prepend('<img class="menuSellLocked" style="position:absolute;width:32px;height:32px" src="' + POWER_CALC_IMAGES.minus + '">');
            }
            else if (!lock && isLocked)
            {
                slot.removeAttribute("menuSellLocked");
                slot.querySelector("img.menuSellLocked")?.remove();
            }
        }

        /**
         * Lock every loaded slot the stored rules and exceptions lock, and
         * unlock the others. Runs whenever slots may have appeared: on the
         * page, after each inventory page the market loads, after a change.
         */
        function applyStoredLocks()
        {
            const prefs = loadPrefs();
            $(armorSlots).each(function(){
                const d = this.getAttribute('data-d') || '';
                setSlotLock(this, isSlotLocked(prefs, ruleKeyFromSlotData(d), armorIdFromSlotData(d)));
            });
        }

        /** The data cells a table cell, row or column header covers, as rule keys. */
        function coveredRuleKeys(c: string, t: string, r: string): string[]
        {
            const keys: string[] = [];
            $(Shop.buildCellsFilter(c,t,r)).filter('td.tItemsTdItems').each(function(){
                const key = ruleKeyFromCellFilter(this.getAttribute("menuSellFilter") || '');
                if (key !== null) keys.push(key);
            });
            return keys;
        }
    
        /**
         * @return "potion" / "gift" / player-stats / armor / booster / null
         */
        function getShopType()
        {
            const shopSelected = $('section #shops #tabs-switcher .market-menu-switch-tab.active');
            if (shopSelected.length > 0)
            {
                return shopSelected.attr("type");
            }
            else
            {
                return null;
            }
        }
    
        function menuSellListItems()
        {
            if ($('#menuSellList>.tItems').length === 0)
            {
                GM_addStyle('.tItems {border-collapse: collapse;} '
                            +'.tItems td,th {border: 1px solid #1B4F72;} '
                            +'.tItemsColGroup {border: 3px solid #1B4F72;} '
                            +'.tItemsTh1 {background-color: #2874A6;color: #fff;} '
                            +'.tItemsTh2 {background-color: #3498DB;color: #fff;} '
                            +'.tItemsTBody tr:nth-child(odd) {background-color: #85C1E9;} '
                            +'.tItemsTBody tr:nth-child(even) {background-color: #D6EAF8;} '
                            +'.tItemsTdItems[itemsLockStatus="allLocked"] {color: #FF0000} '
                            +'.tItemsTdItems[itemsLockStatus="noneLocked"] {color: #1B4F72}'
                            +'.tItemsTdItems[itemsLockStatus="someLocked"] {color: #FFA500}');
            }
    
            const itemsCaracsNb=16;
            const itemsCaracs:(number | string)[]=[];
            for (let i=1;i<itemsCaracsNb+1;i++)
            {
                itemsCaracs.push(i);
            }
            itemsCaracs.push('mythic'); // Needed for mythic equipement, can't use generic method for them
    
            const itemsRarity=["common", "rare", "epic", "legendary", "mythic"];
            const itemsLockedStatus=["not_locked","locked"];
    
            const itemsTypeNb=6;
            const itemsType:number[]=[];
            for (let i=1;i<itemsTypeNb+1;i++)
            {
                itemsType.push(i);
            }
    
            const itemsList: ItemCaracCounts = {};
            for (const c of itemsCaracs)
            {
                let filteredCarac;
                if(c === 'mythic') {
                    filteredCarac = $('#player-inventory.armor .slot:not(.empty)[data-d*=\'"rarity":"mythic"\']');
                } else {
                    // The comma closes the number: without it carac 1 also counted 10 to 16.
                    filteredCarac = $('#player-inventory.armor .slot:not(.empty)[data-d*=\'"name_add":'+c+',\']');
                }

                itemsList[c] = {};
                for (const t of itemsType)
                {
                    const filteredType = filteredCarac.filter('[data-d*=\'"subtype":'+t+',\']');
                    itemsList[c][t] = {};
                    for (const r of itemsRarity)
                    {
                        const filteredRarity = filteredType.filter('[data-d*=\'"rarity":"'+r+'"\']');
                        itemsList[c][t][r] = {};
                        for (const l of itemsLockedStatus)
                        {
                            const filteredStatus = filteredRarity.filter(l==="locked"?'[menuSellLocked]':':not([menuSellLocked])');
                            itemsList[c][t][r][l]=filteredStatus.length;
                        }
                    }
                }
            }
    
            const prefs = loadPrefs();
            let itemsListMenu = '<table class="tItems">'
            +' <colgroup class="tItemsColGroup">'
            +'  <col class="tItemsColRarity">'
            +' </colgroup>'
            +' <colgroup class="tItemsColGroup">'
            +'  <col class="tItemsColRarity" span="6">'
            +' </colgroup>'
            +' <colgroup class="tItemsColGroup">'
            +'  <col class="tItemsColRarity" span="6">'
            +' </colgroup>'
            +' <colgroup class="tItemsColGroup">'
            +'  <col class="tItemsColRarity" span="6">'
            +' </colgroup>'
            +' <colgroup class="tItemsColGroup">'
            +'  <col class="tItemsColRarity" span="6">'
            +' </colgroup>'
            +' <colgroup class="tItemsColGroup">'
            +'  <col class="tItemsColRarity" span="6">'
            +' </colgroup>'
            +' <thead class="tItemsTHead">'
            +'  <tr>'
            +'   <th class="tItemsTh1">'+getTextForUI("Rarity","elementText")+'</th>'
            +'   <th class="tItemsTh1" menuSellFilter="c:*;t:*;r:'+itemsRarity[0]+'" colspan="6">'+getTextForUI("RarityCommon","elementText")+'</th>'
            +'   <th class="tItemsTh1" menuSellFilter="c:*;t:*;r:'+itemsRarity[1]+'" colspan="6">'+getTextForUI("RarityRare","elementText")+'</th>'
            +'   <th class="tItemsTh1" menuSellFilter="c:*;t:*;r:'+itemsRarity[2]+'" colspan="6">'+getTextForUI("RarityEpic","elementText")+'</th>'
            +'   <th class="tItemsTh1" menuSellFilter="c:*;t:*;r:'+itemsRarity[3]+'" colspan="6">'+getTextForUI("RarityLegendary","elementText")+'</th>'
            +'   <th class="tItemsTh1" menuSellFilter="c:*;t:*;r:'+itemsRarity[4]+'" colspan="6">'+getTextForUI("RarityMythic","elementText")+'</th>'
            +'  </tr>'
            +'  <tr>'
            +'   <th class="tItemsTh2">'+getTextForUI("equipementCaracs","elementText")+'/'+getTextForUI("equipementType","elementText")+'</th>';
    
            for (const r of itemsRarity)
            {
                itemsListMenu+='   <th class="tItemsTh2" menuSellFilter="c:*;t:'+itemsType[0]+';r:'+r+'">'+getTextForUI("equipementHead","elementText")+'</th>'
                    +'   <th class="tItemsTh2" menuSellFilter="c:*;t:'+itemsType[1]+';r:'+r+'">'+getTextForUI("equipementBody","elementText")+'</th>'
                    +'   <th class="tItemsTh2" menuSellFilter="c:*;t:'+itemsType[2]+';r:'+r+'">'+getTextForUI("equipementLegs","elementText")+'</th>'
                    +'   <th class="tItemsTh2" menuSellFilter="c:*;t:'+itemsType[3]+';r:'+r+'">'+getTextForUI("equipementFlag","elementText")+'</th>'
                    +'   <th class="tItemsTh2" menuSellFilter="c:*;t:'+itemsType[4]+';r:'+r+'">'+getTextForUI("equipementPet","elementText")+'</th>'
                    +'   <th class="tItemsTh2" menuSellFilter="c:*;t:'+itemsType[5]+';r:'+r+'">'+getTextForUI("equipementWeapon","elementText")+'</th>';
            }
    
            itemsListMenu+='  </tr>'
                +' </thead>'
                +' <tbody class="tItemsTBody">';
    
            for (const c of itemsCaracs)
            {
                if(c === 'mythic') {
                    itemsListMenu +='  <tr>'
                        +'   <td class="type" menuSellFilter="c:'+c+';t:*;r:*">'+getTextForUI("RarityMythic","elementText")+'</td>';
                } else {
                    const ext= (c === 16)?"svg":"png";
                    itemsListMenu +='  <tr>'
                        +'   <td class="type" menuSellFilter="c:'+c+';t:*;r:*"><img style="height:20px;width:20px" src="'+ConfigHelper.getHHScriptVars("baseImgPath")+'/pictures/misc/items_icons/'+c+'.'+ext+'"></td>';
                }
    
                for (const r of itemsRarity)
                {
                    for (const t of itemsType)
                    {
                        const allItems = itemsList[c][t][r];
                        const total = allItems[itemsLockedStatus[0]]+allItems[itemsLockedStatus[1]];
                        let displayNb = allItems[itemsLockedStatus[0]]+'/'+total;
                        let itemsLockStatus;
                        if (total === 0)
                        {
                            // Nothing to count: the stored rule says what the cell is.
                            displayNb = "";
                            itemsLockStatus = prefs.lockRules.includes(c+';'+t+';'+r) ? "allLocked" : "noneLocked";
                        }
                        else if (allItems[itemsLockedStatus[1]] === 0)
                        {
                            //no lock
                            itemsLockStatus="noneLocked";
                        }
                        else if (allItems[itemsLockedStatus[1]] === total)
                        {
                            //all locked
                            itemsLockStatus="allLocked";
                        }
                        else
                        {
                            itemsLockStatus="someLocked";
                        }
    
                        itemsListMenu +='   <td class="tItemsTdItems" itemsLockStatus="'+itemsLockStatus+'" menuSellFilter="c:'+c+';t:'+t+';r:'+r+'"'+'>'+displayNb+'</td>';
                    }
                }
    
                itemsListMenu +='  </tr>';
            }
    
    
    
            itemsListMenu +=' </tbody>'
                +'</table>';
            $("#menuSellList").html(itemsListMenu);

            const splitFilter = (el: Element) => {
                const f = (el.getAttribute("menuSellFilter") || '').split(";");
                return { c: f[0].split(":")[1], t: f[1].split(":")[1], r: f[2].split(":")[1] };
            };
            // A row or column header is locked when every cell it covers is.
            $('table.tItems [menuSellFilter]:not(td.tItemsTdItems)').each(function(){
                const { c, t, r } = splitFilter(this);
                const keys = coveredRuleKeys(c, t, r);
                const allLocked = keys.length > 0 && keys.every(k => prefs.lockRules.includes(k));
                this.setAttribute("itemsLockStatus", allLocked ? "allLocked" : "noneLocked");
            });

            $('table.tItems [menuSellFilter] ').each(function(){
                this.addEventListener("click", function(){
                    const { c, t, r } = splitFilter(this);
                    const toLock = !(this.getAttribute("itemsLockStatus") === "allLocked");
                    const keys = coveredRuleKeys(c, t, r);
                    const next = loadPrefs();
                    next.lockRules = setLockRules(next.lockRules, keys, toLock);
                    // A click on a cell decides for every item in it, the
                    // exceptions of its loaded items included.
                    $(armorSlots).each(function(){
                        const d = this.getAttribute('data-d') || '';
                        const key = ruleKeyFromSlotData(d);
                        const id = armorIdFromSlotData(d);
                        if (key !== null && id !== null && keys.includes(key)) delete next.lockOverrides[id];
                    });
                    savePrefs(next);
                    applyStoredLocks();
                    menuSellListItems();
                    (<HTMLElement>document.getElementById("menuSellCurrentCount")).innerHTML = $(itemsQuery).length+'';
                });
            });
        }
    
        let menuSellStop = false;
        var allLoaded = false;
        let menuSellMaxItems = Number.POSITIVE_INFINITY;
        // Answers to market_get_armor so far, and whether the last request
        // for a page got none (see fetchAllArmorItems).
        let armorPagesAnswered = 0;
        let loadStalled = false;
        let loadRun = 0;
        let fetchStarted = false;
        // Only used when the market does not load on scroll itself.
        let armorCursor = Shop.lastArmorId(unsafeWindow.player_inventory?.armor);
        //ugly hack
        const loadingAnimationStart = unsafeWindow.shared?.animations?.loadingAnimation?.start;
        const loadingAnimationStop = unsafeWindow.shared?.animations?.loadingAnimation?.stop;
        function appendMenuSell()
        {
            const menuID = "SellDialog"
            if (getShopType() !== "armor")
            {
                if (document.getElementById(menuID) !== null)
                {
                    try
                    {
                        $(document).off('ajaxComplete',checkAjaxComplete);
                        for (const menu of ["menuSell", "menuSellLock", "menuSellMaskLocked"])
                        {
                            const GMMenuID = GM_registerMenuCommand(getTextForUI(menu,"elementText"), function(){});
                            $("#"+menu).remove();
                            GM_unregisterMenuCommand(GMMenuID);
                        }
                        $("#"+menuID).remove();
                    }
                    catch(e)
                    {
                        logHHAuto("Catched error : Couldn't remove "+menuID+" menu : "+e);
                    }
                }
                return;
            }
            else if (document.getElementById(menuID) !== null)
            {
                applyStoredLocks();
                (<HTMLElement>document.getElementById("menuSellCurrentCount")).innerHTML = $(itemsQuery).length+'';
                return;
            }
    
            GM_addStyle(
                '#SellDialog .close {   position: absolute;   top: 0;   right: 30px;   transition: all 200ms;   font-size: 50px;   font-weight: bold;   text-decoration: none;   color: #333; } '
            + '#SellDialog .close:hover {   color: #06D85F; }'
            + '#SellDialog p { font-size: 15px; }'
            + '#SellDialog p.intro { margin: 0; }'
            + '#SellDialog .myButton { font-size: 12px; min-width: 100px; text-align: center; }'
            + '#SellDialog td.type { text-align: center; }'
            );
    
            var menuSellLock = '<div style="position: absolute;right: 220px;top: 70px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSellLock","tooltip")+'</span><label style="width:70px" class="myButton" id="menuSellLock">'+getTextForUI("menuSellLock","elementText")+'</label></div>'
            var menuSellMaskLocked = '<div style="position: absolute;right: 140px;top: 70px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSellMaskLocked","tooltip")+'</span><label style="width:70px" class="myButton" id="menuSellMaskLocked">'+getTextForUI("menuSellMaskLocked","elementText")+'</label></div>'
            var menuSell = '<div style="position: absolute;right: 300px;top: 70px" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSell","tooltip")+'</span><label style="width:70px" class="myButton" id="menuSell">'+getTextForUI("menuSell","elementText")+'</label></div>'
            + '<dialog style="overflow-y:auto;max-width:95%;max-height:95%;"id="SellDialog"><a class="close" id="SellDialogClose">&times;</a><form stylemethod="dialog">'
            +  '<div style="padding:0 10px; display:flex;flex-direction:column;">'
            +   '<p class="intro">'+getTextForUI("menuSellText","elementText")+'</p>'
            +   '<div class="HHMenuRow">'
            +    '<p>'+getTextForUI("menuSellCurrentCount","elementText")+'</p>'
            +    '<p id="menuSellCurrentCount">0</p>'
            +   '</div>'
            +   '<div class="HHMenuRow" id="menuSellLoadRow" style="align-items:center;">'
            +    '<p id="menuSellMaxLabel">'+getTextForUI("menuSellMaxItems","elementText")+'</p>'
            +    '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSellMaxItems","tooltip")+'</span><input id="menuSellMaxItems" style="width:8em;height:20px" required pattern="'+HHAuto_inputPattern.menuSellMaxItems+'" type="text" value="all"></div>'
            +    '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSellLoad","tooltip")+'</span><label class="myButton" id="menuSellLoad">'+getTextForUI("menuSellLoad","elementText")+'</label></div>'
            +   '</div>'
            + '<div id="menuSellStop" style="display:none"><label style="width:80px" class="myButton" id="menuSellStopButton">'+getTextForUI("OptionStop","elementText")+'</label></div>'
            +   '<div id="menuSellHide" style="display:none">'
            +    '<p id="menuSellList" style="margin:0;"></p>'
            +    '<div class="HHMenuRow">'
            +     '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSellButton","tooltip")+'</span><label class="myButton" id="menuSellButton">'+getTextForUI("menuSellButton","elementText")+'</label></div>'
            +     '<div style="padding:10px;" class="tooltipHH"><span class="tooltipHHtext">'+getTextForUI("menuSellNumber","tooltip")+'</span><input id="menuSellNumber" style="width:80%;height:20px" required pattern="'+HHAuto_inputPattern.menuSellNumber+'" type="text" value="0"></div>'
            +    '</div>'
            +   '</div>'
            +   '<div id="menuSoldHide" style="display:none">'
            +    '<div class="HHMenuRow">'
            +     '<p>'+getTextForUI("menuSoldText","elementText")+'</p>'
            +     '<p id="menuSoldCurrentCount">0</p>'
            +    '</div>'
            +    '<p id="menuSoldMessage">0</p>'
            +   '</div>'
            +  '</div>'
            + '<menu> <label style="margin-left:800px" class="myButton" id="menuSellCancel">'+getTextForUI("OptionCancel","elementText")+'</label></menu></form></dialog>'
    
            initMenuSell();
            initMenuSellLock();
            initMenuSellMaskLocked();
            applyStoredLocks();
            GM_registerMenuCommand(getTextForUI("menuSell","elementText"), displayMenuSell);
            GM_registerMenuCommand(getTextForUI("menuSellLock","elementText"), launchMenuSellLock);
            GM_registerMenuCommand(getTextForUI("menuSellMaskLocked","elementText"), launchMenuSellMaskLocked);
            $(document).on('ajaxComplete',checkAjaxComplete);
    
            function initMenuSell()
            {
                $('#player-inventory.armor').append(menuSell);
    
                const closeSellDialog = function(){
                    const SellDialog = <HTMLDialogElement>document.getElementById("SellDialog");
                    if (typeof SellDialog.showModal !== "function")
                    {
                        alert("The <dialog> API is not supported by this browser");
                        return;
                    }
                    $('#player-inventory.armor .slot:not(.empty)[canBeSold]').removeAttr('canBeSold');
                    SellDialog.close();
                }
    
                $("#menuSell").on("click", displayMenuSell);
                $("#menuSellCancel").on("click", closeSellDialog);
                $("#SellDialogClose").on("click", closeSellDialog);
                $("#menuSellStop").on("click", function(){
                    this.style.display = "none";
                    menuSellStop = true;
                });
    
                $("#menuSellLoad").on("click", startLoading);
                $("#menuSellMaxItems").on("keydown", function(e){
                    if (e.key === "Enter") { e.preventDefault(); startLoading(); }
                });
                $("#menuSellNumber").on("keydown", function(e){
                    if (e.key === "Enter") e.preventDefault();
                });
                $("#menuSellNumber").on("change", function(){
                    const n = Number((<HTMLInputElement>this).value);
                    if (Number.isInteger(n) && n >= 0) { const prefs = loadPrefs(); prefs.sellNumber = n; savePrefs(prefs); }
                });

                $("#menuSellButton").on("click", function(){
                    const n = Number((<HTMLInputElement>document.getElementById("menuSellNumber")).value);
                    if (Number.isInteger(n) && n >= 0) { const prefs = loadPrefs(); prefs.sellNumber = n; savePrefs(prefs); }
                    if (n > 0)
                    {
                        logHHAuto("Starting selling "+Number((<HTMLInputElement>document.getElementById("menuSellNumber")).value)+" items.");
                        sellArmorItems();
                    }
                });
            }
            function displayMenuSell()
            {
                const SellDialog = <HTMLDialogElement>document.getElementById("SellDialog");
                if (typeof SellDialog.showModal !== "function")
                {
                    alert("The <dialog> API is not supported by this browser");
                    logHHAuto("The <dialog> API is not supported by this browser");
                    return;
                }
                // The presets of the last visit; the player can still change
                // both before loading and before selling.
                const prefs = loadPrefs();
                (<HTMLInputElement>document.getElementById("menuSellMaxItems")).value = prefs.maxItems;
                (<HTMLInputElement>document.getElementById("menuSellNumber")).value = prefs.sellNumber+'';
                applyStoredLocks();
                (<HTMLElement>document.getElementById("menuSellCurrentCount")).innerHTML = $(itemsQuery).length+'';
                if ($('#menuSellList>.tItems').length === 0)
                {
                    menuSellListItems();
                }
                $("#menuSellHide").css("display","block");
                SellDialog.showModal();
                $("#menuSellHide").css("display","none");
                $("#menuSoldHide").css("display","none");
                (<HTMLInputElement>document.getElementById("menuSellMaxItems")).focus();
            }

            function startLoading()
            {
                const field = <HTMLInputElement>document.getElementById("menuSellMaxItems");
                const max = parseSellMaxItems(field.value);
                if (max === null || fetchStarted)
                {
                    field.focus();
                    return;
                }
                const prefs = loadPrefs();
                prefs.maxItems = field.value.trim();
                savePrefs(prefs);
                menuSellMaxItems = max;
                logHHAuto(`Going to load ${menuSellMaxItems} items`);
                $("#menuSellStop").css("display","block");
                $("#menuSellHide").css("display","none");

                menuSellStop = false;
                loadStalled = false;
                loadRun++;
                fetchStarted = true;
                unsafeWindow.shared!.animations!.loadingAnimation!.start = function () { };
                unsafeWindow.shared!.animations!.loadingAnimation!.stop = function () { };
                fetchAllArmorItems();
            }
    
            function initMenuSellMaskLocked()
            {
                $('#player-inventory.armor').append(menuSellMaskLocked);
                $("#menuSellMaskLocked").on("click", launchMenuSellMaskLocked);
            }
            function launchMenuSellMaskLocked()
            {
                $("#player-inventory.armor .slot[menuSellLocked]").each(function(){
                    $(this).parent().toggle();
                });
            }
    
            function initMenuSellLock()
            {
                $('#player-inventory.armor').append(menuSellLock);
                $("#menuSellLock").on("click", launchMenuSellLock);
            }
            function launchMenuSellLock()
            {
                const filterText = "#player-inventory.armor .slot.selected";
                if ($(filterText).length >0)
                {
                    const toLock=$(filterText)[0].getAttribute("menuSellLocked") === null;
                    const prefs = loadPrefs();
                    $(filterText).each(function(){
                        const d = this.getAttribute('data-d') || '';
                        const id = armorIdFromSlotData(d);
                        if (id !== null) prefs.lockOverrides = setLockOverride(prefs, ruleKeyFromSlotData(d), id, toLock);
                        setSlotLock(this, toLock);
                    });
                    savePrefs(prefs);
                }
            }
        }
    
        function checkAjaxComplete(event: JQuery.TriggeredEvent, request: JQuery.jqXHR, settings: JQuery.AjaxSettings){
            const sentData = typeof settings.data === 'string' ? settings.data : '';
            const match = sentData.match(/action=market_get_armor&id_member_armor=(\d+)/);
            if (match === null) return;
            allLoaded = request.responseJSON.items.length === 0 && request.responseJSON.success; // No more to load
            armorPagesAnswered++;
            applyStoredLocks();
            if (fetchStarted)
            {
                setTimeout(fetchAllArmorItems, randomInterval(800,1600));
            }
        }
    
        function fetchAllArmorItems()
        {
          try {
            const oldCount = Shop.countLoadedItems();
            $("#menuSellCurrentCount").html($(itemsQuery).length +'');
            if (allLoaded) {
                logHHAuto(`No more items to load, currently: ${oldCount}/${menuSellMaxItems}`);
            }else if (loadStalled) {
                logHHAuto(`The market loaded no more items, currently: ${oldCount}/${menuSellMaxItems}`);
            }else{
                logHHAuto(`Loading items, currently: ${oldCount}/${menuSellMaxItems}`);
            }
            const scroll = $("#player-inventory.armor")[0];
            const SellDialog = <HTMLDialogElement>document.getElementById("SellDialog");
            if (menuSellStop || allLoaded || loadStalled || oldCount >= menuSellMaxItems || !SellDialog.open)
            {
                $("#menuSellStop").css("display","none");
                unsafeWindow.shared!.animations!.loadingAnimation!.start = loadingAnimationStart as () => void;
                unsafeWindow.shared!.animations!.loadingAnimation!.stop = loadingAnimationStop as () => void;
                fetchStarted = false;
                scroll.scrollTop = 0;
                if (allLoaded)
                {
                    // The whole inventory is on the page: exceptions of sold
                    // items can go.
                    const prefs = loadPrefs();
                    const ids: string[] = [];
                    $(armorSlots).each(function(){ const id = armorIdFromSlotData(this.getAttribute('data-d') || ''); if (id !== null) ids.push(id); });
                    const pruned = pruneLockOverrides(prefs.lockOverrides, ids);
                    if (Object.keys(pruned).length !== Object.keys(prefs.lockOverrides).length)
                    {
                        prefs.lockOverrides = pruned;
                        savePrefs(prefs);
                    }
                }
                if (SellDialog.open)
                {
                    $("#menuSellHide").css("display","block");
                    menuSellListItems();
                }
                else
                {
                    logHHAuto('Sell Dialog closed, stopping');
                }
                return;
            }
            // The market loads the next page from its own scroll handler,
            // and only when the list is scrolled to the bottom. Setting
            // scrollTop fires that event only when the value changes: a list
            // too short to scroll -- few items left after a sale, or the
            // locked ones masked -- or one already at the bottom gets no
            // event, and loading stopped there. Then the event is sent here;
            // when scrollTop does change, the browser sends it, and sending it
            // as well would load the same page twice.
            const bottom = scroll.scrollHeight-scroll.offsetHeight;
            if (!Shop.marketLoadsOnScroll())
            {
                if (armorCursor !== null) Shop.requestArmorPage(armorCursor, next => { armorCursor = next; });
            }
            else if (Math.round(scroll.scrollTop) === Math.round(bottom))
            {
                $(scroll).trigger('scroll');
            }
            else
            {
                scroll.scrollTop = bottom;
            }
            // No answer from the market at all: end the loading with what is
            // on the page instead of waiting with the Stop button forever.
            const answeredBefore = armorPagesAnswered;
            const run = loadRun;
            setTimeout(function(){
                if (fetchStarted && run === loadRun && armorPagesAnswered === answeredBefore)
                {
                    loadStalled = true;
                    fetchAllArmorItems();
                }
            }, 8000);
          } catch (err) {
                logHHAuto('Error during armor item fetch, restoring animations: ' + err);
                unsafeWindow.shared!.animations!.loadingAnimation!.start = loadingAnimationStart as () => void;
                unsafeWindow.shared!.animations!.loadingAnimation!.stop = loadingAnimationStop as () => void;
                fetchStarted = false;
                $("#menuSellStop").css("display","none");
          }
        }

        function sellArmorEnded() {
            $("#menuSellHide").css("display","block");
            // Re-enable autoLoop. The next tick is triggered by the
            // existing setTimeout-recursion at the bottom of autoLoop()
            // itself (it re-schedules as long as the autoLoop storage
            // flag is "true"). A direct setTimeout(autoLoop) here would
            // require a top-level import of Service/AutoLoop, which makes
            // Shop.ts part of a Module -> Service -> Module import cycle
            // and breaks Pipeline.config.ts (which imports Shop): inside such
            // a cycle a module can meet an uninitialised binding at load.
            setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "true");
        }
    
        function sellArmorItems()
        {
            setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
            logHHAuto("setting autoloop to false");

            logHHAuto('start selling common, rare and epic stuff');
            $("#menuSellHide").css("display","none");
            $("#menuSoldHide").css("display","block");

            $('#player-inventory').animate({scrollTop: 0});
            var initialNumberOfItems = $(itemsQuery).length;
            var itemsToSell = Number((<HTMLInputElement>(<HTMLInputElement>document.getElementById("menuSellNumber"))).value);
            $("#menuSoldCurrentCount").html("0/"+itemsToSell);
            $("#menuSoldMessage").html("");
            const PlayerClass = HeroHelper.getClass() === null ? $('#equiped > div.icon.class_change_btn').attr('carac') : HeroHelper.getClass();
            function sellingEnd(message:string){
                $("#menuSoldMessage").html(message);
                menuSellListItems();
                sellArmorEnded();
            }
            function selling_func()
            {
                const SellDialog = <HTMLDialogElement>document.getElementById("SellDialog");
                if ($('#player-inventory.armor').length === 0)
                {
                    logHHAuto('Wrong tab');
                    sellArmorEnded();
                    return;
                }
                else if (!SellDialog.open)
                {
                    logHHAuto('Sell Dialog closed, stopping');
                    sellArmorEnded();
                    return;
                }
                const availebleItems = $(itemsQuery);
                const currentNumberOfItems = availebleItems.length;
                if (currentNumberOfItems === 0)
                {
                    logHHAuto('no more items for sale');
                    sellingEnd(getTextForUI("menuSoldMessageNoMore","elementText"));
                    return;
                }
                if (initialNumberOfItems < currentNumberOfItems) {
                    logHHAuto('Some items was loaded in the background, can\'t continue');
                    sellingEnd(getTextForUI("menuSoldMessageErrorLoaded","elementText"));
                    return;
                }
                if ((initialNumberOfItems - currentNumberOfItems) >= itemsToSell) {
                    logHHAuto('Reach wanted sold items.');
                    sellingEnd(getTextForUI("menuSoldMessageReachNB","elementText"));
                    return;
                }
                //check Selected item - can we sell it?
                if (availebleItems.filter('.selected').length > 0)
                {
                    let can_sell = false;
                    //Non legendary or with specific attribute
                    if (availebleItems.filter('.selected').filter(':not(.legendary),[canBeSold]').length > 0)
                    {
                        can_sell = true;
                    }
                    logHHAuto('can be sold ' + can_sell+ ' : '+ availebleItems.filter('.selected')[0].getAttribute('data-d'));
                    if (can_sell)
                    {
                        $('#shops .menu-switch-tab-content.active button.green_text_button[rel=sell]').click();
                        const currSellNumber = Number((initialNumberOfItems - currentNumberOfItems) +1);
                        $("#menuSoldCurrentCount").html( currSellNumber+"/"+itemsToSell );
                        $("#menuSellCurrentCount").html($(itemsQuery).length+'');
                        setTimeout(selling_func, randomInterval(300,700));
                        return;
                    }
                }
                //Find new sellable items
                if (availebleItems.filter(':not(.selected):not(.legendary),[canBeSold]').length > 0)
                {
                    //Select first non legendary item
                    //Or select item that checked before and can be sold
                    availebleItems.filter(':not(.selected):not(.legendary):not(.mythic),[canBeSold]')[0].click();
                    setTimeout(selling_func, randomInterval(300,700));
                    return;
                }
                else if (availebleItems.filter(':not(.selected)').length > 0)
                {
                    const typesOfSets = ['EQ-LE-06','EQ-LE-05','EQ-LE-04','EQ-LE-0' + PlayerClass];
                    const caracsOfSets = ['carac' + PlayerClass,'chance','endurance','carac' + PlayerClass];
                    //[MaxCarac,Index]
                    const arraysOfSets = [
                        [[-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1]],//'EQ-LE-06'
                        [[-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1]],//'EQ-LE-05'
                        [[-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1]],//'EQ-LE-04'
                        [[-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1], [-1, -1]]//'EQ-LE-0'+ PlayerClass
                    ];
                    for (let i4 = 0; i4 < availebleItems.length; i4++)
                    {
                        const sellableItemObj = safeJsonParse<ArmorSlotData | null>($(availebleItems[i4]).attr('data-d'), null);
                        if (!sellableItemObj) { continue; }
                        const indexType = typesOfSets.indexOf(sellableItemObj.id_equip);
    
                        if (indexType === -1)
                        {
                            availebleItems[i4].setAttribute('canBeSold', '');
                        }
                        else
                        {
                            const currentBest = arraysOfSets[indexType][sellableItemObj.subtype];
                            const itemCarac = Number(sellableItemObj[caracsOfSets[indexType]]);
                            //checking best gear in inventory based on best class stat
                            if (currentBest[0] < itemCarac)
                            {
                                currentBest[0] = itemCarac;
                                if (currentBest[1] >= 0)
                                {
                                    availebleItems[currentBest[1]].setAttribute('canBeSold', '');
                                }
                                currentBest[1] = i4;
                            }
                            else
                            {
                                availebleItems[i4].setAttribute('canBeSold', '');
                            }
                        }
                    }
                    if ($('#player-inventory.armor [canBeSold]:not([menuSellLocked]):not(.mythic)').length === 0)
                    {
                        logHHAuto('no more items for sale');
                        sellingEnd(getTextForUI("menuSoldMessageReachNB","elementText"));
                        return;
                    }
                }
    
                setTimeout(selling_func, randomInterval(300,700));
            }
            selling_func();
        }
    }
    
}