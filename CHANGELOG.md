# Changelog

Bu proje [Semantic Versioning](https://semver.org/) kullanır.

## 0.2.0 — ilk public sürüm

- Pixa Public API v1'in tamamı: 105 uç, tüm modeller OpenAPI tanımından tipli üretilir.
- `createPixaClient`: HTTP Basic (e-posta + API token), `baseUrl` verilmezse e-postadan otomatik çözümleme.
- Kaynaklara göre gruplu çağrılar (`pixa.orders.listOrders()`, `pixa.products...`), yanıt zarfı soyulur.
- `pixa.paginate()` ile liste uçlarında tüm sayfalar.
- Otomatik yeniden deneme: 429'da her metot, 5xx'te yalnız GET; `Retry-After` başlığına saygılı, üstel backoff.
- Tipli `PixaApiError`: `statusCode`, `code`, `requestId`, `operationId`, `retryAfter`, `details`.
- ESM + CJS + `.d.ts`; Node 18+ ve modern tarayıcılar.
