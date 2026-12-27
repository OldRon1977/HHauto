import { BurstState, decideBurst } from "../../src/Service/AutoLoop.pure";

describe("decideBurst", () => {
    const burstState = (overrides: Partial<BurstState> = {}): BurstState => ({
        sMenuVisible: false,
        navContentBlock: false,
        master: true,
        paranoia: false,
        burst: false,
        ...overrides,
    });

    it("returns false when the sMenu overlay is visible", () => {
        expect(decideBurst(burstState({ sMenuVisible: true }))).toBe(false);
    });

    it("returns false when the nav content overlay is showing block", () => {
        expect(decideBurst(burstState({ navContentBlock: true }))).toBe(false);
    });

    it("returns false when master is off, regardless of paranoia/burst", () => {
        expect(decideBurst(burstState({ master: false }))).toBe(false);
        expect(decideBurst(burstState({ master: false, burst: true }))).toBe(false);
    });

    it("returns true when master is on and paranoia is off", () => {
        expect(decideBurst(burstState({ master: true, paranoia: false }))).toBe(true);
    });

    it("returns false when master is on, paranoia is on, but burst is off", () => {
        expect(
            decideBurst(burstState({ master: true, paranoia: true, burst: false })),
        ).toBe(false);
    });

    it("returns true when master is on, paranoia is on, and burst is on", () => {
        expect(
            decideBurst(burstState({ master: true, paranoia: true, burst: true })),
        ).toBe(true);
    });

    it("UI overlays beat the master/paranoia/burst combination", () => {
        expect(
            decideBurst(burstState({ sMenuVisible: true, master: true, burst: true })),
        ).toBe(false);
    });
});
