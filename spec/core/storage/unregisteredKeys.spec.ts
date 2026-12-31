/**
 * Access to localStorage keys outside the registry: another script's key is
 * read as it is, and a retired value of this script is deleted by its name.
 */
import { deleteRetiredValue, readForeignText } from '../../../src/core/storage/unregisteredKeys';

describe('readForeignText', () => {
    beforeEach(() => { localStorage.clear(); });

    it('reads the text under another script\'s key', () => {
        localStorage.setItem('OtherScript.list', '[1,2]');
        expect(readForeignText('OtherScript.list')).toBe('[1,2]');
    });

    it('null without the key', () => {
        expect(readForeignText('OtherScript.list')).toBeNull();
    });
});

describe('deleteRetiredValue', () => {
    beforeEach(() => { localStorage.clear(); });

    it('deletes the prefixed key and leaves the others', () => {
        localStorage.setItem('HHAuto_Temp_oldValue', '1');
        localStorage.setItem('HHAuto_Temp_keptValue', '2');
        localStorage.setItem('Temp_oldValue', '3');

        deleteRetiredValue('Temp_oldValue');

        expect(localStorage.getItem('HHAuto_Temp_oldValue')).toBeNull();
        expect(localStorage.getItem('HHAuto_Temp_keptValue')).toBe('2');
        expect(localStorage.getItem('Temp_oldValue')).toBe('3');
    });
});
