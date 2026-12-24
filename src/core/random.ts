// random.ts
//
// The one place that draws random numbers.

/** A whole number from min to max, both included. */
export function randomInterval(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1) + min);
}
