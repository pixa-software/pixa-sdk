# Changelog

Bu proje [Semantic Versioning](https://semver.org/) kullanır.

## 0.3.0-beta.0 — partner / satıcı katmanı (yayınlanmadı)

- `pixa.useSeller(id)`: istek atmayan satıcı görünümü; her isteğe `X-Pixa-Seller` başlığı eklenir, ana istemci başlıksız kalır.
- `pixa.partner`: `listAvailableIntegrations()`, `listSellers({ query })`, `getSeller(id)`.
- `seller.integration(platform)`: `setup(credentials)`, `status()`, `disconnect()`, `fetchProducts()`, `job(jobId)`;
  ana istemcide `seller_required` hatası.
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
