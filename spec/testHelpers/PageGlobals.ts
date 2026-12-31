// The page's window as loose values, for globals src/game/gameWindow.ts does
// not declare and for values deliberately shaped unlike the declared type.
export const pageGlobals = unsafeWindow as unknown as Record<string, unknown>;
