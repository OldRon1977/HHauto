// battleAnswer.ts -- waiting until the game's answer to ten or fifty troll
// fights is worked in: the shards of the girl, the doses of the perfume.
//
// Module/Booster.ts listens to the answers and reports here once it is done.
import { logHHAuto } from "../core/log/log";
import { sleep } from "../core/sleep";

const TIMEOUT_MS = 10_000;

let report = (): void => {};

/** Call before the click. The returned function waits for the answer, ten seconds at most. */
export function expectBattleAnswer(): () => Promise<void> {
    const answered = new Promise<boolean>((resolve) => {
        report = () => resolve(true);
    });
    return async () => {
        const isAnswered = await Promise.race([answered, sleep(TIMEOUT_MS).then(() => false)]);
        if (!isAnswered) logHHAuto(`No answer to the fights after ${TIMEOUT_MS} ms, going on without it.`);
    };
}

/** The answer to a troll fight is worked in. */
export function reportBattleAnswer(): void {
    report();
}
