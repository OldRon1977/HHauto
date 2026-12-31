import { logHHAuto, setBeforeLogHook } from '../../../src/core/log/log';
import { appendLog, clearLog, readLogAsObject } from '../../../src/core/log/logStore';

const NOW = 1_700_000_000_000;

const texts = () => Object.values(readLogAsObject());

describe('logHHAuto', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        jest.spyOn(console, 'log').mockImplementation(() => { });
        sessionStorage.clear();
        clearLog();
    });

    afterEach(() => {
        setBeforeLogHook(null);
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    it('stores a text as it is', () => {
        logHHAuto('a "quoted" line\nand a second one');

        expect(texts()).toEqual(['a "quoted" line\nand a second one']);
    });

    it('stores one object as JSON indented by two', () => {
        logHHAuto({ a: 1, b: 'x' });

        expect(texts()).toEqual(['{\n  "a": 1,\n  "b": "x"\n}']);
    });

    it('stores several arguments as a JSON array', () => {
        logHHAuto('a', 2);

        expect(texts()).toEqual(['[\n  "a",\n  2\n]']);
    });

    it('leaves out the way back of a circular object', () => {
        const loop: Record<string, unknown> = { a: 1 };
        loop.self = loop;

        expect(() => logHHAuto(loop)).not.toThrow();

        expect(texts()).toEqual(['{\n  "a": 1\n}']);
    });

    it('puts the name of the caller into the key', () => {
        // Called as a method, the stack says "at Object.namedCaller".
        const caller = { namedCaller() { logHHAuto('from a named method'); } };

        caller.namedCaller();

        const keys = Object.keys(readLogAsObject());
        expect(keys).toHaveLength(1);
        expect(keys[0]).toMatch(/:namedCaller$/);
    });

    it('names the nearest caller, not a method further up', () => {
        function namedCaller() { logHHAuto('from a function'); }
        const object = { outer() { namedCaller(); } };

        object.outer();

        const keys = Object.keys(readLogAsObject());
        expect(keys).toHaveLength(1);
        expect(keys[0]).toMatch(/:namedCaller$/);
    });

    it('runs the hook before the line', () => {
        setBeforeLogHook(() => appendLog(NOW, 'hook', 'held back line'));

        logHHAuto('the line');

        expect(texts()).toEqual(['held back line', 'the line']);
    });
});
