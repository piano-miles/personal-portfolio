// Offline fallback: every request goes to the network first; the cache answers when offline or
// when the network stalls. On install, the homepage and the small assets it references (CSS, JS,
// fonts, icons) are cached; images and PDFs are cached as they are viewed.
// Asset URLs are read from the deployed HTML, so hashed filenames from the deploy pipeline
// (e.g. /static/styles.<hash>.css) need no changes here.
const CACHE = "site";
const NETWORK_TIMEOUT = 3000; // ms before falling back to a cached copy on a stalled connection
const SHELL_ASSET = /\.(css|js|woff2|svg|ico|png|webmanifest)$/i; // small files worth precaching

// Same-origin URLs referenced by an HTML or CSS document (href, src, srcset, url())
function referencedUrls(text, base) {
    const urls = new Set();
    const refs =
        /(?:href|src|srcset)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^"')]+)["']?\s*\)/gi;
    for (const [, attr, cssUrl] of text.matchAll(refs)) {
        for (const candidate of (attr || cssUrl).split(",")) {
            try {
                const url = new URL(candidate.trim().split(/\s+/)[0], base);
                if (url.origin === location.origin)
                    urls.add(url.origin + url.pathname);
            } catch {}
        }
    }
    return urls;
}

// Remove cached hashed assets that the current homepage (and its CSS) no longer references
async function pruneCache(html) {
    const cache = await caches.open(CACHE);
    const keep = referencedUrls(html, location.origin + "/");
    for (const url of [...keep].filter((u) => u.endsWith(".css"))) {
        const css = await cache.match(url);
        if (css)
            referencedUrls(await css.text(), url).forEach((u) => keep.add(u));
    }
    for (const request of await cache.keys()) {
        const { pathname } = new URL(request.url);
        const hashed =
            pathname.startsWith("/static/") || pathname.startsWith("/cdn-cgi/");
        if (hashed && !keep.has(location.origin + pathname))
            await cache.delete(request);
    }
}

self.addEventListener("install", (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(CACHE);
            const response = await fetch("/", { cache: "reload" });
            if (!response.ok)
                throw new Error(`Homepage returned ${response.status}`);
            const html = await response.clone().text();
            await cache.put("/", response);
            const assets = [
                ...referencedUrls(html, location.origin + "/"),
            ].filter((u) => SHELL_ASSET.test(new URL(u).pathname));
            // One missing asset shouldn't block offline support for everything else
            await Promise.allSettled(assets.map((u) => cache.add(u)));
            await self.skipWaiting();
        })(),
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        Promise.all([
            self.registration.navigationPreload?.enable(),
            caches
                .keys()
                .then((keys) =>
                    Promise.all(
                        keys
                            .filter((k) => k !== CACHE)
                            .map((k) => caches.delete(k)),
                    ),
                ),
        ]).then(() => self.clients.claim()),
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (
        request.method !== "GET" ||
        new URL(request.url).origin !== location.origin
    )
        return;

    const network = (async () => {
        const response =
            (await event.preloadResponse) || (await fetch(request));
        // Only cache complete, successful responses (not 404s or PDF range requests)
        if (response.status === 200) {
            const copy = response.clone();
            const isHomepage =
                request.mode === "navigate" &&
                new URL(request.url).pathname === "/";
            event.waitUntil(
                caches
                    .open(CACHE)
                    .then((cache) => cache.put(request, copy.clone()))
                    .then(() => isHomepage && copy.text().then(pruneCache)),
            );
        }
        return response;
    })();
    event.waitUntil(network.catch(() => {})); // keep refreshing the cache even if we answer from it

    event.respondWith(
        (async () => {
            let cached = await caches.match(request, {
                ignoreSearch: request.mode === "navigate",
            });
            if (
                !cached &&
                request.mode === "navigate" &&
                new URL(request.url).pathname === "/index.html"
            ) {
                cached = await caches.match("/");
            }
            if (!cached) return network;
            // Prefer the network, but don't make visitors on a stalled connection wait more than NETWORK_TIMEOUT
            const timeout = new Promise((resolve) =>
                setTimeout(() => resolve(cached), NETWORK_TIMEOUT),
            );
            return Promise.race([network.catch(() => cached), timeout]);
        })(),
    );
});
