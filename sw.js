// Pages ko save karta hai taaki internet na ho tab bhi khulein
const CACHE = "unnati-v5";
const FILES = ["login.html", "auth.js", "advertise.html", "digital-pay.html", "expansion.html", "index.html", "legal.html", "loans.html", "profile.html", "raw-material.html", "savings.html", "transport.html", "style.css", "script.js", "manifest.json", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

// Pehle internet se lo, na mile to saved copy do
self.addEventListener("fetch", (e) => {
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
