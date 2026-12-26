// trollPage.ts
//
// The page before a troll fight (/troll-pre-battle.html).

/**
 * Whether the game lets the player fight this troll; undefined without an
 * answer. An open troll's page carries `var opponent_fighter` and shared.Hero,
 * a closed one is the 2 KB "Troll not available yet!" page without either
 * (both measured). The page is fetched, never navigated to: the script does
 * not even start on the closed one.
 */
export async function fetchTrollOpen(trollId: number): Promise<boolean | undefined> {
    try {
        const response = await fetch(`/troll-pre-battle.html?id_opponent=${trollId}`, { credentials: "same-origin" });
        const html = response.ok ? await response.text() : "";
        return html === "" ? undefined : /var\s+opponent_fighter\s*=/.test(html);
    } catch {
        return undefined;
    }
}
