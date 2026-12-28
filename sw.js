/* Página: busca sempre a versão mais nova e usa a salva quando não há internet.
   Demais arquivos: responde com o que está salvo e atualiza em segundo plano. */
const PREFIXO = 'conexao-';
const CACHE = PREFIXO + 'v4';
const ARQUIVOS = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // um arquivo ausente não impede a instalação; só a página é obrigatória
      .then(c => Promise.all(ARQUIVOS.map((a, i) => i ? c.add(a).catch(() => {}) : c.add(a))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIXO) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function buscar(req, chave = req) {
  const res = await fetch(req);
  if (res.ok) {
    const copia = res.clone();
    const c = await caches.open(CACHE);
    await c.put(chave, copia);
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  const caminho = new URL(req.url).pathname;
  if (req.mode === 'navigate' && /\/(index\.html)?$/.test(caminho)) {
    // com internet lenta, não espera mais de 3 segundos se já houver uma versão salva
    e.respondWith((async () => {
      const rede = buscar(req, './');
      const salva = await caches.match('./');
      if (!salva) return rede;
      const limite = new Promise(r => setTimeout(r, 3000, salva));
      return Promise.race([rede.catch(() => salva), limite]);
    })());
    return;
  }

  e.respondWith((async () => {
    const salvo = await caches.match(req);
    const rede = buscar(req);
    if (!salvo) return rede;
    e.waitUntil(rede.catch(() => {}));
    return salvo;
  })());
});
