import type { EquipmentItem } from "../../src/game/girlArmor";
import { scoreItem } from "../../src/mechanics/girlItemScore";
import type { EquipmentWearer } from "../../src/mechanics/girlItemScore";

describe("girlItemScore", () => {
    const girl = (overrides: Partial<EquipmentWearer> = {}): EquipmentWearer =>
        ({
            class: 1,
            element: "fire",
            figure: "slim",
            ...overrides,
        });

    const item = (caracs: EquipmentItem["caracs"], extra: Partial<EquipmentItem> = {}): EquipmentItem => ({
        caracs,
        ...extra,
    });

    describe("scoreItem", () => {
        it("sums every stat field, treating missing keys as zero", () => {
            const result = scoreItem(item({ carac1: 10, carac2: 20, carac3: 30, damage: 5 }), girl());
            expect(result).toEqual({ caracSum: 65, resonanceMatches: 0 });
        });

        it("ignores resonance_bonuses when present as an array (game shape for no bonuses)", () => {
            const result = scoreItem(
                item({ carac1: 1, carac2: 2, carac3: 3 }, { resonance_bonuses: [] }),
                girl(),
            );
            expect(result).toEqual({ caracSum: 6, resonanceMatches: 0 });
        });

        it("counts class, element, and figure matches independently", () => {
            const result = scoreItem(
                item(
                    { carac1: 1 },
                    {
                        resonance_bonuses: {
                            class: { identifier: 1 },
                            element: { identifier: "fire" },
                            figure: { identifier: "slim" },
                        },
                    },
                ),
                girl(),
            );
            expect(result).toEqual({ caracSum: 1, resonanceMatches: 3 });
        });

        it("compares identifiers as strings (numeric girl class vs. string identifier)", () => {
            const result = scoreItem(
                item({}, { resonance_bonuses: { class: { identifier: "1" } } }),
                girl({ class: 1 }),
            );
            expect(result.resonanceMatches).toBe(1);
        });

        it("does not count partial misses", () => {
            const result = scoreItem(
                item(
                    { carac1: 1 },
                    {
                        resonance_bonuses: {
                            class: { identifier: 1 },
                            element: { identifier: "water" },
                            figure: { identifier: "curvy" },
                        },
                    },
                ),
                girl(),
            );
            expect(result.resonanceMatches).toBe(1);
        });
    });
});
