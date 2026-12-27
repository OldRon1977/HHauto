// fieldChecks.ts -- the check of the menu fields that accept only certain texts.
// A field that fails it turns red through its "invalid" event.

export function recheckMenuFields(): void {
    document.querySelectorAll<HTMLInputElement>("div#sMenu input[pattern]").forEach((field) => field.checkValidity());
}
