import { getTimeLeft } from "../../src/mechanics/timeLeft";
import { setTimer, setTimers } from "../../src/core/timers/timers";

describe("timeLeft", function () {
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

});
