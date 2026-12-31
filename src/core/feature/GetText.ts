// GetText.ts -- how a feature gets a text it shows. The texts are in
// ui/i18n/, which a feature may not import, so the caller hands the function in.

/** The text of a label in the player's language, by its id in the language files. */
export type GetText = (labelId: string) => string;
