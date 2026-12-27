// breakdownText.ts -- a change in strength and its causes, as the team popup
// shows them.

import type { GetText } from "../../core/feature/GetText";
import { SAME_SCORE } from "./girlRating";
import type { PowerBreakdown } from "./teamModel";

/**
 * Within SAME_SCORE the sign is float noise, not a direction ("-0.00 %" read as
 * "worse"). Above it a real difference shows, with four decimals while two
 * would round it to 0.00 -- measured, a proposed girl 0.004 % stronger read
 * "0.00 %", as if for no reason.
 */
export function formatChange(change: number): string {
    if (Math.abs(change) <= SAME_SCORE) return "0.00 %";
    const digits = Math.abs(change) < 0.0001 ? 4 : 2;
    return `${change >= 0 ? "+" : ""}${(change * 100).toFixed(digits)} %`;
}

/** The text `labelId` with the change and its causes filled in. */
export function renderBreakdown(labelId: string, { total, stats, elements, tier3 }: PowerBreakdown, getText: GetText): string {
    return getText(labelId)
        .replace("{total}", formatChange(total))
        .replace("{stats}", formatChange(stats))
        .replace("{elements}", formatChange(elements))
        .replace("{tier3}", formatChange(tier3));
}
