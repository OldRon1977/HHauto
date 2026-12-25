import { Harem } from '../../../src/Module/harem/Harem';

/**
 * Covers the null-guard paths of getFilteredGirlList -- girlsListSec from
 * getHHVars can be null. The DOM/jQuery/AJAX-heavy methods (run, moduleHarem,
 * addGirl*Menu, moduleHaremExportGirlsData) are out of scope here. The number
 * of owned girls is covered in spec/mechanics/haremSize.spec.ts.
 *
 * Note on getHHVars: it reads unsafeWindow.<path> and returns null when a
 * path segment is missing. Leaving unsafeWindow without the relevant keys
 * is therefore the "no game data loaded" scenario the guards must survive.
 */
describe("Harem", function () {
    describe("null-safety with no game data loaded", function () {
        beforeEach(function () {
            // Ensure no GirlSalaryManager / girls list is present on the
            // game window -> getHHVars returns null for every harem path.
            delete (unsafeWindow as any).shared;
            delete (unsafeWindow as any).girlsDataList;
            delete (unsafeWindow as any).availableGirls;
            delete (unsafeWindow as any).girls_data_list;
        });

        afterEach(function () {
            delete (unsafeWindow as any).shared;
            delete (unsafeWindow as any).girlsDataList;
            delete (unsafeWindow as any).availableGirls;
            delete (unsafeWindow as any).girls_data_list;
        });

        it("getFilteredGirlList returns [] instead of throwing on null girlsListSec", function () {
            // I1 guard: all three sources falsy -> the else-if must not
            // dereference null.length.
            expect(Harem.getFilteredGirlList()).toEqual([]);
        });
    });
});
