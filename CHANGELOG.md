# Changelog

Bu proje [Semantic Versioning](https://semver.org/) kullanır.

## 0.3.0 — lab oturumu + partner / satıcı katmanı

- **Oturum:** `baseUrl` verilmezse SDK Pixa'ya `POST /api/public/session`
  atar ve dönen `dropletUrl`'i cache'ler (tek uçuş; hata cache'lenmez). **Kırıcı:** eski `/api/public/resolve` çözümlemesi ve
  `resolveUrl` seçeneği kaldırıldı (0.2'de `resolveUrl` verenler bu seçeneği silmeli); `onResolve` artık `dropletUrl` ile çağrılır.
- `pixa.connect()`: oturumu açar, `{ dropletUrl, account, partner }` döner. Hatalar `PixaApiError`
  (`unauthorized`, `ip_not_allowed`, `no_droplet`; sabitler `SESSION_ERROR_CODES`).
- `baseUrl` açıkça verilirse (geriye uyum / lokal) droplet istekleri session'sız gider; partner uçları değişmez.
- `pixa.partner` (lab `/api/partner/v1`): `availableIntegrations()`, `sellers.list({ limit, offset, q })`, `sellers.get(ref)`,
  `sellers.create({ sellerRef, companyTitle })`; droplet: `usage({ days })` → `GET /partner/usage`.
- `sellers.create` hazırlığı tamamlanamazsa `seller_sync_pending` (503) döner; aynı istek tekrar gönderilince hazırlık yeniden denenir.
- `pixa.useSeller(ref)`: istek atmayan satıcı görünümü; droplet isteklerine `X-Pixa-Seller` eklenir, ana istemci başlıksız kalır.
- `seller.integrations`: `setup(resourceName, credentials)` (PUT), `status(resourceName)`, `disconnect(resourceName)` → lab;
  `fetchProducts(resourceName)` (`market-task` gövdesinde `resourceName`), `job(jobId, { limit, page })` → droplet.
  `seller.integration(resourceName)` aynı uçlara bağlı kısayol; ana istemcide `seller_required` hatası.
- `platform` parametresi yerine `resourceName`; `ResourceName` enum'u (droplet ile birebir, yalnız string üyeler)
  `scripts/gen-resource-name.mjs` ile `src/resource-name.gen.ts`'e üretilir ve dışa verilir.
- Yeni hata kodları: `ip_not_allowed`, `partner_not_allowed`, `seller_ref_exists`, `unsupported_resource`, `partner_unavailable`
  (mevcutlar: `seller_required`, `seller_not_allowed`, `seller_not_found`, `seller_ambiguous`, `seller_not_connected`, `invalid_credentials`).
- `PixaApiError.code` düz-string `error` gövdelerini de okur (`{ error: 'seller_not_found' }`).
- `/me` tipi: opsiyonel `partner?: { enabled, sellerCount }`.
- Yalnız origin verilen `baseUrl`'e (ör. `http://localhost:3000`) `/api/public/v1` eklenir.

## 0.2.0 — ilk public sürüm

- Pixa Public API v1'in tamamı: 105 uç, tüm modeller OpenAPI tanımından tipli üretilir.
- `createPixaClient`: HTTP Basic (e-posta + API token), `baseUrl` verilmezse e-postadan otomatik çözümleme.
- Kaynaklara göre gruplu çağrılar (`pixa.orders.listOrders()`, `pixa.products...`), yanıt zarfı soyulur.
- `pixa.paginate()` ile liste uçlarında tüm sayfalar.
- Otomatik yeniden deneme: 429'da her metot, 5xx'te yalnız GET; `Retry-After` başlığına saygılı, üstel backoff.
- Tipli `PixaApiError`: `statusCode`, `code`, `requestId`, `operationId`, `retryAfter`, `details`.
- ESM + CJS + `.d.ts`; Node 18+ ve modern tarayıcılar.
