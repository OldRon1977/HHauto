// awakeningRun.ts -- the run that awakens the girls of a team at their level cap, one
// page per girl. Who is awakened is up to the feature that starts it.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { autoLoopEnabled, masterEnabled } from "../../core/scheduler/autoLoopSwitch";
import { readGemsAmount, readGirlOnPage } from "../../game/pageData";
import {
    clearAwakeningRun, forgetRefusal, goOnAwakening, markTried, noteRefusal, readRunOnGirlPage, rememberGems,
    type GirlToAwaken,
} from "../../mechanics/girlAwakening";
import { toolAction } from "../../mechanics/haremToolRun";
import { tryAwakening } from "./awakening";
import { openTab } from "./tabs";

/** The game loads the page anew by itself; this is for the case that it does not. */
const RELOAD_FALLBACK_MS = 15_000;

/** True while the run goes on; false on any page that is not one of its own. */
export async function continueAwakeningRun(): Promise<boolean> {
    const run = readRunOnGirlPage();
    if (!run) return false;
    // The player has switched the script off, or started a run of the harem tools.
    if (!masterEnabled.read() || toolAction.read()) {
        clearAwakeningRun();
        if (!toolAction.read()) autoLoopEnabled.write(true);
        return false;
    }
    autoLoopEnabled.write(false);

    const [girl, ...others] = run.girls;
    let left = others;
    try {
        const { level, level_cap } = readGirlOnPage()!;
        if (Number(level) < Number(level_cap)) {
            logHHAuto(`Awakening: ${girl.name} (${girl.id}) can gain experience, level ${level}/${level_cap}.`);
            forgetRefusal(girl);
        } else if (!girl.isTried) {
            const refusal = await awaken(girl, () => markTried(run));
            if (refusal === undefined) {
                goOnAwakening([{ ...girl, isTried: true }, ...others], run.returnPage, RELOAD_FALLBACK_MS);
                return true;
            }
            if (refusal !== "") left = refuseSameCap(girl.cap, refusal, others);
        }
    } catch (err) {
        logHHAuto(`ERROR: Can't awaken ${girl.name} (${girl.id}): ${err instanceof Error ? err.message : String(err)}`);
    }
    goOnAwakening(refuseWithoutGems(left), run.returnPage, randomInterval(1500, 2500));
    return true;
}

/** Undefined once it is confirmed; the game's words when it refuses, "" when it fails otherwise. */
async function awaken(girl: GirlToAwaken, onConfirm: () => void): Promise<string | undefined> {
    if (refuseWithoutGems([girl]).length === 0) return "";
    await openTab("experience");
    const { isConfirmed, refusal } = await tryAwakening(readGirlOnPage()!, onConfirm);
    if (isConfirmed) return undefined;
    noteRefusal(girl, refusal, refusal !== "");
    return refusal;
}

/** The page of any girl tells the gems of every element, so the others need no visit. */
function refuseWithoutGems(girls: GirlToAwaken[]): GirlToAwaken[] {
    const gems = readGemsAmount();
    if (gems) {
        rememberGems(Object.fromEntries(Object.entries(gems).map(([element, gem]) => [element, Number(gem?.amount ?? 0)])));
    }
    return girls.filter((girl) => {
        const amount = gems?.[girl.element]?.amount ?? 0;
        if (amount >= girl.cost) return true;
        logHHAuto(`Awakening: not enough gems for ${girl.name} (${girl.id}), ${amount}/${girl.cost} ${girl.element}.`);
        noteRefusal(girl, `${amount}/${girl.cost} ${girl.element}`);
        return false;
    });
}

/** What the game wants, a number of girls at a level, is the same for everyone at this cap. */
function refuseSameCap(cap: number, text: string, girls: GirlToAwaken[]): GirlToAwaken[] {
    return girls.filter((girl) => {
        if (girl.cap !== cap) return true;
        noteRefusal(girl, text, true);
        return false;
    });
}
