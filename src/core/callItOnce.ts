/** Wraps `fn` so that only the first call runs it. Every later call returns undefined. */
export function callItOnce<T>(fn: () => T): () => T | undefined {
    let isCalled = false;
    return () => {
        if (isCalled) return undefined;
        isCalled = true;
        return fn();
    };
}
