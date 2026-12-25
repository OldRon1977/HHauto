/** Stores the number of owned girls the way the script keeps it in the player's browser. */
export function storeHaremSize(count: number, ageSeconds = 0): void {
    localStorage.setItem("HHAuto_Temp_HaremSize",
        JSON.stringify({ count, count_date: Date.now() - ageSeconds * 1000 }));
}

/** The stored number, undefined when none is stored. */
export function storedHaremSize(): number | undefined {
    const text = localStorage.getItem("HHAuto_Temp_HaremSize");
    return text === null ? undefined : (JSON.parse(text) as { count: number }).count;
}
