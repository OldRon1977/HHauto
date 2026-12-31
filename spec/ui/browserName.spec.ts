import { readBrowserName } from "../../src/ui/browserName";

const named = (userAgent: string) => readBrowserName({ userAgent } as Navigator);

describe("readBrowserName", () => {
    it("Chrome", () => {
        expect(named('Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Mobile'))
            .toBe("chrome 112.0.0.0");
    });

    it("Samsung browser", () => {
        expect(named('Mozilla/5.0 (Linux; Android 12; SM-S515DL Build/QP1A.190711.020; wv) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/17.0 Chrome/98.0.4758.101 Mobile Safari/537.36'))
            .toBe("chrome 98.0.4758.101");
    });

    it("Firefox", () => {
        expect(named('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:123.0) Gecko/20100101 Firefox/123.0'))
            .toBe("firefox 123.0");
    });

    it("Edge", () => {
        expect(named('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Edg/122.0.0.0'))
            .toBe("edg 122.0.0.0");
    });

    it("Opera", () => {
        expect(named('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 OPR/108.0.0.0'))
            .toBe("opera 108.0.0.0");
    });

    it("Internet explorer", () => {
        expect(named('Mozilla/5.0 (Windows NT 10.0; Trident/7.0; rv:11.0) like Gecko'))
            .toBe("msie 11.0");
    });

    it("Safari", () => {
        expect(named('Mozilla/5.0 (iPhone14,6; U; CPU iPhone OS 15_4 like Mac OS X) AppleWebKit/602.1.50 (KHTML, like Gecko) Version/10.0 Mobile/19E241 Safari/602.1'))
            .toBe("safari 10.0");
    });

    it("Chrome on iOS", () => {
        expect(named('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1'))
            .toBe("chrome 120.0.6099.119");
    });

    it("Firefox on iOS", () => {
        expect(named('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/121.0 Mobile/15E148 Safari/605.1.15'))
            .toBe("firefox 121.0");
    });

    it("says so when Safari does not give its version", () => {
        expect(named('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1'))
            .toBe("safari (unknown full browser version)");
    });

    it("says so for an unknown user agent", () => {
        expect(named("SomethingElse/1.0")).toBe("(unknown browser name) (unknown full browser version)");
    });
});
