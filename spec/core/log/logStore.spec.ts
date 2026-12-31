import { appendLog, clearLog, dropOldestChunks, flushLog, importLegacyLog, readLogAsObject, readLogText } from '../../../src/core/log/logStore';
import '../../../src/app/stateSetup';
import { STATE_KEY_PREFIX } from '../../../src/core/state/stateRegistry';

describe('LogStore', () => {
    beforeEach(() => {
        sessionStorage.clear();
        clearLog();
    });

    describe('repeated lines', () => {
        it('stores a line repeated straight after itself once, then the count', () => {
            for (let i = 0; i < 5; i++) appendLog(1_700_000_000_000 + i * 2000, 'Generator.next', 'Mouse pause active, holding automation.');
            appendLog(1_700_000_010_000, 'fn', 'Time to check on labyrinth.');
            const lines = Object.values(readLogAsObject());
            expect(lines).toEqual([
                'Mouse pause active, holding automation.',
                '(same line 4 more times)',
                'Time to check on labyrinth.',
            ]);
        });

        it('stamps the count with the time of the last repeat', () => {
            appendLog(1_700_000_000_000, 'fn', 'x');
            appendLog(1_700_000_008_000, 'fn', 'x');
            const keys = Object.keys(readLogAsObject());
            expect(keys).toHaveLength(2);
            expect(new Date(1_700_000_008_000).toLocaleString()).toBe(keys[1].slice(0, keys[1].lastIndexOf('.')));
        });

        it('does not merge the same text from another caller', () => {
            appendLog(1_700_000_000_000, 'a', 'x');
            appendLog(1_700_000_000_001, 'b', 'x');
            expect(Object.values(readLogAsObject())).toEqual(['x', 'x']);
        });

        it('writes the count when the log is read, without waiting for another line', () => {
            appendLog(1_700_000_000_000, 'fn', 'x');
            appendLog(1_700_000_000_001, 'fn', 'x');
            expect(Object.values(readLogAsObject())).toEqual(['x', '(same line 1 more time)']);
        });
    });

    describe('export keys', () => {
        it('gives the milliseconds three digits', () => {
            appendLog(1_700_000_000_005, 'fn', 'x');
            expect(Object.keys(readLogAsObject())[0]).toMatch(/\.005:fn$/);
        });
    });

    describe('writing', () => {
        it('keeps a line and gives it back', () => {
            appendLog(1_700_000_000_000, 'doBattle', 'On battle page.');
            flushLog();
            expect(readLogText()).toContain('doBattle\tOn battle page.');
        });

        it('does not write every line straight through to storage', () => {
            // The old buffer read, parsed, pruned, serialised and wrote the
            // whole log for every single line. Here the lines wait in memory
            // until a batch is worth writing, which is the whole point.
            for (let i = 0; i < 20; i++) appendLog(1_700_000_000_000 + i, 'fn', 'short line ' + i);
            const inStorage = Object.keys(sessionStorage)
                .filter(k => k.startsWith(STATE_KEY_PREFIX + 'Temp_Log') && !k.endsWith('Idx'))
                .map(k => (sessionStorage.getItem(k) ?? '').split('\n').length - 1)
                .reduce((a, b) => a + b, 0);
            expect(inStorage).toBeLessThan(20);
            flushLog();
            expect(Object.keys(readLogAsObject())).toHaveLength(20);
        });

        it('survives a line with newlines in it', () => {
            appendLog(1_700_000_000_000, 'fn', 'Troll:\n{\n "threshold": 0\n}');
            const out = readLogAsObject();
            expect(Object.values(out)[0]).toBe('Troll:\n{\n "threshold": 0\n}');
        });

        it('keeps a backslash a backslash', () => {
            appendLog(1_700_000_000_000, 'fn', 'C:\\path\\n not a newline');
            expect(Object.values(readLogAsObject())[0]).toBe('C:\\path\\n not a newline');
        });
    });

    describe('the export shape', () => {
        it('is the one every existing debug-log reader expects', () => {
            const ms = 1_700_000_000_123;
            appendLog(ms, 'getRaidToFight', 'LoveRaid troll fight: 14');
            const key = Object.keys(readLogAsObject())[0];
            const d = new Date(ms);
            expect(key).toBe(d.toLocaleString() + '.' + d.getMilliseconds() + ':getRaidToFight');
        });

        it('keeps both lines when two land in the same millisecond', () => {
            appendLog(1_700_000_000_000, 'fn', 'first');
            appendLog(1_700_000_000_000, 'fn', 'second');
            const out = readLogAsObject();
            expect(Object.keys(out)).toHaveLength(2);
            expect(Object.values(out)).toEqual(['first', 'second']);
        });

        it('is in order, oldest first', () => {
            for (let i = 0; i < 5; i++) appendLog(1_700_000_000_000 + i, 'fn', 'line ' + i);
            expect(Object.values(readLogAsObject())).toEqual(['line 0', 'line 1', 'line 2', 'line 3', 'line 4']);
        });
    });

    describe('the ring', () => {
        it('drops the oldest chunk instead of failing when storage is full', () => {
            // Every write throws once, as a full sessionStorage does; the store
            // must make room and keep going rather than lose the log.
            // jsdom has no quota, so the full store is simulated: the first
            // three chunk writes are refused, as a real browser refuses them.
            const real = window.sessionStorage;
            let throwsLeft = 3;
            const stub: Storage = Object.create(Object.getPrototypeOf(real));
            Object.assign(stub, {
                getItem: (k: string) => real.getItem(k),
                removeItem: (k: string) => real.removeItem(k),
                clear: () => real.clear(),
                key: (i: number) => real.key(i),
                get length() { return real.length; },
                setItem: (k: string, v: string) => {
                    if (throwsLeft > 0 && k.startsWith(STATE_KEY_PREFIX + 'Temp_Log') && !k.endsWith('Idx')) {
                        throwsLeft--;
                        throw new DOMException('QuotaExceededError');
                    }
                    real.setItem(k, v);
                },
            });
            Object.defineProperty(window, 'sessionStorage', { value: stub, configurable: true });
            try {
                // Two full chunks first, so there is something older to drop.
                for (let i = 0; i < 4_000; i++) appendLog(1_700_000_000_000 + i, 'fn', 'x'.repeat(80) + i);
                expect(() => { appendLog(Date.now(), 'fn', 'after the refusals'); flushLog(); }).not.toThrow();
                expect(readLogText()).toContain('after the refusals');
            } finally {
                Object.defineProperty(window, 'sessionStorage', { value: real, configurable: true });
            }
        });

        /**
         * A quota error from another writer used to take the whole log through
         * cleanLogsInStorage -> clearLog. Measured on a real session: one such
         * error on an unrelated key at 09:34 left a log that began at 09:34,
         * five hours short of the run it was meant to document. The ring can
         * give ground in chunk-sized steps instead.
         */
        it('gives up its oldest chunks without losing the newest lines', () => {
            for (let i = 0; i < 8_000; i++) appendLog(1_700_000_000_000 + i, 'fn', 'x'.repeat(80) + i);
            appendLog(1_700_000_099_999, 'fn', 'the newest line');
            flushLog();
            const before = Object.keys(readLogAsObject()).length;

            const dropped = dropOldestChunks(2);

            expect(dropped).toBe(2);
            expect(Object.keys(readLogAsObject()).length).toBeLessThan(before);
            expect(readLogText()).toContain('the newest line');
        });

        it('reports nothing dropped when only the current chunk is left', () => {
            // The caller falls back to a full clear on this answer: the partial
            // path would free nothing and its retry would fail for the same
            // reason.
            appendLog(1_700_000_000_000, 'fn', 'one short line');
            flushLog();

            expect(dropOldestChunks(2)).toBe(0);
            expect(readLogText()).toContain('one short line');
        });

        it('holds far more than the 5000 lines of the old buffer', () => {
            // The reason for the rewrite: 5000 lines were 30 minutes.
            for (let i = 0; i < 20_000; i++) appendLog(1_700_000_000_000 + i, 'fn', 'a line of roughly average length ' + i);
            flushLog();
            expect(Object.keys(readLogAsObject()).length).toBeGreaterThan(15_000);
        });
    });

    describe('taking over an old log', () => {
        it('carries the running session into the ring', () => {
            sessionStorage.setItem(STATE_KEY_PREFIX + 'Temp_Logging', JSON.stringify({
                '18/07/2026, 01:40:05.378:autoLoop': 'Mouse pause active, holding automation.',
                '18/07/2026, 01:40:06.406:logEvent': '[PIPE] tick=1 block=handleSeason ev=start',
            }));
            importLegacyLog();
            const values = Object.values(readLogAsObject());
            expect(values).toEqual([
                'Mouse pause active, holding automation.',
                '[PIPE] tick=1 block=handleSeason ev=start',
            ]);
            // and the old key is gone, so it is imported once, not on every load
            expect(sessionStorage.getItem(STATE_KEY_PREFIX + 'Temp_Logging')).toBeNull();
        });

        it('does nothing when there is no old log', () => {
            importLegacyLog();
            expect(readLogText()).toBe('');
        });
    });

    it('clearLog leaves nothing behind', () => {
        appendLog(Date.now(), 'fn', 'something');
        flushLog();
        clearLog();
        expect(readLogText()).toBe('');
    });
});

