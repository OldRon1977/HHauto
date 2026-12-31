// describe.ts -- an item and a plan in the words of the log, and the signed
// numbers the log and the preview share.

import { logHHAuto } from "../../core/log/log";
import type { ArmorItem } from "../../game/armor";
import type { GirlGearItem } from "../../game/girlArmor";
import type { TeamTheme } from "../../mechanics/teamTheme";
import type { GearMode, GearPlan } from "./decide";
import { SLOT_NAMES, TIER_NAMES } from "./labels";

export function describeItem(item: ArmorItem): string {
    return `${item.name} (${item.rarity} lvl${item.level}, id ${item.id_member_armor})`;
}

/** A piece of girl equipment, "-" for none. */
export function describeGirlItem(item: GirlGearItem | null): string {
    if (!item) return '-';
    return `${item.rarity} L${item.level} ${item.skin?.name ?? ''}`.trim();
}

export function formatSigned(value: number): string {
    const rounded = Math.round(value);
    return (rounded > 0 ? '+' : '') + rounded.toLocaleString();
}

/** Percentage points. */
export function formatSignedPoints(value: number): string {
    return (value > 0 ? '+' : '') + value.toFixed(1) + 'pp';
}

/** One log line per slot, plus the totals. Written before the player can
 *  equip, so the log holds the plan even if the run is abandoned halfway. */
export function logPlan(modeName: string, theme: TeamTheme, plan: GearPlan, mode: GearMode): void {
    logHHAuto(`Gear [${modeName}]: theme=${theme}, ${plan.changes.length} of 6 slots would change.`);
    for (const pick of plan.picks) {
        const where = `  Slot ${pick.slot} (${SLOT_NAMES[pick.slot]})`;
        if (!pick.chosen) {
            logHHAuto(`${where}: no item owned.`);
            continue;
        }
        if (!pick.changed) {
            logHHAuto(`${where}: keeping ${describeItem(pick.chosen)} -- ${TIER_NAMES[pick.tier]}.`);
            continue;
        }
        const from = pick.current ? describeItem(pick.current) : 'an empty slot';
        const projected = mode === 'possible'
            ? ` Once levelled: ${formatSignedPoints(pick.projectedResonanceDelta ?? 0)} resonance.`
            : '';
        const warning = pick.projectionUnreliable
            ? ' (this item does not follow the known mythic curve)'
            : '';
        logHHAuto(`${where}: ${describeItem(pick.chosen)} [${TIER_NAMES[pick.tier]}]`
            + ` replaces ${from}, ${formatSigned(pick.caracDelta)} carac points today,`
            + ` ${formatSignedPoints(pick.resonanceDelta)} active resonance.${projected}${warning}`);
    }
    if (mode === 'possible') {
        logHHAuto(`  Total: ${formatSigned(plan.totalCaracDelta)} carac points today,`
            + ` ${formatSignedPoints(plan.totalProjectedResonanceDelta ?? 0)} resonance once everything is levelled.`);
    } else {
        logHHAuto(`  Total: ${formatSigned(plan.totalCaracDelta)} carac points,`
            + ` ${formatSignedPoints(plan.totalResonanceDelta)} active resonance.`);
    }
}
