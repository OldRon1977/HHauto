/**
 * The test environment of scripts/mutation.mjs: tells the switches in the
 * mutated file which test is running, runs only the tests named in
 * HHAUTO_TESTS, and skips the rest of a file after its first failure.
 */
import JsdomEnvironment from "../spec/jsdom-environment.js";

function fullName(test) {
    const names = [];
    for (let node = test; node && node.name !== "ROOT_DESCRIBE_BLOCK"; node = node.parent) names.unshift(node.name);
    return names.join(" > ");
}

export default class MutationEnvironment extends JsdomEnvironment {
    constructor(config, context) {
        super(config, context);
        this.selected = process.env.HHAUTO_TESTS ? new Set(JSON.parse(process.env.HHAUTO_TESTS)) : null;
        this.hasFailed = false;
        this.global.__mTest = "";
    }

    handleTestEvent(event) {
        if (event.name === "test_start") {
            const name = fullName(event.test);
            if (this.hasFailed || (this.selected && !this.selected.has(name))) event.test.mode = "skip";
            this.global.__mTest = name;
        }
        if (event.name === "test_done" && event.test.errors.length > 0) this.hasFailed = true;
        if (event.name === "test_done" || event.name === "test_skip") this.global.__mTest = "";
    }
}
