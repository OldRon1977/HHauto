/** Stores what is to be spent before the rest the way the script keeps it in the player's browser. */
export function storeSpendingPlan(points: Record<string, number>): void {
    sessionStorage.setItem("HHAuto_Temp_paranoiaSpendings",
        JSON.stringify({ dataType: "Map", value: Object.entries(points) }));
}

export function removeSpendingPlan(): void {
    sessionStorage.removeItem("HHAuto_Temp_paranoiaSpendings");
}
