import { HaremGirl } from '../../../src/Module/harem/HaremGirl';

describe("HaremGirl", function () {
    function mockGirl(graded: number = 0, nb_grades: number = 0 , awakening_costs: number = 0, element: string= '') {
        unsafeWindow.girl = {
            name: 'GIRL',
            nb_grades: nb_grades,
            graded: graded,
            awakening_costs: awakening_costs,
            element: element,
        } as any
    }

    afterEach(function () {
        unsafeWindow.girl = undefined;
        unsafeWindow.player_gems_amount = undefined;
    });

    describe("canAwakeGirl", function () {
        it("default", function () {
            // No girl set -> getCurrentGirl() is undefined -> caught, falsy.
            expect(HaremGirl.canAwakeGirl()).toBeFalsy();
            // Real girl needing gems but with no player_gems_amount data loaded:
            // the hardened gems read yields 0, so 0 >= awakening_costs is false.
            mockGirl(1, 1, 123, 'fire');
            expect(HaremGirl.canAwakeGirl()).toBeFalsy();
        });

        it("Fire girl", function () {
            mockGirl(1,1,123,'fire');
            expect(HaremGirl.canAwakeGirl()).toBeFalsy();

            unsafeWindow.player_gems_amount = {
                'water': { amount: 150 }, 'fire': { amount: 50 }
            };
            mockGirl(1,1,123,'fire');
            expect(HaremGirl.canAwakeGirl()).toBeFalsy();

            unsafeWindow.player_gems_amount = {
                'water': { amount: 150 }, 'fire': { amount: 150 }
            };
            expect(HaremGirl.canAwakeGirl()).toBeTruthy();
        });
    });
});
