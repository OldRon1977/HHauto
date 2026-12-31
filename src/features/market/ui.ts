// ui.ts -- the rows of the status panel: what the owned gifts and books give.

import type { GetText } from "../../core/feature/GetText";
import { NumberHelper } from "../../core/NumberHelper";
import { pInfoRow } from "../../core/pInfoRow";
import { ownedAffection, ownedExperience } from "./state";

export function renderStatusRows(getText: GetText): string {
    const affection = ownedAffection.read();
    const experience = ownedExperience.read();
    return (affection === undefined ? "" : pInfoRow(getText("pinfoAffOwned"), NumberHelper.add1000sSeparator(String(affection))))
        + (experience === undefined ? "" : pInfoRow(getText("pinfoExpOwned"), NumberHelper.add1000sSeparator(String(experience))));
}