describe('LogStore deadlines (found in the 8.10.47 night log)', () => {
    beforeEach(() => { sessionStorage.clear(); clearLog(); });

    it('writes a single quiet line after a second, without waiting for the next one', () => {
        // The game runs the script in its own iframes. Such a context logs one
        // line and then says nothing -- and that line used to sit in memory
        // until the frame was unloaded, which was up to 53 minutes later.
        jest.useFakeTimers();
        try {
            appendLog(1_700_000_000_000, 'start', 'Not a game page (/), skipping init in this frame.');
            const written = () => Object.keys(sessionStorage)
                .filter(k => k.startsWith(STATE_KEY_PREFIX + 'Temp_Log') && !k.endsWith('Idx'))
                .map(k => sessionStorage.getItem(k) ?? '').join('');
            expect(written()).toBe('');
            jest.advanceTimersByTime(1000);
            expect(written()).toContain('skipping init in this frame');
        } finally {
            jest.useRealTimers();
        }
    });

    it('puts a late line back where it belongs in time', () => {
        appendLog(1_700_000_000_000, 'fn', 'first');
        flushLog();
        appendLog(1_700_000_009_000, 'fn', 'last');
        flushLog();
        // arrives now, but happened between the two
        appendLog(1_700_000_005_000, 'start', 'late from a frame');
        flushLog();
        expect(Object.values(readLogAsObject())).toEqual(['first', 'late from a frame', 'last']);
    });
});
