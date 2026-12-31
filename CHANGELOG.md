# Changelog

Bu proje [Semantic Versioning](https://semver.org/) kullanır.

## 0.5.0 — sipariş sonrası akış

- `orders.getOrderFulfillment`: hedef platformdaki aşama, kargo takibi, paketler, kalem bazında açık/iptal adet ve sebep.
- `orders.createOrderShipment`: hazırlanıyor / kargoda / teslim bildirimi; `items` ile kalemleri (adet bazında) ayrı pakete bölme; yanıtta `trackingNumber`, `packageId` ve `packageOrderId`.
- `orders.listOrderCancelReasons`, `orders.cancelOrderItems`: sebep seçerek adet bazında iptal ve iade. Sebep listesi yanıtında `freeText`: platform serbest metin kabul ediyor mu.
- Webhook olayları: `order.return_requested`, `order.returned`, `order.items_cancelled` (`order.updated`'a ek).
- `orders.approveOrderReturn`, `orders.rejectOrderReturn`: satıcının sitesinde açılan iade talebini onaylama ve reddetme; aşama `return_requested`. Teslim sonrası çağrı iade olarak kaydedilir (`returned: true`, aşama `returned`).
- Sipariş durumu webhook'u: kurulumda `orderWebhookUrl` ve `orderWebhookSecret`; `@pixasoftware/sdk/webhook` altında `verifyWebhookSignature`. Gövde `accountId` ve `targetPlatform` taşır.
- Sunucu sürümü bu uçları desteklemiyorsa çağrılar 404 döner.

## 0.4.1

- `createOrder`: sunucu `data.target` dönmezse (hedefe yazmayı desteklemiyor) SDK `data.target.ok = false`, `code = 'target_not_written'` ve açıklama döner.

## 0.4.0 — satıcının sitesine sipariş yazma

- `seller.integrations.createOrder(resourceName, order)` ve `seller.integration(resourceName).createOrder(order)`:
  sipariş satıcının Pixa hesabında açılır ve aynı istekte sitesine yazılır. Bugün yalnız `ResourceName.Ticimax`.
- `ORDER_ERROR_CODES`, `PartnerOrderInput`, `PartnerOrderResult`.
- `orders.createOrderManual`: yeni `targetPlatform` alanı. Verilmeyen istekler değişmez.
- Güncellenmemiş Pixa sunucusu `targetPlatform` alanını yok sayar: sipariş Pixa'da açılır, siteye yazılmaz, hata dönmez ve yanıtta `data.target` bulunmaz. `data.target` yoksa sipariş siteye yazılmamıştır; Pixa desteğine başvurun.

## 0.3.1 — README notu

- Ürün getirme bölümüne not: Ticimax'te stok kodu **ve** barkodu boş tek varyantlı ürün ile varyantı olmayan ürün içe alınmayabilir. Kodda ve API'de değişiklik yok.

## 0.3.0 — lab oturumu + partner / satıcı katmanı

- **Adres çözümleme:** `baseUrl` verilmezse SDK ilk istekte Pixa'ya `GET /api/public/resolve` atar ve dönen `baseUrl`'i
  cache'ler (tek uçuş; hata cache'lenmez). Pixa bu adımda e-posta ile API token'ı doğrular ve hesapta izinli IP listesi varsa
  istek IP'sini denetler. **Kırıcı:** `resolveUrl` seçeneği kaldırıldı (0.2'de `resolveUrl` verenler bu seçeneği silmeli).
- Oturum dışarı açılmaz: SDK ilk istekte oturumu kendisi açar. Oturum açılamazsa o istek `PixaApiError` ile düşer
  (`unauthorized`, `ip_not_allowed`, `no_droplet`; sabitler `SESSION_ERROR_CODES`).
- `baseUrl` açıkça verilirse (geriye uyum / lokal) droplet istekleri çözümlemesiz gider; partner uçları değişmez.
- `pixa.partner` (lab `/api/partner/v1`): `availableIntegrations()`, `sellers.list({ limit, offset, q })`, `sellers.get(ref)`,
  `sellers.create({ sellerRef, companyTitle })`; droplet: `usage({ days })` → `GET /partner/usage`.
- `sellers.create` ya da `setup` hazırlığı tamamlanamazsa `seller_sync_pending` (503) döner; aynı istek tekrar gönderilince hazırlık yeniden denenir.
- `pixa.useSeller(ref)`: istek atmayan satıcı görünümü; droplet isteklerine `X-Pixa-Seller` eklenir, ana istemci başlıksız kalır.
- `seller.integrations`: `setup(resourceName, credentials)` (PUT), `status(resourceName)`, `disconnect(resourceName)` → lab;
  `fetchProducts(resourceName)` (`market-task` gövdesinde `resourceName`), `job(jobId, { limit, page })` → droplet.
  `seller.integration(resourceName)` aynı uçlara bağlı kısayol; ana istemcide `seller_required` hatası.
- `platform` parametresi yerine `resourceName`; `ResourceName` enum'u (droplet ile birebir, yalnız string üyeler)
  `scripts/gen-resource-name.mjs` ile `src/resource-name.gen.ts`'e üretilir ve dışa verilir.
- Yeni hata kodları: `ip_not_allowed`, `partner_not_allowed`, `seller_ref_exists`, `unsupported_resource`, `partner_unavailable`
  (mevcutlar: `seller_required`, `seller_not_allowed`, `seller_not_found`, `seller_ambiguous`, `seller_not_connected`, `invalid_credentials`).
- `sellers.create` tekrar edilebilir: aynı `sellerRef` mevcut satıcıyı döner (409 `seller_ref_exists` artık dönmez; sabit uyum için duruyor). `disconnect` aktarılamazsa 503 `seller_sync_pending`.
- Kurulum bilgisi şifrelemesi yok; anahtarlar diğer entegrasyonlarla aynı biçimde saklanır, yanıtlarda dönmez.
- `PixaApiError.code` düz-string `error` gövdelerini de okur (`{ error: 'seller_not_found' }`).
- Yalnız origin verilen `baseUrl`'e (ör. `http://localhost:3000`) `/api/public/v1` eklenir.

## 0.2.0 — ilk public sürüm

- Pixa Public API v1'in tamamı: 105 uç, tüm modeller OpenAPI tanımından tipli üretilir.
- `createPixaClient`: HTTP Basic (e-posta + API token), `baseUrl` verilmezse e-postadan otomatik çözümleme.
- Kaynaklara göre gruplu çağrılar (`pixa.orders.listOrders()`, `pixa.products...`), yanıt zarfı soyulur.
- `pixa.paginate()` ile liste uçlarında tüm sayfalar.
- Otomatik yeniden deneme: 429'da her metot, 5xx'te yalnız GET; `Retry-After` başlığına saygılı, üstel backoff.
- Tipli `PixaApiError`: `statusCode`, `code`, `requestId`, `operationId`, `retryAfter`, `details`.
- ESM + CJS + `.d.ts`; Node 18+ ve modern tarayıcılar.
