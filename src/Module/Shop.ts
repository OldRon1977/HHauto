// Shop.ts -- The manual sell tools of the market page.
//
// Draws the sell dialog on the page (moduleShopActions), loads the inventory
// for it and runs the sale. The visit of the market, the buying, and the locks,
// presets and table of the dialog are in features/market.
//
// Used by: Service/AutoLoopPageHandlers.ts
//
import { HeroHelper } from "../game/HeroHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { setStoredValue } from "../core/storage/storage";
import { randomInterval } from "../core/random";
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "../game/ajax";
import { captureLoadingAnimation } from "../game/loadingAnimation";
import { appendToArmorInventory, countGameHandlers, createMarketSlots } from "../game/market";
import { readArmorInventory } from "../game/pageData";
import { safeJsonParse } from "../core/json";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { HHAuto_inputPattern } from "../config/InputPattern";
import { TK } from "../config/StorageKeys";
import { findArmorSlots } from "../game/marketPage";
import { applyStoredLocks, findSellableSlots, toggleLockedVisibility, toggleSelectedLock } from "../features/market/sellLocks";
import { armorIdFromSlotData, parseSellMaxItems, pruneLockOverrides, readSellPresets, storeSellPresets } from "../features/market/sellPresets";
import { drawSellTable } from "../features/market/sellTable";

// The data-d of an armor slot; only the fields this module reads. The carac fields are addressed by a name built at runtime ('carac' + class),
// hence the open index signature next to the two fixed fields.
type ArmorSlotData = { id_equip: string; subtype: number } & Record<string, unknown>;

export class Shop {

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
        if (!list) return true;
        const handlers = countGameHandlers(list, 'scroll');
        return handlers === null || handlers > 0;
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
        const slots = ajax ? createMarketSlots() : null;
        if (!ajax || !slots)
        {
            logHHAuto('The market offers no way to load the next items.');
            return;
        }
        ajax({ action: 'market_get_armor', id_member_armor: cursor }, (data: { items?: unknown[] }) => {
            const next = Shop.lastArmorId(data?.items);
            if (next === null) return;
            const items = data.items as unknown[];
            const html = items.map(item => slots.buildItemHtml(item)).join('');
            const lists = $('#player-inventory-armor, #player-inventory.armor');
            lists.find('.empty').remove();
            lists.append(html);
            appendToArmorInventory(items);
            onPage(next);
        });
    }

    static moduleShopActions()
    {
        const drawTable = () => drawSellTable((id) => getTextForUI(id, "elementText"));
        appendMenuSell();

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
        let armorCursor = Shop.lastArmorId(readArmorInventory());
        //ugly hack
        const loadingAnimation = captureLoadingAnimation();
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
                (<HTMLElement>document.getElementById("menuSellCurrentCount")).innerHTML = findSellableSlots().length+'';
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
            GM_registerMenuCommand(getTextForUI("menuSellLock","elementText"), toggleSelectedLock);
            GM_registerMenuCommand(getTextForUI("menuSellMaskLocked","elementText"), toggleLockedVisibility);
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
                    if (Number.isInteger(n) && n >= 0) { const prefs = readSellPresets(); prefs.sellNumber = n; storeSellPresets(prefs); }
                });

                $("#menuSellButton").on("click", function(){
                    const n = Number((<HTMLInputElement>document.getElementById("menuSellNumber")).value);
                    if (Number.isInteger(n) && n >= 0) { const prefs = readSellPresets(); prefs.sellNumber = n; storeSellPresets(prefs); }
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
                const prefs = readSellPresets();
                (<HTMLInputElement>document.getElementById("menuSellMaxItems")).value = prefs.maxItems;
                (<HTMLInputElement>document.getElementById("menuSellNumber")).value = prefs.sellNumber+'';
                applyStoredLocks();
                (<HTMLElement>document.getElementById("menuSellCurrentCount")).innerHTML = findSellableSlots().length+'';
                if ($('#menuSellList>.tItems').length === 0)
                {
                    drawTable();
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
                const prefs = readSellPresets();
                prefs.maxItems = field.value.trim();
                storeSellPresets(prefs);
                menuSellMaxItems = max;
                logHHAuto(`Going to load ${menuSellMaxItems} items`);
                $("#menuSellStop").css("display","block");
                $("#menuSellHide").css("display","none");

                menuSellStop = false;
                loadStalled = false;
                loadRun++;
                fetchStarted = true;
                loadingAnimation.mute();
                fetchAllArmorItems();
            }
    
            function initMenuSellMaskLocked()
            {
                $('#player-inventory.armor').append(menuSellMaskLocked);
                $("#menuSellMaskLocked").on("click", toggleLockedVisibility);
            }

            function initMenuSellLock()
            {
                $('#player-inventory.armor').append(menuSellLock);
                $("#menuSellLock").on("click", toggleSelectedLock);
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
            $("#menuSellCurrentCount").html(findSellableSlots().length +'');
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
                loadingAnimation.restore();
                fetchStarted = false;
                scroll.scrollTop = 0;
                if (allLoaded)
                {
                    // The whole inventory is on the page: exceptions of sold
                    // items can go.
                    const prefs = readSellPresets();
                    const ids: string[] = [];
                    findArmorSlots().each(function(){ const id = armorIdFromSlotData(this.getAttribute('data-d') || ''); if (id !== null) ids.push(id); });
                    const pruned = pruneLockOverrides(prefs.lockOverrides, ids);
                    if (Object.keys(pruned).length !== Object.keys(prefs.lockOverrides).length)
                    {
                        prefs.lockOverrides = pruned;
                        storeSellPresets(prefs);
                    }
                }
                if (SellDialog.open)
                {
                    $("#menuSellHide").css("display","block");
                    drawTable();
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
                loadingAnimation.restore();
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
            var initialNumberOfItems = findSellableSlots().length;
            var itemsToSell = Number((<HTMLInputElement>(<HTMLInputElement>document.getElementById("menuSellNumber"))).value);
            $("#menuSoldCurrentCount").html("0/"+itemsToSell);
            $("#menuSoldMessage").html("");
            const PlayerClass = HeroHelper.getClass() === null ? $('#equiped > div.icon.class_change_btn').attr('carac') : HeroHelper.getClass();
            function sellingEnd(message:string){
                $("#menuSoldMessage").html(message);
                drawTable();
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
                const availebleItems = findSellableSlots();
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
                        $("#menuSellCurrentCount").html(findSellableSlots().length+'');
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