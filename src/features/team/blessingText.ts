// blessingText.ts -- reads the current blessings out of the display text of
// the get_girls_blessings answer.

import type { BlessingsResponse } from "../../game/girlBlessings";

export function parseBlessedTraits(response: BlessingsResponse): string[] {
    const traits: string[] = [];
    const active = response.active;
    if (!Array.isArray(active)) return traits;

    for (const blessing of active) {
        const desc = (blessing.description || '').toLowerCase();
        // Only count blessings that apply globally (not Love Labyrinth only)
        if (!desc.includes('bonus on all attributes') || desc.includes('labyrinth')) continue;

        if (desc.includes('eye color')) traits.push('eyeColor');
        if (desc.includes('hair color') || desc.includes('hair colour')) traits.push('hairColor');
        if (desc.includes('zodiac') || desc.includes('astrological') || (desc.includes('sign ') && !desc.includes('element'))) traits.push('zodiac');
        if (desc.includes('favourite position') || desc.includes('favorite position')) traits.push('position');
        // Measured 2026-09-11: "Rarity Legendary +25%" as a league blessing.
        if (desc.includes('rarity')) traits.push('rarity');
    }
    return traits;
}

/**
 * Parse the specific blessed trait values from the API response.
 * E.g. "Eye Color Golden" -> { eyeColor: "golden" }
 */
export function parseBlessedValues(response: BlessingsResponse): Record<string, string> {
    const values: Record<string, string> = {};
    const active = response?.active || [];
    if (!Array.isArray(active)) return values;

    for (const blessing of active) {
        const desc = (blessing.description || '');
        if (!desc.toLowerCase().includes('bonus on all attributes') || desc.toLowerCase().includes('labyrinth')) continue;

        // Extract from: <span class="blessing-condition">Eye Color Golden</span>
        const match = desc.match(/blessing-condition[^>]*>([^<]+)/i);
        if (!match) continue;
        const condition = match[1].trim();

        // An element blessing is read by parseBlessedElement.
        if (condition.toLowerCase().startsWith('eye color')) {
            values['eyeColor'] = condition.replace(/eye color\s*/i, '').trim().toLowerCase();
        } else if (condition.toLowerCase().startsWith('hair color') || condition.toLowerCase().startsWith('hair colour')) {
            values['hairColor'] = condition.replace(/hair colou?r\s*/i, '').trim().toLowerCase();
        } else if (condition.toLowerCase().startsWith('zodiac') || condition.toLowerCase().startsWith('astrological') || condition.toLowerCase().startsWith('sign')) {
            values['zodiac'] = condition.replace(/(?:zodiac|astrological)\s*(?:sign)?\s*/i, '').replace(/^sign\s*/i, '').trim().toLowerCase();
        } else if (condition.toLowerCase().startsWith('favourite position') || condition.toLowerCase().startsWith('favorite position')) {
            values['position'] = condition.replace(/favou?rite? position\s*/i, '').trim().toLowerCase();
        } else if (condition.toLowerCase().startsWith('rarity')) {
            values['rarity'] = condition.replace(/rarity\s*/i, '').trim().toLowerCase();
        }
    }
    return values;
}

export function parseBlessedElement(response: BlessingsResponse): string | undefined {
    const active = response.active;
    if (!Array.isArray(active)) return undefined;

    // Class names as the game's own element_data.flavor gives them
    // (measured 2026-09-11 on 24 girls): light is Submissive, psychic is
    // Voyeur.
    const elementMap: Record<string, string> = {
        'eccentric': 'fire', 'sensual': 'water', 'exhibitionist': 'nature',
        'physical': 'stone', 'playful': 'sun', 'dominatrix': 'darkness',
        'submissive': 'light', 'voyeur': 'psychic',
    };

    for (const blessing of active) {
        const desc = (blessing.description || '').toLowerCase();
        if (!desc.includes('bonus on all attributes') || desc.includes('labyrinth')) continue;
        if (!desc.includes('element')) continue;

        for (const [className, element] of Object.entries(elementMap)) {
            if (desc.includes(className)) return element;
        }
    }
    return undefined;
}
