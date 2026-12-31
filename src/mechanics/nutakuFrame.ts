// nutakuFrame.ts -- tells the page around the game that the script is alive.
// Only the games on Nutaku run in such a frame.
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { readNutakuData } from "../game/pageData";

const REPEAT_MS = 2000;

/** Repeats itself until the loop is switched off; does nothing on the other games. */
export function reportToNutakuFrame(): void {
    if (!readNutakuData()) return;
    window.top?.postMessage({ ImAlive: true }, "*");
    if (autoLoopEnabled.read()) setTimeout(reportToNutakuFrame, REPEAT_MS);
}
