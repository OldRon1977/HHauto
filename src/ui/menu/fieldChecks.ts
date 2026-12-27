// fieldChecks.ts -- the check of the menu fields that accept only certain texts.
// A field that fails it turns red. It is stored all the same: whoever reads the
// value has to check it again.

/** By the id of the field: the message that turns it red, "" means fine. */
export type FieldValidators = Record<string, (value: string) => string>;

const findCheckedFields = () => document.querySelectorAll<HTMLInputElement>("div#sMenu input[pattern]");

/** Checks every field now and whenever the player types. */
export function bindFieldChecks(validators: FieldValidators): void {
    for (const field of findCheckedFields()) {
        // A pattern cannot say "no code twice", so the one field where a
        // repeat is ambiguous gets a second opinion before every check
        // (#1844). setCustomValidity feeds straight into checkValidity, so
        // the red below needs no special case.
        const validate = validators[field.id];
        const applyValidator = () => {
            if (validate) field.setCustomValidity(validate(field.value));
        };
        field.addEventListener("input", () => {
            field.style.backgroundColor = "";
            applyValidator();
            field.checkValidity();
        });
        field.addEventListener("invalid", () => { field.style.backgroundColor = "red"; });
        applyValidator();
        field.checkValidity();
    }
}

/** For values the script has written itself: no "input" event comes with them. */
export function recheckMenuFields(): void {
    findCheckedFields().forEach((field) => field.checkValidity());
}
