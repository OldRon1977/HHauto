import { readRewardTypeFromData } from '../../src/game/rewardSlot';

describe("readRewardTypeFromData", function() {
    it("default", function() {
        expect(readRewardTypeFromData(undefined)).toBe('undetected');
        expect(readRewardTypeFromData({})).toBe('undetected');
        expect(readRewardTypeFromData({
            ico:null
        })).toBe('undetected');
        expect(readRewardTypeFromData({
            ico:'https://hh2.hh-content.com/pictures/items/B4.png'
        })).toBe('undetected');
    });
    it("Gifts", function() {
        expect(readRewardTypeFromData({
            ico:'https://hh2.hh-content.com/pictures/items/K4.png'
        })).toBe('gift');
        expect(readRewardTypeFromData({
            ico:'https://hh2.hh-content.com/pictures/items/K999.png'
        })).toBe('gift');
    });
    it("Potions", function() {
        expect(readRewardTypeFromData({
            ico:'https://hh2.hh-content.com/pictures/items/XP4.png'
        })).toBe('potion');
        expect(readRewardTypeFromData({
            ico:'https://hh2.hh-content.com/pictures/items/XP999.png'
        })).toBe('potion');
    });
    it("By type", function() {
        expect(readRewardTypeFromData({
            type:'soft_currency'
        })).toBe('soft_currency');
        expect(readRewardTypeFromData({
            type:'xp'
        })).toBe('xp');
        expect(readRewardTypeFromData({
            type:'ONE_TYPE'
        })).toBe('ONE_TYPE');
    });
});
