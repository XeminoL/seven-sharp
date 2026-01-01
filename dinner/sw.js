const SHELF = "kitchen-1";
const THINGS = [
  "./",
  "index.html",
  "about.html",
  "privacy.html",
  "kitchen.css",
  "favicon.svg",
  "app.webmanifest",
  "shelf/cards.txt",
  "shelf/pace.json",
  ...["bargain", "cards", "chance", "dinner", "evening", "hands", "network", "pace", "recipe"].map((name) => `plan/${name}.js`),
  ...["clock", "cooking", "keep", "main", "make", "pasting", "score", "watch"].map((name) => `room/${name}.js`),
];

const stock = async () => {
  const shelf = await caches.open(SHELF);
  await shelf.addAll(THINGS.map((thing) => new Request(thing, { cache: "reload" })));
  await self.skipWaiting();
};

const tidy = async () => {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name !== SHELF).map((name) => caches.delete(name)));
  await self.clients.claim();
};

const fetchFresh = async (request) => {
  try {
    const answer = await fetch(request);
    if (answer.ok) (await caches.open(SHELF)).put(request, answer.clone());
    return answer;
  } catch {
    return (await caches.match(request, { ignoreSearch: true })) ?? Response.error();
  }
};

self.addEventListener("install", (event) => event.waitUntil(stock()));
self.addEventListener("activate", (event) => event.waitUntil(tidy()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method === "GET" && new URL(request.url).origin === location.origin) event.respondWith(fetchFresh(request));
});