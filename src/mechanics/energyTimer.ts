// energyTimer.ts
//
// Sets the timer of a fighting feature to the next point of its energy.
import { randomInterval } from "../core/random";
import { setTimer } from "../core/timers/timers";
import { readSecondsToNextEnergy } from "../game/HeroHelper";
import type { EnergyName } from "../game/HeroHelper";

export function waitForEnergy(timer: string, energy: EnergyName): void {
    const seconds = readSecondsToNextEnergy(energy);
    // 0: the energy is full, no point is on its way.
    if (seconds === 0) setTimer(timer, randomInterval(15 * 60, 17 * 60));
    // Without data from the page, look again soon.
    else setTimer(timer, randomInterval((seconds ?? 0) + 10, (seconds ?? 0) + 180));
}
