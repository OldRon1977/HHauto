import { STATE_KEY_PREFIX, stateRegistry } from '../../../src/core/state/stateRegistry';
import type { StateEntry } from '../../../src/core/state/stateRegistry';
import { displayHHPopUp, fillHHPopUp } from '../../../src/ui/HHPopup';
import {
    addEventsOnMenuItems,
    getMenuValues,
    preventKobanUsingSwitchUnauthorized,
    setMenuValues,
} from '../../../src/ui/menu/MenuSettings';

describe('MenuSettings', () => {
    let thousandsSeparator: string;
    let added: string[];

    /** Puts a setting of this spec into the registry and returns its key. */
    const register = (name: string, entry: Partial<StateEntry>): string => {
        const key = STATE_KEY_PREFIX + 'Setting_' + name;
        stateRegistry[key] = { storage: 'localStorage', HHType: 'Setting', ...entry };
        added.push(key);
        return key;
    };
    /** A value with a default and nothing stored: setDefaults() writes it. */
    const registerProbe = () => register('specProbe', { default: 'set' });

    beforeAll(() => {
        thousandsSeparator = (11111).toLocaleString().replace(/1+/g, '');
    });

    beforeEach(() => {
        document.body.innerHTML = '';
        localStorage.clear();
        sessionStorage.clear();
        added = [];
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        for (const key of added) delete stateRegistry[key];
        jest.restoreAllMocks();
    });

    const addMenuHtml = (inner: string) => {
        document.body.innerHTML = `<div id="sMenu">${inner}</div>`;
    };

    describe('setMenuValues', () => {
        it('does nothing when the menu is not in the DOM', () => {
            const probe = registerProbe();
            setMenuValues();
            expect(localStorage[probe]).toBeUndefined();
        });

        it('writes a Boolean stored value onto a checkbox', () => {
            const probe = registerProbe();
            const key = register('myToggle', { setMenu: true, valueType: 'Boolean', menuType: 'checked' });
            localStorage[key] = 'true';
            addMenuHtml('<input id="myToggle" type="checkbox">');

            setMenuValues();
            expect((document.getElementById('myToggle') as HTMLInputElement).checked).toBe(true);
            expect(localStorage[probe]).toBe('set');
        });

        it('shows the default of a value that was never stored', () => {
            register('fresh', { default: '42', setMenu: true, valueType: 'String', menuType: 'value' });
            addMenuHtml('<input id="fresh" type="text">');

            setMenuValues();
            expect((document.getElementById('fresh') as HTMLInputElement).value).toBe('42');
        });

        it('formats a Long Integer stored value into the input', () => {
            const key = register('bank', { setMenu: true, valueType: 'Long Integer', menuType: 'value' });
            localStorage[key] = '12345';
            addMenuHtml('<input id="bank" type="text">');

            setMenuValues();
            expect((document.getElementById('bank') as HTMLInputElement).value)
                .toBe('12' + thousandsSeparator + '345');
        });

        it('honours customMenuID', () => {
            const key = register('custom', {
                setMenu: true, valueType: 'String', menuType: 'value', customMenuID: 'customField',
            });
            localStorage[key] = 'abc';
            addMenuHtml('<input id="customField" type="text">');

            setMenuValues();
            expect((document.getElementById('customField') as HTMLInputElement).value).toBe('abc');
        });
    });

    describe('getMenuValues', () => {
        it('is skipped while the loadConfig popup is displayed', () => {
            const probe = registerProbe();
            addMenuHtml('');
            fillHHPopUp('loadConfig', 'title', 'content');
            displayHHPopUp();
            getMenuValues();
            expect(localStorage[probe]).toBeUndefined();
        });

        it('reads a Long Integer input back into storage without separators', () => {
            const probe = registerProbe();
            const key = register('bank', { getMenu: true, valueType: 'Long Integer', menuType: 'value' });
            localStorage[key] = '1';
            addMenuHtml('<input id="bank" type="text">');
            (document.getElementById('bank') as HTMLInputElement).value = '12' + thousandsSeparator + '345';

            getMenuValues();
            expect(localStorage[key]).toBe('12345');
            expect(localStorage[probe]).toBe('set');
        });

        it('invokes newValueFunction only when the value changed', () => {
            const changed = jest.fn();
            const unchanged = jest.fn();
            const a = register('a', {
                getMenu: true, valueType: 'String', menuType: 'value', newValueFunction: changed,
            });
            const b = register('b', {
                getMenu: true, valueType: 'String', menuType: 'value', newValueFunction: unchanged,
            });
            localStorage[a] = 'old';
            localStorage[b] = 'same';
            addMenuHtml('<input id="a" type="text"><input id="b" type="text">');
            (document.getElementById('a') as HTMLInputElement).value = 'new';
            (document.getElementById('b') as HTMLInputElement).value = 'same';

            getMenuValues();
            expect(localStorage[a]).toBe('new');
            expect(changed).toHaveBeenCalledTimes(1);
            expect(unchanged).not.toHaveBeenCalled();
        });
    });

    describe('preventKobanUsingSwitchUnauthorized', () => {
        beforeEach(() => { jest.useFakeTimers(); });
        afterEach(() => { jest.useRealTimers(); });

        it('reverts the switch when koban spending is not allowed', () => {
            document.body.innerHTML =
                '<input id="spendKobans0" type="checkbox">'
                + '<input id="buyCombat" type="checkbox" checked>';
            const buyCombat = document.getElementById('buyCombat') as HTMLInputElement;
            preventKobanUsingSwitchUnauthorized.call(buyCombat);
            jest.advanceTimersByTime(500);
            expect(buyCombat.checked).toBe(false);
        });

        it('keeps the switch on when koban spending is allowed', () => {
            document.body.innerHTML =
                '<input id="spendKobans0" type="checkbox" checked>'
                + '<input id="buyCombat" type="checkbox" checked>';
            const buyCombat = document.getElementById('buyCombat') as HTMLInputElement;
            preventKobanUsingSwitchUnauthorized.call(buyCombat);
            jest.advanceTimersByTime(500);
            expect(buyCombat.checked).toBe(true);
        });
    });

    describe('addEventsOnMenuItems', () => {
        it('persists checkbox changes into the storage and runs newValueFunction', () => {
            const onNewValue = jest.fn();
            const key = register('myToggle', {
                valueType: 'Boolean', menuType: 'checked', newValueFunction: onNewValue,
            });
            addMenuHtml('<input id="myToggle" type="checkbox">');

            addEventsOnMenuItems();
            const input = document.getElementById('myToggle') as HTMLInputElement;
            input.checked = true;
            input.dispatchEvent(new Event('change'));
            expect(onNewValue).toHaveBeenCalledTimes(1);
            // The storage of the tests keeps a boolean as it is.
            expect(localStorage[key]).toBe(true);
        });

        it('wires custom events declared on the entry', () => {
            const onClick = jest.fn();
            register('field', { events: { click: onClick } });
            addMenuHtml('<input id="field" type="text">');

            addEventsOnMenuItems();
            document.getElementById('field')!.dispatchEvent(new Event('click'));
            expect(onClick).toHaveBeenCalledTimes(1);
        });

        it('ignores entries whose element is missing from the DOM', () => {
            const key = register('ghost', { valueType: 'Boolean', menuType: 'checked' });
            addMenuHtml('');
            expect(() => addEventsOnMenuItems()).not.toThrow();
            expect(localStorage[key]).toBeUndefined();
        });
    });
});
