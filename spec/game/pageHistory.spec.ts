// The navigation type is covered by spec/mechanics/eventCleanup.spec.ts, on the
// home page that must not decide anything.
function loadPageHistory() {
    let pageHistory!: typeof import("../../src/game/pageHistory");
    jest.isolateModules(() => {
        pageHistory = require("../../src/game/pageHistory");
    });
    return pageHistory;
}

const showPage = (persisted: boolean) => window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));

describe("a page brought back from the back/forward cache", () => {
    it("counts as an old page from then on", () => {
        const { isPageFromHistory, watchHistoryRestore } = loadPageHistory();
        watchHistoryRestore();
        expect(isPageFromHistory()).toBe(false);

        showPage(true);
        expect(isPageFromHistory()).toBe(true);
        showPage(false);
        expect(isPageFromHistory()).toBe(true);
    });

    it("is not seen in the pageshow of a page that was loaded", () => {
        const { isPageFromHistory, watchHistoryRestore } = loadPageHistory();
        watchHistoryRestore();
        showPage(false);
        expect(isPageFromHistory()).toBe(false);
    });
});
