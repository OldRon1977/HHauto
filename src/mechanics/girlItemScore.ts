// girlItemScore.ts -- what a piece of girl equipment is worth to a girl: the
// stat sum and the resonance matches.
//
// Used by: teamGearPlan.ts (scoreItem)
import type { EquipmentItem } from "../game/girlArmor";
import type { KKHaremGirl } from "../game/types/KKHaremGirl";

/** What the score reads from the wearer: the three resonance axes. */
export type EquipmentWearer = Pick<KKHaremGirl, 'class' | 'element' | 'figure'>;

export type EquipmentScore = {
    caracSum: number;
    resonanceMatches: number;
};

/**
 * Sum of all stat fields plus the count of class/element/figure resonance
 * matches against the wearer.
 *
 * Rules:
 *   - missing carac fields default to 0
 *   - resonance_bonuses as an array is ignored (zero matches)
 *   - identifier comparison is stringified on both sides
 */
export function scoreItem(item: EquipmentItem, girl: EquipmentWearer): EquipmentScore {
    const c = item.caracs;
    const caracSum =
        (c.carac1 || 0) +
        (c.carac2 || 0) +
        (c.carac3 || 0) +
        (c.damage || 0) +
        (c.defense || 0) +
        (c.ego || 0);

    let resonanceMatches = 0;
    if (item.resonance_bonuses && !Array.isArray(item.resonance_bonuses)) {
        const rb = item.resonance_bonuses;
        if (rb.class && String(rb.class.identifier) === String(girl.class)) resonanceMatches++;
        if (rb.element && String(rb.element.identifier) === String(girl.element)) resonanceMatches++;
        if (rb.figure && String(rb.figure.identifier) === String(girl.figure)) resonanceMatches++;
    }

    return { caracSum, resonanceMatches };
}
