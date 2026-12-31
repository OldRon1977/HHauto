// browserName.ts -- the browser's name and version, read from its user agent,
// for the debug log.

/** What Chrome and Firefox call themselves on iOS, without a "Version/". */
const IOS_NAMES = new Map<string | undefined, string>([["crios", "chrome"], ["fxios", "firefox"]]);

/**
 * "<browser> <version>", e.g. "chrome 120.0.6099.130". Knows Chrome, Firefox,
 * Safari, Opera (OPR), Edge and IE/Trident.
 */
export function readBrowserName(nav: Navigator): string {
    const ua = nav.userAgent;
    const match = ua.match(/(opera|chrome|crios|safari|firefox|fxios|Edg|msie|trident(?=\/))\/?\s*([\d\.]+)/i);
    let name = match?.[1].toLowerCase();
    name = IOS_NAMES.get(name) ?? name;
    let version: string | undefined = match?.[2];
    const opera = name === "chrome" ? ua.match(/\bOPR\/([\d\.]+)/) : null;

    if (name === "trident") {
        name = "msie";
        version = /\brv[ :]+([\d\.]+)/.exec(ua)?.[1];
    } else if (opera) {
        name = "opera";
        version = opera[1];
    } else if (name === "safari") {
        version = ua.match(/version\/([\d\.]+)/i)?.[1];
    }

    return `${name || "(unknown browser name)"} ${version || "(unknown full browser version)"}`;
}
