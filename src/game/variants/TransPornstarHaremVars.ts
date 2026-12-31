// Game-variant configuration for Trans Pornstar Harem.
// Provides domain-to-environment mapping, troll ID remapping, troll names,
// and quest data specific to the Trans Pornstar Harem game variant.

import { GameVariables } from "../gameVariableTypes";

export class TransPornstarHarem {
    static trollIdMapping = { 2: 1, 3: 2, 5: 3, 6: 4, 7: 5, 8: 6, 9: 7, 11: 8, 13: 9, 14: 10, 15: 11 };
    // One list per side adventure: Grooby, Hello Ladyboy, Adult Time. They
    // have no troll and no choices, so choices_adventure is 0 there as on the
    // main adventure.
    static sideAdventureWorlds = [[4], [10], [12]];
    static getEnv() {
        return {
            "www.transpornstarharem.com": { name: "TPH_prod", id: "hh_startrans", baseImgPath: "https://images.hh-content.com/startrans" },
            "nutaku.transpornstarharem.com": { name: "NTPH_prod", id: "hh_startrans", baseImgPath: "https://images.hh-content.com/startrans" }
        }
    }
    static getTrolls(_languageCode: string) {
        return ['Latest',
            'Ariel Demure',
            'Emma Rose',
            'Natalie Stone',
            'Janie Blade',
            'Nikki Nort',
            'Mistress Venom',
            'CEO Ramona',
            'Mama Bee',
            'Officer Jolie',
            'Ariel in Wonderland',
            'Rex & Kate'];
    }
    static getTrollGirlsId() {
        return [
            [['171883542', '229180984', '771348244'], [0], [0]],
            [['484962893', '879574564', '910924260'], [0], [0]],
            [['334144727', '667194919', '911144911'], [0], [0]],
            [['473470854', '708191289', '945710078'], [0], [0]],
            [['104549634', '521022556', '526732951'], [0], [0]],
            [['317800067', '542090972', '920682672'], [0], [0]],
            [['552252588', '577205682', '741311311'], [0], [0]],
            [['692804877', '984917842', '581358076'], ['397703278', '704166982', '483645616'], ['349968569', '970429531', '954328841']],
            [['544798094', '642536124', '905871499'], [0], [0]],
            [['696761717', '792492906', '985172897'], [0], [0]],
            [['143297211', '422420628', '623747740', '879372264'], [0], [0]],   // Rex & Kate (world 15)
        ];
    }

    static updateFeatures(envVariables: Partial<GameVariables>) {
        envVariables.isEnabledSpreadsheets = false;
    }
}