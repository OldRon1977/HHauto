// Game-variant configuration for Gay Pornstar Harem.
// Provides domain-to-environment mapping, troll ID remapping, troll names,
// and quest data specific to the Gay Pornstar Harem game variant.

export class GayPornstarHarem {
    static spreadsheet = 'https://docs.google.com/spreadsheets/d/1kVZxcZZMa82lS4k-IpxTTTELAeaipjR_v1twlqW5vbI'; // Cuervos & Sandor
    // The world of each troll, read from the world of its girls on the
    // pre-battle pages. Worlds 3, 4, 5, 8, 9, 12, 14 and 15 belong to side
    // adventures (adventures_data on /adventures.html), which have no troll.
    static trollIdMapping = { 2: 1, 6: 2, 7: 3, 10: 4, 11: 5, 13: 6, 16: 7, 17: 8, 18: 9 };
    // One list per side adventure: Falcon, French Twinks, Carnal+, Peter Fever,
    // Adult Time, Hot House, Next Door Studios, Active Duty. All have no
    // choices, so choices_adventure is 0 there as on the main adventure.
    static sideAdventureWorlds = [[3], [4], [5], [8], [9], [12], [14], [15]];
    static getEnv() {
        return {
            "www.gaypornstarharem.com": { name: "GPSH_prod", id: "hh_stargay", baseImgPath: "https://images.hh-content.com/stargay" },
            "nutaku.gaypornstarharem.com": { name: "NGPSH_prod", id: "hh_stargay", baseImgPath: "https://images.hh-content.com/stargay" }
        }
    }

    static getTrolls(_languageCode: string) {
        return ['Latest',
            'Tristan Hunter',
            'Jimmy Durano',
            'Lucca Mazzi',
            'Andrew Stark',
            'Sean Duran & Bryce Evans',
            'Trojan Pierce Paris',
            'Ryan Rose',
            'Pol Prince',
            'Alex Chandler'];
    }

    static getTrollGirlsId() {
        return [
            [['780402171', '374763633', '485499759'], [0], [0]],
            [['290465722', '524315573', '970767946'], [0], [0]],
            [['127881092', '680366759', '836998610'], [0], [0]],
            [['182117271', '446246345', '712652761'], [0], [0]],
            [['284712878', '913932535', '352737504'], [0], [0]],
            [['268000414', '809099695'], [0], [0]],
            [['578185725', '582322108', '695550243'], [0], [0]],
            [['316283043', '856464976', '619419056'], [0], [0]],
            [['989673496', '252475963', '476863611', '745221800'], [0], [0]],   // Alex Chandler (world 18)
        ];
    }

    static updateFeatures(_envVariables: any) {
    }
}