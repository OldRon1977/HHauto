// setPieces.ts -- Which legendary pieces the sale may take: all that belong to
// no set to keep, and of those sets all but the best of each slot type.

/** The data-d of an armor slot; only the fields read here, the values to compare by their name. */
export type ArmorPiece = { id_equip: string; subtype: number } & Record<string, unknown>;

/** The indices of the pieces that may be sold; a piece that is null stays. */
export function findSparePieces(pieces: (ArmorPiece | null)[], playerClass: number | string | undefined): number[] {
    const classCarac = 'carac' + playerClass;
    const sets = ['EQ-LE-06', 'EQ-LE-05', 'EQ-LE-04', 'EQ-LE-0' + playerClass];
    const caracs = [classCarac, 'chance', 'endurance', classCarac];
    const best = new Map<string, { value: number; index: number }>();
    const spare: number[] = [];
    pieces.forEach((piece, index) => {
        if (!piece) return;
        const set = sets.indexOf(piece.id_equip);
        if (set === -1) {
            spare.push(index);
            return;
        }
        const slotType = set + ':' + piece.subtype;
        const kept = best.get(slotType);
        // A piece without the value is NaN and never the best; of equal ones the first stays.
        const value = Number(piece[caracs[set]]);
        if ((kept?.value ?? -1) < value) {
            if (kept) spare.push(kept.index);
            best.set(slotType, { value, index });
        } else {
            spare.push(index);
        }
    });
    return spare;
}
