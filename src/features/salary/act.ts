// act.ts -- collects the salary of all girls with the button on the home page.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { setTimer } from "../../core/timers/timers";
import { findSalaryButton, readCollectableSalary } from "../../game/homePage";
import { minSalary } from "./state";

/** Clicks the button when there is enough to collect; says whether it did. */
function clickSalaryButton(): boolean {
    const button = findSalaryButton();
    if (button.prop("disabled") || button.attr("style") === "display: none;") return false;

    const salary = readCollectableSalary();
    if (!(Number.isNaN(salary) || salary > minSalary.read())) {
        logHHAuto("Not enough salary to collect, wait");
        return false;
    }

    const buttonClass: string = button.attr("class") || "";
    if (!buttonClass.includes("blue_button_L") && !buttonClass.includes("round_blue_button")) {
        logHHAuto("Unknown salary button color : " + buttonClass);
        return false;
    }

    logHHAuto("Collected all salary");
    button.trigger("click");
    return true;
}

/** Answers false on every path: nothing is left running. */
export async function collectSalary(): Promise<boolean> {
    try {
        if (clickSalaryButton()) await randomPause(200, 400);
    } catch (ex) {
        logHHAuto("Catched error : Could not collect salary... " + ex);
    }
    setTimer("nextSalaryTime", randomInterval(60, 180));
    return false;
}
