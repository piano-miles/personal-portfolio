// Offline fallback: every request goes to the network first; the cache only answers when offline.
// The small site shell is cached on install; images and PDFs are cached as they are viewed.
// When adding a new CSS/JS/font file, add it to SHELL.
const CACHE = "site";
const NETWORK_TIMEOUT = 3000; // ms before falling back to a cached copy on a stalled connection
const SHELL = [
    "/",
    "/styles.css",
    "/script.js",
    "/fonts/inter-latin.woff2",
    "/favicon/favicon.svg",
    "/favicon/favicon-96x96.png",
    "/favicon/favicon.ico",
    "/icons/artstation.svg",
    "/icons/github.svg",
    "/icons/linkedin.svg",
    "/icons/scratch.svg",
    "/icons/webgl.svg",
    "/icons/youtube.svg",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(CACHE)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting()),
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
            event.waitUntil(
                caches.open(CACHE).then((cache) => cache.put(request, copy)),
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
