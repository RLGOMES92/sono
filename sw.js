/* ============================================================
   Service Worker — Registro de Sono
   Estratégia: cache-first para o app shell (funciona 100% offline
   depois da primeira visita), com atualização em segundo plano
   (stale-while-revalidate) pra sempre pegar a versão mais nova
   assim que houver internet.
   ============================================================ */

// Suba este número toda vez que publicar uma mudança relevante:
// isso força o navegador a baixar os arquivos novos e descartar o cache antigo.
const CACHE_VERSION = 'v1';
const CACHE_NAME = `registro-de-sono-${CACHE_VERSION}`;

// Arquivos essenciais para o app abrir offline.
// Ajuste os caminhos se o seu index.html não estiver na raiz.
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-192-maskable.png',
  './icons/icon-512-maskable.png'
];

// ---------- INSTALL: baixa e guarda o app shell ----------
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()) // ativa a nova versão imediatamente
  );
});

// ---------- ACTIVATE: apaga caches de versões antigas ----------
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((nomes) =>
      Promise.all(
        nomes
          .filter((nome) => nome.startsWith('registro-de-sono-') && nome !== CACHE_NAME)
          .map((nome) => caches.delete(nome))
      )
    ).then(() => self.clients.claim()) // assume o controle das abas já abertas
  );
});

// ---------- FETCH: cache-first + atualização em segundo plano ----------
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Só intercepta GET — deixa POST/PUT etc passarem direto pra rede
  if (request.method !== 'GET') return;

  // Ignora chamadas de outras origens que não devem ser cacheadas
  // (ex: chamadas de API dinâmicas, se você adicionar Supabase depois)
  const url = new URL(request.url);
  const mesmaOrigem = url.origin === self.location.origin;

  event.respondWith(
    caches.match(request).then((respostaCache) => {
      const buscarERenovar = fetch(request)
        .then((respostaRede) => {
          // Só guarda no cache respostas válidas e da mesma origem
          if (mesmaOrigem && respostaRede && respostaRede.status === 200) {
            const clone = respostaRede.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return respostaRede;
        })
        .catch(() => {
          // Sem internet e sem cache: se for navegação de página, cai no index.html
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return respostaCache;
        });

      // Cache-first: responde na hora com o que já tem salvo, e atualiza por trás
      return respostaCache || buscarERenovar;
    })
  );
});

// ---------- Permite forçar atualização imediata a partir da página ----------
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
