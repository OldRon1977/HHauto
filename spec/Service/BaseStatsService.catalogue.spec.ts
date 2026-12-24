// The script's own calculation of a fully developed girl against the
// catalogue's level-750 values, whose formula was measured on 689 real girls
// (data/girls/README.md).

import { BaseStatsService } from '../../src/Service/BaseStatsService';
import { CatalogueGame, catalogueGirls } from '../testHelpers/GirlCatalogue';

describe('BaseStatsService -- fully developed girls of the catalogue', () => {
    it.each<CatalogueGame>(['hh', 'ph', 'ch', 'gpsh', 'tpsh'])('%s: every girl from level 1 to her level-750 values', (game) => {
        const wrong = catalogueGirls(game).filter(g => {
            const full = BaseStatsService.baseCaracs(
                { level: 1, graded: 0, nb_grades: g.nb_grades }, [g.carac1, g.carac2, g.carac3], 'full');
            return Math.abs(full.carac1 - g.carac1_750) > 0.005
                || Math.abs(full.carac2 - g.carac2_750) > 0.005
                || Math.abs(full.carac3 - g.carac3_750) > 0.005;
        });
        expect(catalogueGirls(game).length).toBeGreaterThan(900);
        expect(wrong.map(g => g.id_girl)).toEqual([]);
    });
});
