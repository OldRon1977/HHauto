// skills.ts -- buys levels of the girl's skills on the open skills tab, one click at a time.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import { waitForGameAnswer } from "../../game/ajaxTracker";
import { findSkillUpgradeButton, readSkillId } from "../../game/girlPage";

/** These first, in this order; the others follow as the page lists them. */
const PRIORITY_SKILL_IDS = [2, 5, 4, 8];
/** The skills above this id are the fifth tier. */
const LAST_ID_OF_TIER_4 = 10;

/** Buys whatever the scrolls allow, up to the given tier. */
export async function upgradeSkills(maxTier: 4 | 5 = 5): Promise<void> {
    await buyLevels(() => {
        const button = findNextUpgradeButton();
        if (button && maxTier === 4 && readSkillId(button) > LAST_ID_OF_TIER_4) return undefined;
        return button;
    });
}

/** Raises one skill as far as the scrolls allow. */
export async function upgradeSkill(skillId: string): Promise<void> {
    logHHAuto('Upgrade skill ' + skillId);
    await buyLevels(() => findSkillUpgradeButton(skillId));
}

function findNextUpgradeButton(): HTMLElement | undefined {
    for (const skillId of PRIORITY_SKILL_IDS) {
        const button = findSkillUpgradeButton(skillId);
        if (button) return button;
    }
    return findSkillUpgradeButton();
}

async function buyLevels(findButton: () => HTMLElement | undefined): Promise<void> {
    try {
        for (let button = findButton(); button; button = findButton()) {
            $(button).trigger('click');
            // The button stays enabled until the answer is in; a second click
            // before that buys a level the skill may not have left.
            await waitForGameAnswer();
            await sleep(randomInterval(200, 400));
        }
    } catch (err) {
        logHHAuto("Can't go on with the skills", err);
    }
}
