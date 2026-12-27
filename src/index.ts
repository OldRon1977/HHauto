// index.ts - HHAuto entry point
//
// This is the Tampermonkey userscript entry point. It wires the injected
// dependencies that keep the modules out of import cycles, and calls
// hardened_start() once.
//
// hardened_start() installs the AJAX tracker, answers a "Forbidden" page
// (no jQuery) with a backed-off reload, and otherwise hands over to start(),
// which waits for the game's hero data with a bounded retry and reload and
// then sets up the menu, timers and auto-loop.

import { registerEventKinds } from "./app/eventKinds";
import { hardened_start, setDefaults, showUnknownGamePopup } from "./Service/StartService";
import { autoLoop } from "./app/autoLoop";
import { buildRegistryAndOrder } from "./app/schedulerSetup";
import { setPipelineRegistryProvider } from "./Service/PipelineOrderService";
import { setOnMissingHero } from "./game/HeroHelper";
import { kickAutoLoop, setAutoLoopKick } from "./core/scheduler/autoLoopKick";
import { setSetDefaultsRef } from "./Helper/StorageHelper";
import { setMenuPorts } from "./Helper/menu/MenuPorts";
import { ConfigHelper, setOnUnknownHost } from "./game/ConfigHelper";
import { getTextForUI } from "./ui/i18n/getTextForUI";
import { getStorageItem, getStoredValue, setStoredValue } from "./core/storage/storage";
import { HHStoredVarPrefixKey, HHStoredVars } from "./config/HHStoredVars";
import { TK } from "./config/StorageKeys";
import { isDisplayedHHPopUp } from "./ui/HHPopup";
import { logHHAuto } from "./core/log/log";

// The shared seam for every module that switches autoLoop off for an action
// and has to start it again (core/scheduler/autoLoopKick.ts).
setAutoLoopKick(autoLoop);
// game/ does not know the loop: a page without hero data is not ready yet, so
// the loop tries again.
setOnMissingHero(() => kickAutoLoop(Number(getStoredValue(HHStoredVarPrefixKey + TK.autoLoopTimeMili)) || 1000));
// And for StorageHelper's settings-reset path (ARCH-001: the static
// StorageHelper -> StartService import sat in 127 baseline cycles).
setSetDefaultsRef(setDefaults);
// game/ is below the popup and does not import it.
setOnUnknownHost(showUnknownGamePopup);

// The Block Order popup shows the blocks of the pipeline.
setPipelineRegistryProvider(buildRegistryAndOrder);

// Inject the SCC-bound helpers the menu modules need. The menu/* files read
// these from MenuPorts instead of importing them statically, which keeps them
// as graph leaves and out of the circular-dependency baseline (WART-002).
// Wrapped in a function so the
// HHStoredVarPrefixKey reference is not evaluated at module top level.
function wireMenuPorts() {
    setMenuPorts({
        getTextForUI,
        getHHScriptVars: (id: string) => ConfigHelper.getHHScriptVars(id),
        getStoredValue,
        getStorageItem,
        setStoredValue,
        HHStoredVars,
        storedVarPrefix: HHStoredVarPrefixKey,
        logHHAuto,
        setDefaults,
        isDisplayedHHPopUp,
    });
}
wireMenuPorts();
// mechanics/ visits and reads the events but does not import their features.
registerEventKinds();

hardened_start();