// jsdom environment that hands the JSDOM instance to the tests as `jsdom`.
// window.location is non-configurable in jsdom, so a test cannot redefine it;
// MockHelper.mockDomain() moves the page to another URL with
// jsdom.reconfigure({ url }) instead.
const { TestEnvironment } = require('jest-environment-jsdom');

class JsdomEnvironment extends TestEnvironment {
    constructor(config, context) {
        super(config, context);
        this.global.jsdom = this.dom;
    }
}

module.exports = JsdomEnvironment;
