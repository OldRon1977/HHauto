// index.ts - HHAuto entry point
//
// This is the Tampermonkey userscript entry point. It wires the injected
// dependencies that keep the modules out of import cycles, and calls
// startScript() once: app/boot.ts waits until the page is ready, then
// Service/StartService.ts builds the menu and app/pageStart.ts does the rest.

import { registerEventKinds } from "./app/eventKinds";
import { showUnknownGamePopup, startScript } from "./Service/StartService";
import { autoLoop } from "./app/autoLoop";
import { buildRegistryAndOrder } from "./app/schedulerSetup";
import { setBlockOrderSource } from "./ui/blockOrderPopup";
import { setOnMissingHero } from "./game/HeroHelper";
import { kickAutoLoop, setAutoLoopKick } from "./core/scheduler/autoLoopKick";
import { setOnUnknownHost } from "./game/ConfigHelper";
import { getStoredValue } from "./core/storage/storage";
import { HHStoredVarPrefixKey } from "./config/HHStoredVars";
import { TK } from "./config/StorageKeys";

// The shared seam for every module that switches autoLoop off for an action
// and has to start it again (core/scheduler/autoLoopKick.ts).
setAutoLoopKick(autoLoop);
// game/ does not know the loop: a page without hero data is not ready yet, so
// the loop tries again.
setOnMissingHero(() => kickAutoLoop(Number(getStoredValue(HHStoredVarPrefixKey + TK.autoLoopTimeMili)) || 1000));
// game/ is below the popup and does not import it.
setOnUnknownHost(showUnknownGamePopup);

// The Block Order popup shows the blocks of the pipeline.
setBlockOrderSource(buildRegistryAndOrder);

// mechanics/ visits and reads the events but does not import their features.
registerEventKinds();

startScript();