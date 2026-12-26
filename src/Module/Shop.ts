// Shop.ts -- The manual sell tools of the market page.
//
// Draws the sell dialog on the page (moduleShopActions) and runs the sale. The
// visit of the market, the buying, and the loading of the inventory, locks,
// presets and table of the dialog are in features/market.
//
// Used by: Service/AutoLoopPageHandlers.ts
//
import { HeroHelper } from "../game/HeroHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { setStoredValue } from "../core/storage/storage";
import { randomInterval } from "../core/random";
import { logHHAuto } from "../core/log/log";
import { safeJsonParse } from "../core/json";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { HHAuto_inputPattern } from "../config/InputPattern";
import { TK } from "../config/StorageKeys";
import type { GetText } from "../core/feature/GetText";
import { createInventoryLoading } from "../features/market/sellLoading";
import { applyStoredLocks, findSellableSlots, toggleLockedVisibility, toggleSelectedLock } from "../features/market/sellLocks";
import { readSellPresets, storeSellPresets } from "../features/market/sellPresets";
import { drawSellTable } from "../features/market/sellTable";

// The data-d of an armor slot; only the fields this module reads. The carac fields are addressed by a name built at runtime ('carac' + class),
// hence the open index signature next to the two fixed fields.
type ArmorSlotData = { id_equip: string; subtype: number } & Record<string, unknown>;

export class Shop {

    static moduleShopActions()
    {
        const getText: GetText = (id) => getTextForUI(id, "elementText");
        const drawTable = () => drawSellTable(getText);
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
    
        function appendMenuSell()
        {
            const menuID = "SellDialog"
            if (getShopType() !== "armor")
            {
                if (document.getElementById(menuID) !== null)
                {
                    try
                    {
                        // The ajaxComplete listener of the removed dialog stays
                        // bound: it ends a loading that is still running.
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
    
            const loading = createInventoryLoading(getText);
            initMenuSell();
            initMenuSellLock();
            initMenuSellMaskLocked();
            applyStoredLocks();
            GM_registerMenuCommand(getTextForUI("menuSell","elementText"), displayMenuSell);
            GM_registerMenuCommand(getTextForUI("menuSellLock","elementText"), toggleSelectedLock);
            GM_registerMenuCommand(getTextForUI("menuSellMaskLocked","elementText"), toggleLockedVisibility);
            $(document).on('ajaxComplete', loading.onInventoryAnswer);
    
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
                    loading.stop();
                });

                $("#menuSellLoad").on("click", loading.start);
                $("#menuSellMaxItems").on("keydown", function(e){
                    if (e.key === "Enter") { e.preventDefault(); loading.start(); }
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