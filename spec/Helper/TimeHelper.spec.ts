import { TimeHelper, convertTimeToInt, getTimeLeft } from "../../src/Helper/TimeHelper";
import { setTimer, setTimers } from "../../src/core/timers/timers";


describe("Time Helper", function () {

    beforeEach(function () {
        unsafeWindow.server_now_ts = 1234;
    });

    describe("getTimeLeft", function () {
        // Waiting for the contest is on, the next one is still ahead and the
        // end of the running one is unknown: competition inactive.
        function makeCompetitionInactive() {
            localStorage.setItem('HHAuto_Setting_waitforContest', 'true');
            setTimer('nextContestTime', 3600);
        }

        beforeEach(function () {
            jest.useFakeTimers();
            jest.setSystemTime(new Date('2025-06-15T12:00:00.000Z'));
            setTimers({});
            localStorage.clear();
            sessionStorage.clear();
        });

        afterEach(function () {
            jest.useRealTimers();
        });

        it('should return "No timer" when timer does not exist and competition is active', () => {
            expect(getTimeLeft('someTimer')).toBe('No timer');
        });

        it('should return "Time\'s up!" when timer has expired and competition is active', () => {
            setTimer('done', 5);
            jest.advanceTimersByTime(10000);
            expect(getTimeLeft('done')).toBe("Time's up!");
        });

        it('should return "Wait for contest" for competition timer when competition is not active and timer is missing', () => {
            makeCompetitionInactive();
            const competTimerNames = [
                'nextPachinkoTime',
                'nextPachinko2Time',
                'nextPachinkoEquipTime',
                'nextSeasonTime',
                'nextLeaguesTime',
                'nextChampionTime',
                'nextClubChampionTime',
                'nextLabyrinthTime',
                'nextPentaDrillTime',
                'nextPantheonTime',
            ];

            competTimerNames.forEach(name => {
                expect(getTimeLeft(name)).toBe('Wait for contest');
            });
        });

        it('should return "Wait for contest" for competition timer when competition is not active and timer expired', () => {
            makeCompetitionInactive();
            setTimer('nextLeaguesTime', 5);
            jest.advanceTimersByTime(10000);
            expect(getTimeLeft('nextLeaguesTime')).toBe('Wait for contest');
        });

        it('should return "No timer" for non-competition timer when competition is not active and timer is missing', () => {
            makeCompetitionInactive();
            expect(getTimeLeft('someRandomTimer')).toBe('No timer');
        });

        it('should return "Time\'s up!" for non-competition timer when competition is not active and timer expired', () => {
            makeCompetitionInactive();
            setTimer('nonCompetTimer', 5);
            jest.advanceTimersByTime(10000);
            expect(getTimeLeft('nonCompetTimer')).toBe("Time's up!");
        });

        it('should return formatted time for competition timer that has not expired yet, even if competition is inactive', () => {
            makeCompetitionInactive();
            setTimer('nextLeaguesTime', 300);
            jest.advanceTimersByTime(100000);
            expect(getTimeLeft('nextLeaguesTime')).toBe('03:20');
        });
    });

    describe("convertTimeToInt", function () {
        it("default new time random between 15 and 17min", function () {
            let newTime = convertTimeToInt('');
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
            newTime = convertTimeToInt(undefined as any);
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
            newTime = convertTimeToInt(null as any);
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
            newTime = convertTimeToInt(' ');
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
        });
        it("Error case new time random between 15 and 17min", function () {
            let newTime = convertTimeToInt(' ');
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
            newTime = convertTimeToInt('1m 5');
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
            newTime = convertTimeToInt('99');
            expect(newTime).toBeGreaterThanOrEqual(15 * 60);
            expect(newTime).toBeLessThanOrEqual(17 * 60);
        });
        it("Some times", function () {
            expect(convertTimeToInt('12s')).toBe(12);
            expect(convertTimeToInt('6m 36s')).toBe(6 * 60 + 36);
            expect(convertTimeToInt('1h 27m')).toBe(3600 + 27*60);
            expect(convertTimeToInt('11d 17h')).toBe(1011600);
        });
    });

    describe("waitFor", function () {
        it("resolves with the value once the probe returns one", async function () {
            let calls = 0;
            const value = await TimeHelper.waitFor(() => (++calls >= 3 ? 'ready' : null), 1000, 10);
            expect(value).toBe('ready');
            expect(calls).toBe(3);
        });

        it("gives up with null after the timeout", async function () {
            const start = Date.now();
            const value = await TimeHelper.waitFor(() => false, 60, 10);
            expect(value).toBeNull();
            expect(Date.now() - start).toBeGreaterThanOrEqual(55);
        });
    });

});