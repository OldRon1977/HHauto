// traits.ts -- Maps internal hex / image / unicode codes to human-readable
// trait names.
//
// The game stores girl traits as compact codes:
//   - eye_color1 / hair_color1: 3-character hex like "00F", "888", "F90"
//   - position_img: numbered image like "1.png" .. "12.png"
//   - zodiac: unicode glyph + name like "GLYPH Aries"
//
// The game's names for them, in the page language, are window.GT.colors
// (hex -> name) and window.GT.figures (array, index = position number);
// measured on the edit-team page, where window.GT.design carries neither.
// The runtime lookup comes first (covers patches that add new colors), the
// hardcoded English values from Tom-208's userscript reference after it.
//
// Used by: Module/TeamSelectionPopup.ts (the traits under each girl
// of a proposed team)

import { readGameTables } from '../../game/pageData';

// Hardcoded English fallback. Mirrors the Tom-208 userscript (gist
// a5c7065866fe1de5032aabbbd1ed9eff) which itself is reverse-engineered
// from window.GT.colors.
const COLOR_FALLBACK_EN: Record<string, string> = {
    'F99': 'Pink',
    'B06': 'Dark Pink',
    'F00': 'Red',
    'B62': 'Dark blond',
    'FFF': 'White',
    '321': 'Dark',
    '00F': 'Blue',
    'FF0': 'Blond',
    '0F0': 'Green',
    'XXX': 'Unknown',
    'A55': 'Brown',
    '000': 'Black',
    'CCC': 'Silver',
    'F0F': 'Purple',
    'F90': 'Orange',
    'EB8': 'Strawberry blonde',
    '888': 'Grey',
    'FD0': 'Golden',
    'D83': 'Bronze',
    '765': 'Ash brown',
};

// Position images don't have human-readable names server-side.
// The game presents them via window.GT.figures[1..12], which
// returns localized labels (e.g. "Doggy", "69", "Cowgirl"). When the
// runtime lookup fails we keep the bare number which is always accurate.
const POSITION_FALLBACK_PREFIX = 'Pose ';

/** Name of a hex color code (eye or hair). */
function colorName(hex: string): string {
    const upper = String(hex).toUpperCase();
    const runtime = readGameTables()?.colors;
    if (runtime && typeof runtime[upper] === 'string') return runtime[upper];
    return COLOR_FALLBACK_EN[upper] || '#' + upper;
}

/** Name of a position image (e.g. "2.png" or "2"). */
function positionName(value: string): string {
    const num = String(value).replace(/\.png$/i, '').trim();
    // Indexed by the position number as a string.
    const runtime = readGameTables()?.figures as unknown as Record<string, string> | undefined;
    if (runtime && typeof runtime[num] === 'string') return runtime[num];
    return POSITION_FALLBACK_PREFIX + num;
}

/** The zodiac string without its glyph prefix (e.g. unicode-glyph + " Aries"). */
function zodiacName(value: string): string {
    // Strip leading non-letter characters (glyph + variation selector + space)
    const cleaned = String(value).replace(/^[^A-Za-z]+/, '').trim();
    return cleaned || String(value);
}

/**
 * The four traits the team selection weighs, as one line under a
 * proposed girl: eyes, hair, zodiac, position. A trait the girl does not
 * carry is left out rather than shown as "?".
 */
export function traitLine(
    girl: { eyeColor?: string; hairColor?: string; zodiac?: string; position?: string },
    labels: { eyes: string; hair: string },
): string {
    const parts: string[] = [];
    if (girl.eyeColor) parts.push(`${labels.eyes} ${colorName(girl.eyeColor)}`);
    if (girl.hairColor) parts.push(`${labels.hair} ${colorName(girl.hairColor)}`);
    if (girl.zodiac) parts.push(zodiacName(girl.zodiac));
    if (girl.position) parts.push(positionName(girl.position));
    return parts.join(' &middot; ');
}
