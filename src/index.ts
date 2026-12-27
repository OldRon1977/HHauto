// index.ts - HHAuto entry point
//
// This is the Tampermonkey userscript entry point. It wires the injected
// dependencies that keep the lower layers from importing the higher ones, and
// calls startScript() once (app/start.ts).

import { registerEventKinds } from "./app/eventKinds";
import { startScript } from "./app/start";
import { autoLoop } from "./app/autoLoop";
import { buildRegistryAndOrder } from "./app/schedulerSetup";
import { setBlockOrderSource } from "./ui/blockOrderPopup";
import { showUnknownGamePopup } from "./ui/unknownGamePopup";
import { setOnMissingHero } from "./game/HeroHelper";
import { kickAutoLoop, setAutoLoopKick } from "./core/scheduler/autoLoopKick";
import { readStoredIntervalMs } from "./core/scheduler/autoLoopSwitch";
import { setOnUnknownHost } from "./game/ConfigHelper";
// Registers the stored values that no other file declares.
import "./config/HHStoredVars";

// The shared seam for every module that switches autoLoop off for an action
// and has to start it again (core/scheduler/autoLoopKick.ts).
setAutoLoopKick(autoLoop);
// game/ does not know the loop: a page without hero data is not ready yet, so
// the loop tries again.
setOnMissingHero(() => kickAutoLoop(readStoredIntervalMs() || 1000));
// game/ is below the popup and does not import it.
setOnUnknownHost(showUnknownGamePopup);

// The Block Order popup shows the blocks of the pipeline.
setBlockOrderSource(buildRegistryAndOrder);

// mechanics/ visits and reads the events but does not import their features.
registerEventKinds();

startScript();
