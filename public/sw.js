/* TeamTalk service worker — instalação como PWA e página offline.
 * Não armazena mensagens nem respostas da API em cache: dados corporativos
 * auditados não devem ficar persistidos no dispositivo. */
const CACHE = "tt-shell-v1";
const SHELL = ["/offline.html", "/icons/icon-192.png", "/icons/logo.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") return;
  event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});

/* Push com o app fechado (próxima entrega): exibirá apenas aviso genérico. */
self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("TeamTalk", {
      body: "Você tem uma nova mensagem no TeamTalk",
      icon: "/icons/icon-192.png",
      tag: "tt-new-message",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/conversas"));
});
