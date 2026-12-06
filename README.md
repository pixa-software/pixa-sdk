# @pixasoftware/sdk

**Tek API — tüm satış kanalları.** Pixa; pazaryerlerini, e-ticaret altyapılarını, ERP'leri, e-fatura
sağlayıcılarını ve kargo firmalarını **tek bir çatı altında** birleştiren e-ticaret operasyon platformudur.
`@pixasoftware/sdk` bu platformun **Pixa Public API**'sine tipli, ergonomik erişim verir: siparişten ürüne, stok ve
**depo yönetiminden** faturaya kadar her şeyi **tek SDK** ile yönetin.

> _One API for every sales channel — orders, products, inventory, warehouse, invoicing and shipping across
> 75+ marketplace, e-commerce, ERP, e-invoice and cargo integrations._

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6)
![Node](https://img.shields.io/badge/Node-18%2B-339933)
![Tarayıcı](https://img.shields.io/badge/Browser-ESM%20%2B%20CJS-f7df1e)
![npm](https://img.shields.io/npm/v/@pixasoftware/sdk)
![Lisans](https://img.shields.io/badge/License-MIT-blue)

---

## Neden @pixasoftware/sdk?

- 🔌 **Tek entegrasyon, tüm kanallar** — Trendyol, Hepsiburada, Amazon, Shopify, WooCommerce… hepsini
  ayrı ayrı entegre etmek yerine Pixa'nın **birleşik modeli** üzerinden tek tip veriyle çalışırsınız.
- 🧩 **Tam tipli** — 105 uç ve tüm modeller OpenAPI spec'inden üretilir; IDE otomatik tamamlar, `any` yok.
- 📦 **Ergonomik** — `pixa.orders.listOrders(...)`; yanıt zarfı otomatik soyulur, `data` tipli döner.
- 🔁 **Dayanıklı** — otomatik yeniden deneme (429/5xx backoff), `pixa.paginate()` ile tüm sayfalar,
  tipli `PixaApiError` + `request_id`.
- 🌐 **Her yerde** — Node 18+ ve modern tarayıcı (ESM + CJS + `.d.ts`).

```ts
import { createPixaClient } from '@pixasoftware/sdk';

const pixa = createPixaClient({
  auth: { email: 'eposta@firma.com', apiToken: process.env.PIXA_API_TOKEN! },
});

// Trendyol, Hepsiburada, Shopify… fark etmez — tek tip sipariş akışı:
for await (const order of pixa.paginate(pixa.orders.listOrders, { query: { status: 4 } })) {
  const label = await pixa.orders.getOrderCargoLabel({ path: { id: order.id } }); // kargo etiketi
}
```

---

## Tek API ardında neler var?

Pixa aşağıdaki kanalları ve sistemleri **tek bir birleşik API** altında toplar. Siparişlerinizi,
ürünlerinizi ve stoğunuzu hangi kanaldan gelirse gelsin **aynı modelle** okur/yazarsınız.

### 🛒 Pazaryerleri
Trendyol · Hepsiburada · **Amazon** · N11 · Çiçeksepeti · PttAVM · Pazarama · İdefix · Beymen · Boyner ·
LC Waikiki · FLO · Modanisa · MediaMarkt · Temu · Farmazon · Ecza1

> **Amazon — uçtan uca:** 21 ülke pazaryerine kadar tek entegrasyon; **FBA** (Amazon deposundan
> gönderim + envanter senkronu), **Seller Flex** (kendi deposundan Amazon lojistiğiyle sevkiyat) ve
> **FBM** (satıcı gönderimli) modellerinin tamamı desteklenir.
> Resmi uygulama: [Amazon Selling Partner Appstore'da Pixa](https://sellercentral.amazon.com.tr/selling-partner-appstore/dp/amzn1.sp.solution.b2443509-ad59-4fd8-ba25-62ce71cec8fd?mons_sel_locale=en_GB)

### 🏬 E-ticaret altyapıları
Shopify · WooCommerce · İkas · Ticimax · T-Soft · IdeaSoft · OpenCart · Platinmarket · Faprika ·
Ficommerce · KPCMS · Agesoft · ShopPHP · Argenova · özel XML besleme

### 🧾 ERP & ön muhasebe
Logo (Tiger 3 · J-Guar · Logo · Bulut ERP) · Mikro · Nebim V3 · Dia · Paraşüt · BizimHesap · Sentez ·
Canias · Microsoft Dynamics AX · AS/400 · GizERP · Lexware Office · Billbee

### 🧾 E-Fatura / E-Arşiv
e-Logo · Uyumsoft · EDM · DigitalPlanet · QNB Finansbank (eFinans) · Logo e-Fatura · Trendyol e-Faturam ·
N11 Faturam

### 🚚 Kargo & gönderi
Yurtiçi Kargo · Aras Kargo · MNG · Sürat Kargo · PTT · Hepsijet · Sendeo · Scotty · Bolt · UPS · DHL ·
Ceva Logistics · Navlungo · Geliver · Kargola · Packupp · Bovo · Asil · Interline Express · PTS · UMT Logistic

### 📦 Fulfillment & 3PL
Oplog · Hepsilojistik · Carrtell

### 🏭 Pixa WMS — Depo yönetimi
Pixa'nın **kendi depo yönetimi**: çok depolu stok, raf ve raf-stok, stok hareketleri, iş emirleri,
depolar arası transfer ve sayım — hepsi aynı API üzerinden.

> _Katalog Pixa'nın belgelenmiş entegrasyonlarından türetilmiştir; yeni kanallar sürekli eklenir._

---

## SDK ile neler yapabilirsiniz?

Uçlar kaynaklara göre gruplanır — `pixa.<kaynak>.<operationId>()`:

| Kaynak | Örnek yetenekler |
|---|---|
| `pixa.orders` | Sipariş list/okuma, kargo etiketi, kargo değiştirme, iade/sevkiyat, sorun teşhisi (`diagnoseOrder`/`diagnoseCargo`) |
| `pixa.products` | Ürün/varyant list/okuma, güncelleme, katalog eşleşme teşhisi, görsel/fiyat/stok geçmişi |
| `pixa.inventory` | Stok okuma/güncelleme, düşük stok, stok hareketleri, **depo/raf** |
| `pixa.pricing` | Fiyat okuma/güncelleme |
| `pixa.categories` | Kategori & filtre |
| `pixa.account` | Müşteri, **fatura**, tanımlar, enum sözlüğü |
| `pixa.integrations` | Entegrasyon & pazaryeri yönetimi |
| `pixa.logs` | Log & ağ/işlem teşhisi |
| `pixa.questions` · `pixa.notifications` · `pixa.system` | Soru-cevap, bildirimler, kimlik (`/me`) |
| `pixa.partner` · `pixa.useSeller(id)` | Partner: satıcılar, satıcıya entegrasyon kurulumu (beta, aşağıya bakın) |

---

## Kurulum
```bash
npm install @pixasoftware/sdk
```

## Hızlı başlangıç
```ts
import { createPixaClient, PixaApiError } from '@pixasoftware/sdk';

const pixa = createPixaClient({
  // baseUrl opsiyonel: verilmezse e-postadan otomatik çözülür (aşağıya bakın)
  auth: { email: 'eposta@firma.com', apiToken: process.env.PIXA_API_TOKEN! },
});

const me = await pixa.system.getCurrentUser();        // me.data: UserContext
const orders = await pixa.orders.listOrders({ query: { limit: 5, status: 4 } });
console.log(orders.data, orders.pagination, orders.count);

const label = await pixa.orders.getOrderCargoLabel({ path: { id: 123 } }); // CargoLabel
```

## İstek/yanıt biçimi
- **İstek argümanları** OpenAPI'den gelir: `{ query: {...} }` (filtre/sayfalama), `{ path: {...} }` (yoldaki id),
  `{ body: {...} }` (POST/PUT gövdesi). IDE otomatik tamamlar.
- **Yanıt** zarfı soyulur; her çağrı şunu döner:
  ```ts
  { data: T, pagination?, count?, requestId?: string, raw: unknown }
  ```

## Kimlik doğrulama
HTTP Basic: **kullanıcı adı = e-posta**, **parola = API token** (Pixa panel > Hesabım > API Token).
Token asla loglanmaz.
```ts
createPixaClient({ auth: { email, apiToken } });
```
Token'ı koda gömmeyin; ortam değişkeninden okuyun (`process.env.PIXA_API_TOKEN`).

## baseUrl — opsiyonel (otomatik çözümleme)
`baseUrl` **opsiyoneldir.** Verilmezse SDK, ilk istekte e-postadan firmanın taban URL'ini `resolveUrl`'den
(varsayılan `https://lab.pixasoftware.com/api/public/resolve`) bir kez çözer ve cache'ler — müşterinin
firmaya özel API adresini bilmesine gerek kalmaz. E-posta URL'e konmaz; `Authorization: Basic` ile gönderilir.
```ts
// baseUrl vermeden (otomatik çözümleme):
const pixa = createPixaClient({ auth: { email, apiToken } });
// veya açıkça (çözümleme atlanır):
const pixa = createPixaClient({ baseUrl: 'https://<firma>.pixa.../api/public/v1', auth: { email, apiToken } });
// çözülen baseUrl'i saklamak isteyen uygulama:
createPixaClient({ auth, onResolve: (url) => cacheIt(url) });
```

## Partner kullanımı (beta)
Partner hesapları, kendilerine bağlı **satıcılar** adına çalışır. Satıcı bağlamı her istekte
`X-Pixa-Seller: <id>` başlığıyla taşınır; bunu elle eklemezsiniz — `pixa.useSeller(id)` görünümü ekler.
```ts
const pixa = createPixaClient({ auth: { email, apiToken } });

const me = await pixa.system.getCurrentUser();          // me.data.partner?: { enabled, sellerCount }
const available = await pixa.partner.listAvailableIntegrations(); // [{ platform, fields: [{ key, required }] }]
const sellers = await pixa.partner.listSellers({ query: { sellerRef: 'S-1', limit: 20, offset: 0 } });
sellers.data; sellers.total;                             // [{ accountId, sellerRef, companyTitle, integrations }]
await pixa.partner.getSeller(1234);

// Satıcı görünümü: İSTEK ATMAZ; aynı API, her isteğe X-Pixa-Seller eklenir. Ana istemci başlıksız kalır.
const seller = pixa.useSeller(1234);
await seller.products.listProducts({ query: { limit: 50 } }); // tüm kaynaklar + paginate çalışır

const ticimax = seller.integration('Ticimax');
await ticimax.setup({ site: '...', apiKey: process.env.TICIMAX_API_KEY }); // { platform, status: 'connected' }
await ticimax.status();                                  // { platform, status: 'connected' | 'not_connected' }
const { data } = await ticimax.fetchProducts();          // data.jobId
await ticimax.job(data.jobId);                           // GET /integrations/jobs?jobId=... (finished ≠ ürünler yüklendi)
await ticimax.disconnect();
```
- `integration()` yalnız satıcı görünümündedir; ana istemcide istek atmadan `PixaApiError` (`code: 'seller_required'`) fırlatır.
- `job()` durumu `finished` ise **tetikleme tamamlanmıştır**; ürünlerin/verinin yüklendiği garanti değildir.
  Sonucu ilgili uçla doğrulayın (ör. `fetchProducts` sonrası `seller.products.listProducts(...)`).
- `useSeller()` hem Pixa `accountId` hem partnerin `sellerRef` kodunu kabul eder. Aynı `sellerRef` birden çok
  satıcıda tanımlıysa istek `seller_ambiguous` (409) ile reddedilir; o satıcıyı `accountId` ile seçin.
- Partner hata kodları (`e.code`): `seller_required`, `seller_not_allowed` (403), `seller_not_found` (404),
  `seller_ambiguous` (409), `seller_not_connected` (409), `invalid_credentials` (422). Sabitler: `PARTNER_ERROR_CODES`.
- Uçtan uca örnek: [`examples/partner-ticimax.mjs`](./examples/partner-ticimax.mjs) (ortam değişkenleri: `examples/.env.example`).
- Lokal sunucu: `baseUrl: 'http://localhost:3000'` gibi yalnız origin verilirse SDK `/api/public/v1` yolunu ekler.

## Otomatik sayfalama
```ts
for await (const order of pixa.paginate(pixa.orders.listOrders, { query: { limit: 100, status: 4 } })) {
  // SDK bir sonraki sayfayı otomatik çeker (pagination.hasMore/nextOffset)
}
```

## Yeniden deneme (retry/backoff)
Varsayılan açık: **429 her metotta**, **5xx yalnız GET/idempotent** uçlarda (POST/PUT 5xx'te tekrar edilmez).
`Retry-After` başlığına saygılıdır; aksi halde üstel backoff + jitter.
```ts
createPixaClient({
  baseUrl, auth,
  retry: { attempts: 2, baseDelayMs: 300, maxDelayMs: 5000 }, // varsayılan
  // retry: false,   // tamamen kapat
  timeoutMs: 30000,  // istek zaman aşımı (opsiyonel)
});
```

## Hata yönetimi
```ts
try {
  await pixa.orders.diagnoseOrder({ path: { id: 999 } });
} catch (e) {
  if (e instanceof PixaApiError) {
    e.statusCode; // 404
    e.code;       // 'not_found' | 'rate_limited' | 'timeout' | 'network_error' | ...
    e.message; e.requestId; e.operationId;
    e.retryAfter; // 429'da beklenecek saniye
    e.details;    // API'nin ham hata nesnesi
  }
}
```

## Hız limiti (rate limit)
Pixa API'de her hesap **dakikada 100 istek** gönderebilir. Her yanıtta `X-RateLimit-Limit`,
`X-RateLimit-Remaining` ve `X-RateLimit-Reset` başlıkları döner. Limit aşılınca API **HTTP 429** ve
`Retry-After` başlığı döner; SDK bu durumda `Retry-After` kadar bekleyip isteği otomatik tekrarlar.
Tekrar sonrası da limit sürerse `PixaApiError` (`code: 'rate_limited'`, `retryAfter`, `details.how_to_fix`) fırlatılır.

Limite takılmamak için:
- Aynı veriyi sık aralıklarla yoklamayın (polling); sonucu önbelleğe alın.
- Tek tek kayıt istemek yerine liste uçlarını `pixa.paginate()` ile sayfalı kullanın.
- Daha yüksek limite ihtiyacınız varsa developers@pixasoftware.com adresine yazın.

## İzleme
```ts
createPixaClient({ baseUrl, auth, onRequestId: (id, ctx) => log(ctx.operationId, id, ctx.ok) });
```

---

## Geliştirme
> **Node 18+ ZORUNLU** (hey-api global `fetch`/`Headers` kullanır). Varsayılan Node 16 ise `nvm use 20`.
```bash
nvm use 20
npm install
npm run generate     # spec → generated/ (tipli client) + src/resources.gen.ts
npm run typecheck    # tsc --noEmit
npm run build        # dist (ESM + CJS + .d.ts)
npm test             # offline smoke + contract testleri
```

### Mimari
- **Kaynak:** `spec/openapi.v1.json` — Pixa Public API OpenAPI tanımı (canlı API'de `/api/public/openapi.json`).
- **Üretim:** `@hey-api/openapi-ts` → `generated/` (tipler + operationId adlı fonksiyonlar). HTTP: `fetch`.
- **Gruplama:** `scripts/gen-resources.mjs` → `src/resources.gen.ts` (`pixa.<kaynak>.<operationId>()`).
- **DX katmanı:** `src/client.ts` — `createPixaClient`, zarf soyma, retry/backoff, `paginate`, `PixaApiError`, `useSeller`.
- **Partner katmanı:** `src/partner.ts` — elle yazılır (partner uçları henüz spec'te yok).

### Spec güncelleme
API değiştiğinde `spec/openapi.v1.json` yenilenir → `npm run generate`. Sözleşme sapmasını
`npm run contract` (offline) ve `npm run contract:live` (salt-okunur, canlı) yakalar.

## Sürümleme
Semver; API `/v1` ile uyumlu. Kırıcı API değişikliği (`/v2`) → SDK major.

## Destek
- Hata ve öneriler: [GitHub Issues](https://github.com/pixa-software/pixa-sdk/issues)
- Geliştirici iletişimi: developers@pixasoftware.com
- API referansı: firmanıza özel API adresinizde `/api/public/reference`

## Lisans
[MIT](./LICENSE) © Pixa Software
