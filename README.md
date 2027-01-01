# @pixasoftware/sdk

**Satıcılarınızı Pixa'ya bağlayın; ürünlerini alın, siparişlerini sitelerine yazın.**

`@pixasoftware/sdk`, Pixa Public API'nin resmi TypeScript/JavaScript istemcisidir. **Partner** hesapları bu SDK ile
kendi platformlarındaki satıcılar için Pixa'da hesap açar, satıcının e-ticaret sitesini bağlar ve ürünlerini tam
veriyle (varyant, stok, fiyat, marka, kategori, görsel) çeker, kendi kanallarında oluşan siparişi satıcının sitesine
yazar ve sonrasını (kargo, paket, iptal, iade) aynı yerden yürütür. Sipariş yazma bugün yalnız **Ticimax** için desteklenir. Satıcının API adresini, kimlik bilgisini saklamayı ya da
entegrasyonun teknik ayrıntısını bilmeniz gerekmez; SDK ve Pixa bunları sizin yerinize yönetir.

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6)
![Node](https://img.shields.io/badge/Node-18%2B-339933)
![Tarayıcı](https://img.shields.io/badge/Browser-ESM%20%2B%20CJS-f7df1e)
![npm](https://img.shields.io/npm/v/@pixasoftware/sdk)
![Lisans](https://img.shields.io/badge/License-MIT-blue)

---

## İçindekiler

- [Nasıl çalışır?](#nasıl-çalışır)
- [Kurulum](#kurulum)
- [5 dakikada başlangıç](#5-dakikada-başlangıç)
- [Adım adım partner akışı](#adım-adım-partner-akışı)
  1. [Bağlanma](#1-bağlanma)
  2. [Kurulabilir entegrasyonlar](#2-kurulabilir-entegrasyonlar)
  3. [Satıcı açma ve listeleme](#3-satıcı-açma-ve-listeleme)
  4. [Satıcı adına çalışma](#4-satıcı-adına-çalışma-useseller)
  5. [Entegrasyonu bağlama](#5-entegrasyonu-bağlama-durumunu-görme-kaldırma)
  6. [Ürünleri getirme](#6-ürünleri-getirme)
  7. [Sipariş yazma](#7-satıcının-sitesine-sipariş-yazma)
  8. [Sipariş sonrası: kargo, paket, iptal, iade](#8-sipariş-sonrası-kargo-paket-iptal-ve-iade)
  9. [Webhook](#9-webhook-değişiklikleri-size-bildirelim)
  10. [Kullanım özeti](#10-kullanım-özeti)
- [Hata kodları](#hata-kodları)
- [Güvenlik](#güvenlik)
- [Satıcı adına diğer API'ler](#satıcı-adına-diğer-apiler)
- [Genel kullanım: sayfalama, yeniden deneme, hız limiti](#genel-kullanım)
- [Geliştirme](#geliştirme)

---

## Nasıl çalışır?

```
 Partner (siz)                         Pixa
 ─────────────                         ────
 1. ilk istek            ───────────▶  Kimliğinizi ve IP'nizi doğrular (SDK API adresini kendisi bulur)
 2. sellers.create()     ───────────▶  Satıcı için Pixa hesabı açar (depo ve raf hazır)
 3. integrations.setup() ───────────▶  Bilgileri satıcının sitesinde dener, doğruysa bağlar
 4. fetchProducts()      ───────────▶  Ürünleri arka planda çeker, size bir iş numarası (jobId) döner
 5. job(jobId)           ◀───────────  İş bitince ürünleri sayfa sayfa verir
 6. createOrder()        ───────────▶  Siparişi satıcının Pixa hesabında açar ve sitesine yazar
 7. orders.*             ───────────▶  Kargo, paket, iptal ve iade işlemlerini siteye iletir
 8. webhook              ◀───────────  Sitede bir şey değişince adresinize bildirim gönderir
```

Dört kavram yeterli:

| Kavram | Anlamı |
|---|---|
| **Partner** | Siz. Pixa hesabınız partner olarak tanımlıdır; satıcılar adına işlem yapabilirsiniz. |
| **Satıcı** | Sizin platformunuzdaki mağaza. Kendi kodunuzla (`sellerRef`, ör. `MAGAZA-42`) tanımlarsınız; Pixa ayrıca bir `accountId` verir. İkisiyle de seçebilirsiniz. |
| **Entegrasyon** | Satıcının bağlı olduğu sistem (ör. Ticimax). Adlar `ResourceName` enum'undan gelir: `ResourceName.Ticimax`. |
| **İş (job)** | Uzun süren işlemler (ürün getirme) arka planda çalışır; `jobId` ile durumunu ve sonucunu sorarsınız. |

---

## Kurulum

```bash
npm install @pixasoftware/sdk
```

Node 18+ ya da modern bir tarayıcı gerekir. ESM, CommonJS ve TypeScript tipleri pakette hazırdır.

**Kimlik bilgileri:** Pixa panelinde **Hesabım > API Token** ekranından token alırsınız. Kimlik doğrulama e-posta + API
token ile yapılır. Token'ı koda gömmeyin, ortam değişkeninden okuyun.

**İzinli IP'ler (isteğe bağlı):** Panelde **Geliştiriciler** ekranındaki **İzin verilen IP'ler** listesine sunucu IP'lerinizi ekleyebilirsiniz
(en fazla 20). Liste boşsa IP kısıtı uygulanmaz; doluysa API istekleri yalnız listedeki IP'lerden kabul edilir.
Değişiklik en geç 5 dakika içinde geçerli olur. Liste Pixa API (ve bu SDK) isteklerine uygulanır.

---

## 5 dakikada başlangıç

Bir satıcı açıp Ticimax mağazasını bağlayan ve ürünlerini alan tam örnek:

```ts
import { createPixaClient, ResourceName, PixaApiError } from '@pixasoftware/sdk';

const pixa = createPixaClient({
  auth: { email: process.env.PIXA_EMAIL!, apiToken: process.env.PIXA_API_TOKEN! },
});

// 1) Hesabı doğrula
const me = await pixa.system.getCurrentUser();
console.log(me.data); // hesap bilgisi

// 2) Satıcı aç (sizin platformunuzdaki mağaza kodu ile)
await pixa.partner.sellers.create({ sellerRef: 'MAGAZA-42', companyTitle: 'Örnek Moda Ltd.' });

// 3) Satıcının Ticimax mağazasını bağla
const seller = pixa.useSeller('MAGAZA-42');
await seller.integrations.setup(ResourceName.Ticimax, {
  site: 'www.ornekmoda.com',
  ApiKey: process.env.TICIMAX_API_KEY,
  ssl: '1',
});

// 4) Ürünleri getirme işini başlat
const started = await seller.integrations.fetchProducts(ResourceName.Ticimax);
const jobId = started.data.jobId!;

// 5) İş bitene kadar bekle (10 sn arayla, en fazla ~10 dk), sonra ürünleri sayfa sayfa al
let job = await seller.integrations.job(jobId, { limit: 50 });
for (let i = 0; i < 60 && job.data.jobs[0].status == 'running'; i++) {
  await new Promise((r) => setTimeout(r, 10_000));
  job = await seller.integrations.job(jobId, { limit: 50 });
}
console.log(job.data.productsPagination); // { total, limit, offset, hasMore, nextOffset }
console.log(job.data.products);           // ürünler (tam veri)
```

Çalışır bir örnek: [`examples/partner-ticimax.mjs`](./examples/partner-ticimax.mjs)
(ortam değişkenleri: [`examples/.env.example`](./examples/.env.example)).

---

## Adım adım partner akışı

### 1. Bağlanma

```ts
const pixa = createPixaClient({ auth: { email, apiToken } });
const me = await pixa.system.getCurrentUser(); // hesap bilgisi
```

- API adresi girmezsiniz. SDK ilk istekte kimliğinizi doğrular, hesabınıza ait API adresini kendisi bulur ve saklar.
- Kimlik bilgileri yanlışsa ilk istek `unauthorized`, IP izinli değilse `ip_not_allowed` hatasıyla düşer.
- Hesabınızda izinli IP listesi varsa istekler yalnız bu IP'lerden kabul edilir (bkz. [Güvenlik](#güvenlik)).
- Adres bir kez bulunur ve istemci nesnesi yaşadıkça saklanır; sonraki istekler doğrudan API adresine gider.
  Kimlik ve IP kontrolü her istekte ayrıca yapılır.

### 2. Kurulabilir entegrasyonlar

Satıcılarınız için hangi sistemleri bağlayabileceğinizi ve her birinin istediği alanları listeler:

```ts
const available = await pixa.partner.availableIntegrations();
// [{ resourceName: 'Ticimax', fields: [{ key: 'site', required: true, secret: false }, ...] }]
```

Şu an partner kurulumunda desteklenen entegrasyon:

| Entegrasyon | Alan | Zorunlu | Açıklama |
|---|---|---|---|
| `ResourceName.Ticimax` | `site` | ✅ | Mağaza adresi, ör. `www.ornekmoda.com` |
| | `ApiKey` | ✅ | Ticimax web servis üye kodu. **Gizli**: hiçbir yanıtta geri dönmez. |
| | `ssl` | — | `'1'` ise mağazaya `https` ile bağlanılır. |

Yeni entegrasyonlar eklendikçe bu listede görünür; kodunuzu `availableIntegrations()` üzerinden kurarsanız değişiklik
gerekmez.

### 3. Satıcı açma ve listeleme

```ts
// Aç — sellerRef sizin kodunuzdur, partner içinde benzersiz olmalı
const created = await pixa.partner.sellers.create({ sellerRef: 'MAGAZA-42', companyTitle: 'Örnek Moda Ltd.' });
created.data; // { sellerRef, accountId, companyTitle, status, createdAt, integrations: [] }

// Tek satıcı
await pixa.partner.sellers.get('MAGAZA-42');

// Liste (arama + sayfalama)
const page = await pixa.partner.sellers.list({ q: 'MAGAZA', limit: 20, offset: 0 });
page.data;       // satıcılar; her birinde bağlı entegrasyonlar (integrations)
page.pagination; // { total, limit, offset, hasMore, nextOffset }
```

- `create` tekrar edilebilir: aynı `sellerRef` ikinci kez gönderilirse yeni satıcı açılmaz, mevcut satıcı döner
  (yeni açılışta HTTP 201, var olanda 200). Mevcut satıcı bozulmaz.
- Nadiren satıcı kaydedilir ama hazırlığı tamamlanamaz; bu durumda `seller_sync_pending` (503) döner. **Aynı
  `create` isteğini tekrar gönderin**: hazırlık yeniden denenir, tamamlanınca satıcı bilgisi döner.
- Yeni açılan satıcı listede hemen görünür. Satıcı adına ilk çağrılar (`useSeller`) birkaç saniye `seller_not_found`
  (404) alabilir; birkaç saniye bekleyip aynı isteği tekrar gönderin.

### 4. Satıcı adına çalışma: `useSeller`

```ts
const seller = pixa.useSeller('MAGAZA-42'); // sellerRef ya da accountId
```

`useSeller` **istek atmaz**; yalnızca bu satıcı adına çalışan bir görünüm döner. Bu görünümden yapılan her istek o
satıcının verisine gider; ana istemciniz (`pixa`) partner hesabınız olarak kalır.

### 5. Entegrasyonu bağlama, durumunu görme, kaldırma

```ts
await seller.integrations.setup(ResourceName.Ticimax, { site, ApiKey, ssl: '1' });
// → { resourceName: 'Ticimax', status: 'connected' }

await seller.integrations.status(ResourceName.Ticimax);
// → { resourceName: 'Ticimax', status: 'connected' | 'not_connected' }

await seller.integrations.disconnect(ResourceName.Ticimax);
// → bağlantı pasife alınır; satıcının verisi silinmez
```

- `setup` bilgileri **kaydetmeden önce** satıcının sitesinde dener. Bilgiler yanlışsa `invalid_credentials` (422)
  döner ve **hiçbir şey kaydedilmez**; satıcının varsa önceki çalışan bağlantısı olduğu gibi kalır.
- Aynı satıcıya `setup` tekrar çağrılırsa bilgiler güncellenir.
- Nadiren bilgiler kaydedilir ama satıcıya aktarılamaz; bu durumda `seller_sync_pending` (503) döner. **Aynı `setup`
  isteğini tekrar gönderin**; `connected` dönene kadar entegrasyonu bağlı saymayın. `disconnect` için de aynısı geçerli:
  `seller_sync_pending` (503) gelirse aynı isteği tekrar gönderin, `not_connected` dönene kadar kapatılmış saymayın.
- Tek entegrasyonla çalışıyorsanız kısayol kullanabilirsiniz:

  ```ts
  const ticimax = seller.integration(ResourceName.Ticimax);
  await ticimax.status();
  await ticimax.fetchProducts();
  ```

### 6. Ürünleri getirme

Ürün getirme satıcının katalog büyüklüğüne göre birkaç dakika sürebilir, bu yüzden arka planda çalışır:

```ts
const { data } = await seller.integrations.fetchProducts(ResourceName.Ticimax);
const jobId = data.jobId;

const job = await seller.integrations.job(jobId, { limit: 50, page: 1 });
job.data.jobs[0].status;      // 'running' | 'finished' | 'error'
job.data.products;            // iş bittiyse ürünler; sürüyorsa ya da hata aldıysa null
job.data.productsPagination;  // { total, limit, offset, hasMore, nextOffset }
```

- Durumu **10 saniyede bir** sorgulamanız yeterlidir; daha sık sorgulamak işi hızlandırmaz, hız limitinizi tüketir.
- Sonraki sayfa için `page` değerini artırın (`hasMore` `false` olana kadar).
- İş kaydı **24 saat** tutulur. Sonrasında ürünlere [satıcı adına ürün API'si](#satıcı-adına-diğer-apiler) ile ulaşırsınız.
- Satıcıda bağlantı yoksa `fetchProducts` `seller_not_connected` (409) döner; önce `setup` yapın.
- Ticimax'te stok kodu **ve** barkodu boş tek varyantlı ürün ile varyantı olmayan ürün içe alınmayabilir. Beklediğiniz ürün listede yoksa mağazada bu alanları kontrol edin.

**Ürün verisi** Pixa panelindeki "dışarı aktar" ile aynı kapsamdadır. Başlıca alanlar:

| Alan | İçerik |
|---|---|
| `id`, `uuid`, `name`, `sku`, `barcode` | Ürün kimliği |
| `price`, `salePrice`, `currency`, `vatRate` | Fiyat ve vergi |
| `realStock` | Stok |
| `brand` | Marka |
| `categories` | Kategoriler (`id`, `name`, `code`) |
| `images` | Görseller (Pixa CDN adresleriyle) |
| `variants` | Varyantlar: kendi barkod, SKU, stok, fiyat ve özellikleri (renk, beden…) |
| `filterValues` | Filtre/özellik değerleri |
| `fullDescription`, `shortDescription` | Açıklamalar |
| `desi`, `weight`, `width`, `height`, `length` | Kargo ölçüleri |

Bir alan satıcının sisteminde boşsa yanıtta da boş gelir (ör. görseli olmayan ürünlerde `images: []`).

### 7. Satıcının sitesine sipariş yazma

Ürün çekmeyle aynı biçimdedir: platformu `ResourceName` ile seçersiniz, gerisi her platformda aynıdır.
Bugün yalnız `ResourceName.Ticimax` desteklenir.

```ts
const seller = pixa.useSeller('MAGAZA-42');

const { data } = await seller.integrations.createOrder(ResourceName.Ticimax, {
  purchaseNumber: 'SIPARIS-10001',    // sizin sipariş numaranız (tekil)
  customer: { name: 'Ad', surname: 'Soyad', email: 'alici@example.com' },
  shipmentAddress: { name: 'Ad', surname: 'Soyad', fullAddress: 'Mahalle, sokak, no', city: 'İstanbul', district: 'Kadıköy' },
  products: [{ barcode: '8680000000000', quantity: 1, salePrice: 900, taxRate: 10 }],
  cargoCompanyName: 'Aras Kargo',
  shippingAmount: 49.9,
  paymentType: 2,                     // 2 = kredi kartı, 8/9 = kapıda ödeme
});

data.target; // { platform: 'Ticimax', ok: true, orderId: '1234', message: '' }
```

**Adımlar**

1. Satırlara `fetchProducts` ile aldığınız ürünün (ya da varyantın) `barcode` veya `sku` değerini aynen yazın.
2. `createOrder` çağırın.
3. `data.target.ok` `true` ise sipariş sitededir. `false` ise Pixa'da kayıtlıdır: **aynı isteği tekrar gönderin** (`code` `target_not_written` hariç, bkz. Kurallar).
   Aynı `purchaseNumber` ikinci bir sipariş açmaz.

**Kurallar**

- E-posta, il ve ilçe zorunludur. `invoiceAddress` verilmezse teslimat adresi kullanılır.
- `data.target.code` `target_not_written` ise Pixa sunucunuz sipariş yazmayı henüz desteklemiyor: sipariş Pixa'da açılmıştır,
  siteye yazılmamıştır. **Tekrar göndermeyin**, Pixa desteğine başvurun.
- `salePrice` ödenen birim fiyattır (KDV dahil). İndirimi fiyata yansıtın.
- `cargoCompanyName` satıcının sitesinde tanımlı bir firmanın adıdır. Büyük/küçük harf ve "Kargo" eki önemsizdir.
  Vermezseniz satıcının entegrasyon ayarındaki firma kullanılır. Ayar da yoksa ya da ad bulunamazsa hata mesajı
  sitede tanımlı firmaları listeler.
- Para birimi yalnız TL'dir. Kapıda ödeme hizmet bedelini `serviceAmount` ile verin; sitede
  ödeme tutarına eklenir, sipariş toplamında ayrı görünmez.
- İlk istekte kontrol geçmezse **sipariş hiç oluşmaz** ve hata fırlatılır (`ORDER_ERROR_CODES`). Aynı numaranın
  tekrarında hata alırsanız sipariş Pixa'da kayıtlıdır: **yeni numara üretmeyin**, aynı numarayla tekrar deneyin.
- Ad ya da açık adres eksikse hata `bad_request` (400) olur.
- Sitede ya da Pixa'da iptal/iade edilmiş siparişin numarası yeniden kullanılamaz (400 ya da `data.target.ok = false`).
- Siparişi sonradan iptal ederseniz iptal siteye de iletilir (SDK ile kurulan bağlantıda kendiliğinden açıktır).

#### Sipariş yazma hata kodları

| `e.code` | HTTP | Ne oldu? |
|---|---|---|
| `email_required` | 422 | Geçerli müşteri e-postası yok |
| `address_incomplete` | 422 | İl ya da ilçe eksik |
| `price_required` | 422 | `salePrice` yok ya da sıfır |
| `price_invalid` | 422 | `salePrice` ikiden fazla ondalıklı |
| `variant_not_matched` | 422 | Bir satır sitedeki ürünle eşleşmedi |
| `quantity_invalid` | 422 | Ürün adedi geçersiz |
| `total_mismatch` | 422 | Toplam, kalemler ve kargo toplamından büyük |
| `cargo_company_missing` | 422 | Kargo firması adı verilmedi, ayar da yok |
| `cargo_company_not_matched` | 422 | Verilen adda kargo firması sitede yok |
| `currency_not_supported` | 422 | Para birimi TL değil |
| `target_platform_unsupported` | 400 | Bu platforma sipariş yazılamıyor |
| `seller_not_connected` | 409 | Satıcıda entegrasyon bağlı değil |
| `target_unavailable` | 409 | Satıcının sitesi yanıt vermedi; sipariş oluşmadı, tekrar deneyin |
| `order_in_progress` | 409 | Aynı numarayla bir istek sürüyor |
| `order_mismatch` | 409 | Bu numaralı sipariş farklı tutarda kayıtlı |
| `discount_not_supported` | 422 | Satır indirimi alanı gönderildi; indirimi `salePrice`'a yansıtın |
| `target_platform_source` | 400 | `targetPlatform`, `platform` alanıyla birlikte gönderildi |

### 8. Sipariş sonrası: kargo, paket, iptal ve iade

Bu işlemler yalnız `createOrder` ile **siteye yazdığınız** siparişlerde çalışır.

| Ne yapmak istiyorsunuz? | Çağrı (`seller.orders.…`) |
|---|---|
| Siparişin son halini, takip numarasını görmek | `getOrderFulfillment` |
| Hazırlanıyor / kargoda / teslim edildi bildirmek | `createOrderShipment` |
| Siparişi paketlere bölmek | `createOrderShipment` + `items` |
| Siparişin tamamını iptal etmek | `cancelOrders` |
| Bir kalemi ya da adedi, sebep seçerek iptal / iade etmek | `listOrderCancelReasons` → `cancelOrderItems` |
| Müşterinin sitede açtığı iade talebini görmek | `listReturns` |
| İade talebini onaylamak / reddetmek | `approveOrderReturn` / `rejectOrderReturn` |

İki kimlik gerekir: `createOrder` yanıtındaki `data.id` **sipariş kimliğidir** (aşağıda `id`). **Kalem kimliği**
(`orderProductId`) `getOrderFulfillment` yanıtındaki `items` listesinden gelir. Hiçbir çağrı para iadesi tetiklemez.

#### Siparişin durumunu okuma

Bilgi satıcının sitesinden canlı okunur:

```ts
const seller = pixa.useSeller('MAGAZA-42');
const { data } = await seller.orders.getOrderFulfillment({ path: { id } });
```

| Alan | İçerik |
|---|---|
| `stage` | `new`, `preparing`, `shipped`, `delivered`, `return_requested`, `returned`, `cancelled`, `other` |
| `cargoCompanyName`, `trackingNumber`, `trackingLink` | Siparişin kargo bilgisi; yoksa `null` |
| `items[]` | `orderProductId`, `barcode`, `sku`, `quantity` (sipariş adedi), `activeQuantity` (açık adet), `cancelledQuantity`, `cancelReasons` |
| `packages[]` | `packageId`, `cargoCompanyName`, `trackingNumber`, `trackingLink`, `orderProductIds` |

#### Kargo bildirimi

```ts
// Hazırlanıyor
await seller.orders.createOrderShipment({ path: { id }, body: { status: 'preparing' } });

// Kargoda (status vermezseniz de 'shipped' sayılır)
await seller.orders.createOrderShipment({
  path: { id },
  body: { status: 'shipped', cargoCompanyName: 'Aras Kargo', trackingNumber: 'TKP1', trackingLink: 'https://kargo.example.com/TKP1' },
});

// Teslim edildi
await seller.orders.createOrderShipment({ path: { id }, body: { status: 'delivered' } });
```

#### Paketlere bölme

Siparişin bir kısmı ayrı kutuda gidiyorsa `items` ekleyin. `quantity` vermezseniz kalemin tamamı paketlenir.

```ts
const parcel = await seller.orders.createOrderShipment({
  path: { id },
  body: { trackingNumber: 'TKP2', items: [{ orderProductId, quantity: 1 }] },
});
```

Yanıtta `trackingNumber`, `packageId`, `packageOrderId` ve `allItemsShipped` döner. `packageId` ile `packageOrderId`
değerlerini saklayın: bazı platformlarda her paket ayrı numara, hatta ayrı sipariş olur.

#### İptal

```ts
// Siparişin tamamı (sebep almaz, en fazla 100 sipariş)
const result = await seller.orders.cancelOrders({ body: [id] });
result.data; // { requested, cancelled, returned, skipped: [{ orderId, code }] }

// Kalem ve adet bazında, sebep seçerek
const reasons = await seller.orders.listOrderCancelReasons({ query: { targetPlatform: 'Ticimax' } });
await seller.orders.cancelOrderItems({
  path: { id },
  body: { reasonId: reasons.data[0].id, items: [{ orderProductId, quantity: 1 }] },
});
// data: { cancelledQuantity, remainingQuantity, returned }
```

- Sipariş **teslim edilmişse** aynı çağrılar iade olarak kaydedilir (`returned`, `stage: 'returned'`).
- Teslimden önce açık kalem kalmazsa sipariş Pixa'da da iptal edilir.
- İptal geri alınamaz.

#### Müşterinin açtığı iade talebi

Müşteri satıcının sitesinde iade talebi açtığında `stage: 'return_requested'` döner (webhook kuruluysa
`order.return_requested` bildirimi gelir).

```ts
// 1) İstenen ürün, adet ve sebep
const returns = await seller.orders.listReturns({ query: { orderId: id, onlyPending: true } });
// returnPlatformReason: sitedeki sebep, returnReason: müşteri notu
// Talepler Pixa'ya belirli aralıklarla aktarılır: stage anında görünür, listede belirmesi biraz sürebilir

// 2a) Onay: listelenen kalemler iade edilir, talebin kalanı reddedilmiş sayılır
await seller.orders.approveOrderReturn({ path: { id }, body: { items: [{ orderProductId, quantity: 1 }] } });

// 2b) Ret: sipariş teslim edilmiş durumuna döner; sebep sitede talebe yazılır (listReturns yanıtında returnNote)
await seller.orders.rejectOrderReturn({ path: { id }, body: { reason: 'Kullanılmış ürün' } });
```

`listReturns` yanıtındaki satırın `id` değeri `orderProductId`, `orderId` değeri sipariş kimliğidir.

#### Sipariş sonrası hata kodları

| `e.code` | HTTP | Ne oldu? |
|---|---|---|
| `order_not_found` | 404 | Sipariş bu satıcıda yok |
| `order_not_written_to_target` | 409 | Sipariş bir siteye yazılmamış; bu işlemler yalnız yazdığınız siparişlerde çalışır |
| `order_cancelled` | 409 | İptal edilmiş siparişte gönderim ya da kalem iptali yapılamaz |
| `status_conflict` | 409 | Sitedeki sipariş bu gönderime izin vermiyor (iade aşamasında, ya da zaten daha ileri bir aşamada) |
| `items_invalid` | 422 | `items` boş, 100'den uzun ya da aynı kalem iki kez |
| `item_not_found` | 422 | Kalem bu siparişin değil |
| `quantity_invalid` | 422 | Adet geçersiz ya da sitede açık adetten fazla |
| `status_invalid` | 422 | `status` `preparing`, `shipped` ya da `delivered` olmalı; paket yalnız `shipped` ile açılır |
| `tracking_invalid` | 422 | Takip numarası çok uzun ya da takip linki http(s) değil |
| `package_requires_tracking` | 422 | Bu platformda paket için takip numarası zorunlu |
| `reason_required` | 422 | `reasonId` gönderilmedi |
| `reason_invalid` | 422 | Sebep bu platformda tanımlı değil |
| `target_platform_required` | 422 | Sebep listesi için `targetPlatform` gönderin |
| `target_platform_unsupported` | 400 | Bu platform bu işlemi desteklemiyor |
| `return_pending` | 409 | Bekleyen iade talebi var; önce onaylayın ya da reddedin |
| `order_in_progress` | 409 | Aynı siparişte başka bir gönderi, iptal ya da iade işlemi sürüyor; biraz sonra tekrar deneyin |
| `return_not_requested` | 409 | Karar bekleyen iade talebi yok |
| `seller_not_connected` | 409 | Satıcıda entegrasyon bağlı değil |
| `target_rejected` | 502 | Site işlemi kabul etmedi; `e.message` sitenin gerekçesini taşır |
| `target_unavailable` | 502 | Site yanıt vermedi ya da sipariş sitede bulunamadı |

`target_unavailable` ve `target_rejected` sonrası tekrar denemeden önce `getOrderFulfillment` ile siparişin halini kontrol edin. Özellikle kısmi iptalde: sitenin yanıtı kaybolmuş olabilir; aynı isteği kontrol etmeden tekrar gönderirseniz ikinci bir adet daha iptal edilir.

`cancelOrders` yanıtında işlenemeyen siparişler `skipped` listesinde kodlarıyla döner (ör. `[{ orderId, code: 'return_pending' }]`); `cancelled` ve `returned` yalnız işlenenleri sayar.

#### Her platformda aynı kod

Sipariş sonrası çağrılar platformdan bağımsızdır; yalnız platform adı değişir. İptal sebeplerini her zaman `listOrderCancelReasons` ile alın (kimlik biçimi platforma göre değişir): yanıtta `freeText: true` ise `reasonId` olarak kendi metninizi de gönderebilirsiniz, `false` ise listeden seçin. Paket açarken takip numaranız varsa gönderin, geçerli numarayı yanıttan okuyun. Platformda olmayan bir özellik `target_platform_unsupported` döner.

#### Platforma göre kurallar

| Konu | Ticimax |
|---|---|
| İptal / iade sebebi | Zorunlu; satıcının sitesindeki listeden seçilir (`freeText: false`) |
| Komple iptal (`cancelOrders`) | Sebep almaz; sebep iletmek için tüm kalemlerle `cancelOrderItems` çağırın |
| Teslim sonrası iptal | İade olarak kaydedilir; sitede sipariş iade durumuna geçer, kalem satırları iptal görünür |
| Paket açma | Takip numarası zorunlu; açılan paket geri alınamaz |
| Kargo firması | `cargoCompanyName` sitede tanımlı bir firma olmalı; eşleşmezse hata mesajı tanımlı firmaları listeler |
| İade onayı / reddi | Karar bekleyen talep varken yapılır (`return_not_requested` aksi halde); talep beklerken iptal uçları `return_pending` döner. Ret sebebi sitede talebin cevabı olarak görünür. Sipariş durumu elle değiştirilmişse (talep kaydı yoksa) hangi ürünün istendiği bilinmez, tüm kalemler bekler görünür |

Yeni platform eklendiğinde çağrılar değişmez, bu tabloya kuralları eklenir.

### 9. Webhook: değişiklikleri size bildirelim

Webhook kurarsanız sitede bir şey değiştiğinde (kargo, iptal, iade talebi) adresinize bildirim gelir; sürekli sorgulamanız gerekmez.

**Kurulum:** `setup` çağrısına iki bilgi ekleyin. İkisi de **sizindir** ve her platformda aynıdır:

- `orderWebhookUrl`: bildirimleri alacağınız, internetten erişilebilen `https` adresiniz.
- `orderWebhookSecret`: **sizin ürettiğiniz** rastgele bir parola. Bildirimler bununla imzalanır.

```ts
await seller.integrations.setup(ResourceName.Ticimax, {
  site, ApiKey,                    // platforma özel bağlantı bilgileri
  orderWebhookUrl: 'https://ornek.com/pixa-webhook',
  orderWebhookSecret: process.env.WEBHOOK_SECRET!,
});
```

**Gelen istek** (`POST`, imza `X-Pixa-Signature` başlığında; kişisel veri taşımaz):

```json
{
  "event": "order.updated",
  "occurredAt": "2027-01-01T10:00:00.000Z",
  "data": {
    "accountId": "satıcının accountId değeri",
    "targetPlatform": "Ticimax",
    "orderId": 12345,
    "purchaseNumber": "SIPARIS-10001",
    "status": 1,
    "shippingName": "Aras Kargo",
    "shippingNumber": "TKP1",
    "cargoTrackingLink": null
  }
}
```

**Alıcı örneği** (Express). İmza **ham gövde** üzerinden doğrulanır; önce `JSON.parse` etmeyin:

```js
import express from 'express';
import { verifyWebhookSignature } from '@pixasoftware/sdk/webhook';

const app = express();

app.post('/pixa-webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const ok = verifyWebhookSignature(req.body, req.headers['x-pixa-signature'], process.env.WEBHOOK_SECRET);
  if (!ok) return res.status(401).end();

  res.status(200).end(); // önce yanıtlayın, işi sonra yapın
  const { event, data } = JSON.parse(req.body.toString('utf8'));
  // const seller = pixa.useSeller(data.accountId);
});
```

| `event` | Ne oldu | Ardından |
|---|---|---|
| `order.updated` | Durum ya da takip bilgisi değişti, sipariş iptal edildi | `getOrderFulfillment` |
| `order.return_requested` | Sitede iade talebi açıldı | `listReturns`, sonra onay / ret |
| `order.returned` | Sitede iade yapıldı | `listReturns` |
| `order.items_cancelled` | Sitede siparişin bir kısmı iptal edildi | `getOrderFulfillment` |

- Site taranarak bulunur; bildirim yaklaşık 2 saat içinde gelir.
- Sizin yaptığınız iptal, iade ve onaylar size bildirim olarak dönmez.
- 10 saniye içinde `2xx` dönmezseniz iki kez daha denenir. Yönlendirme (3xx) izlenmez.
- İade ve kısmi iptal bildirimleri sonraki turda yeniden gönderilir; aynı bildirim iki kez gelebilir. `order.updated`
  yeniden gönderilmez, bu yüzden açık siparişleri ara ara `getOrderFulfillment` ile de kontrol edin.
- Satıcının sitede doğrudan yaptığı iade ve kısmi iptalin Pixa'daki adetlere işlenmesi için webhook adresi tanımlı olmalıdır.

### 10. Kullanım özeti

Partner hesabınızın API kullanımını toplam ve satıcı bazında görürsünüz:

```ts
const usage = await pixa.partner.usage({ days: 30 });
usage.data;         // toplam istek / hata sayıları
usage.data.sellers; // satıcı bazında kırılım
```

---

## Hata kodları

Tüm hatalar `PixaApiError` olarak fırlatılır. `e.code` makine-okunur koddur; kararınızı ona göre verin.

```ts
try {
  await seller.integrations.setup(ResourceName.Ticimax, { site, ApiKey });
} catch (e) {
  if (e instanceof PixaApiError && e.code == 'invalid_credentials') {
    // Satıcıdan bilgileri kontrol etmesini isteyin
  }
}
```

| `e.code` | HTTP | Ne oldu? | Ne yapmalı? |
|---|---|---|---|
| `unauthorized` | 401 | E-posta ya da API token yanlış | Panelden token'ı kontrol edin |
| `ip_not_allowed` | 403 | İstek izinli IP listesinde olmayan bir IP'den geldi | IP'yi panelde **Geliştiriciler** ekranındaki listeye ekleyin |
| `partner_not_allowed` | 403 | Hesap partner olarak tanımlı değil | Pixa ile iletişime geçin |
| `seller_not_allowed` | 403 | Hesap partner değil ya da bu uç satıcı adına çağrılamaz | Partner hesabınızla, satıcı seçmeden çağırın |
| `seller_required` | — | `integration()` satıcı seçilmeden çağrıldı (istek atılmaz) | `pixa.useSeller(ref)` kullanın |
| `seller_not_found` | 404 | Bu `sellerRef` / `accountId` partnerinizde yok | Kodu kontrol edin ya da satıcıyı açın |
| `seller_ref_exists` | 409 | (Artık dönmüyor: `create` var olan satıcıyı döner; eski sürümlerle uyum için sabit duruyor) | — |
| `seller_ambiguous` | 409 | Değer birden çok satıcıya uyuyor (aynı `sellerRef` ya da bir satıcının `sellerRef`'i başkasının `accountId`'si) | Satıcıyı tekil `sellerRef` ya da `accountId` ile seçin |
| `seller_not_connected` | 409 | Satıcıda bu entegrasyon bağlı değil | Önce `setup` yapın |
| `unsupported_resource` | 400 | Bu entegrasyon partner kurulumunda yok | `availableIntegrations()` listesine bakın |
| `field_unavailable` | 400 | Gönderdiğiniz isteğe bağlı alan (ör. `orderWebhookUrl`) bu entegrasyonda henüz kullanılamıyor; hiçbir şey kaydedilmedi | Alanı göndermeden tekrar deneyin |
| `invalid_credentials` | 422 | Satıcının bilgileri entegrasyonda reddedildi; hiçbir şey kaydedilmedi | Satıcıdan doğru bilgileri isteyin |
| `seller_sync_pending` | 503 | Satıcı ya da kurulum kaydedildi ama hazırlığı tamamlanamadı | Aynı `sellers.create` / `setup` isteğini tekrar gönderin |
| `test_unavailable` | 502 | Satıcının sistemine şu an ulaşılamadı; hiçbir şey kaydedilmedi | Biraz sonra tekrar deneyin |
| `partner_unavailable` | 503 | Geçici sorun | Biraz sonra tekrar deneyin |
| `rate_limited` | 429 | Hız limiti aşıldı | `e.retryAfter` saniye bekleyin (SDK önce kendisi dener) |

Her hatada `e.requestId` bulunur; destek talebinde bu değeri paylaşmanız sorunu hızla bulmamızı sağlar. Kod sabitleri:
`PARTNER_ERROR_CODES`, `SESSION_ERROR_CODES`.

---

## Güvenlik

- **IP izni:** Panelde **Geliştiriciler** ekranındaki izinli IP listesine sunucu IP'lerinizi ekleyin (en fazla 20).
  Liste doluysa istekler yalnız bu IP'lerden kabul edilir; liste boşsa IP kısıtı yoktur. Partner hesabında listeyi
  doldurmanızı öneririz; liste satıcı hesaplarınıza da uygulanır.
- **Satıcı bilgileri:** Entegrasyon anahtarları (ör. Ticimax `ApiKey`) Pixa'da diğer entegrasyonlarla aynı biçimde
  saklanır ve hiçbir yanıtta geri dönmez. Bu bilgileri sizin tarafınızda saklamanız gerekmez.
- **Token:** API token'ınızı yalnız sunucu tarafında kullanın; tarayıcıya ya da istemci uygulamasına koymayın.
- **Veri ayrımı:** Her satıcının verisi ayrıdır; bir satıcı görünümünden yalnız o satıcının verisine erişilir.

---

## Satıcı adına diğer API'ler

`useSeller` görünümü Pixa Public API'nin tamamını o satıcı adına kullanmanızı sağlar:

```ts
const seller = pixa.useSeller('MAGAZA-42');

await seller.products.listProducts({ query: { limit: 50 } });
await seller.orders.listOrders({ query: { limit: 20 } });
await seller.inventory.listInventory({ query: { limit: 50 } });

for await (const p of seller.paginate(seller.products.listProducts, { query: { limit: 100 } })) {
  // tüm ürünler, sayfalar otomatik
}
```

Kaynaklar `pixa.<kaynak>.<işlem>()` biçimindedir; IDE tüm işlemleri ve parametreleri otomatik tamamlar:

| Kaynak | Örnek yetenekler |
|---|---|
| `products` | Ürün/varyant listeleme ve okuma, güncelleme, görsel/fiyat/stok geçmişi |
| `orders` | Sipariş listeleme ve okuma, kargo etiketi, paket, iptal ve iade |
| `inventory` | Stok okuma/güncelleme, düşük stok, stok hareketleri, depo ve raf |
| `pricing` | Fiyat okuma/güncelleme |
| `categories` | Kategori ve filtreler |
| `account` | Müşteriler, faturalar, tanımlar |
| `integrations` | Bağlı entegrasyonlar ve pazaryeri işlemleri |
| `system` | Kimlik (`getCurrentUser`) |

---

## Genel kullanım

### İstek ve yanıt biçimi
- İstek argümanları: `{ query: {...} }` (filtre/sayfalama), `{ path: {...} }` (yoldaki id), `{ body: {...} }` (gövde).
- Her çağrı şunu döner: `{ data, pagination?, count?, requestId?, raw }`. Yanıt zarfı SDK tarafından açılır.

### Otomatik sayfalama
```ts
for await (const order of pixa.paginate(pixa.orders.listOrders, { query: { limit: 100 } })) {
  // SDK sonraki sayfayı kendisi çeker
}
```

### Yeniden deneme
Varsayılan açıktır: **429** her istekte, **5xx** yalnız okuma isteklerinde yeniden denenir. `Retry-After` başlığına
uyulur, yoksa artan bekleme süresi kullanılır.
```ts
createPixaClient({
  auth,
  retry: { attempts: 2, baseDelayMs: 300, maxDelayMs: 5000 }, // varsayılan
  // retry: false,  // kapat
  timeoutMs: 30000, // istek zaman aşımı (opsiyonel)
});
```

### Hız limiti
Her hesap **dakikada 100 istek** gönderebilir. Yanıtlarda `X-RateLimit-Limit`, `X-RateLimit-Remaining` ve
`X-RateLimit-Reset` başlıkları döner. Limite takılmamak için:
- İş durumunu 10 saniyeden sık sorgulamayın.
- Tek tek kayıt istemek yerine liste uçlarını `paginate()` ile kullanın.
- Daha yüksek limit gerekiyorsa developers@pixasoftware.com adresine yazın.

### İzleme
```ts
createPixaClient({ auth, onRequestId: (id, ctx) => log(ctx.operationId, id, ctx.ok) });
```

---

## Geliştirme

> Node 18+ gerekir (`nvm use 20`).

```bash
npm install
npm run generate     # API tanımından tipli istemciyi üretir
npm run typecheck
npm run build        # dist (ESM + CJS + .d.ts)
npm test
```

- API tanımı: `spec/openapi.v1.json` (`/api/public/openapi.json` ile aynı). Değişince `npm run generate`.
- Elle yazılan katmanlar: `src/client.ts` (istemci, oturum, yeniden deneme, sayfalama, hatalar) ve `src/partner.ts`
  (partner ve satıcı işlemleri).
- `ResourceName` listesi `scripts/gen-resource-name.mjs` ile üretilir (`src/resource-name.gen.ts`).
- Sözleşme kontrolü: `npm run contract` (çevrimdışı), `npm run contract:live` (salt-okunur, canlı).

## Sürümleme
Semver kullanılır; API `/v1` ile uyumludur. 1.0'a kadar (0.x) minor sürüm kırıcı değişiklik içerebilir; bu değişiklikler
CHANGELOG'da **Kırıcı** diye işaretlenir. 0.3.0'da `resolveUrl` seçeneği kaldırıldı: 0.2'de bu seçeneği verenler silmeli,
SDK adresi artık kendisi bulur.
Değişiklikler: [CHANGELOG.md](./CHANGELOG.md).

## Destek
- Geliştirici iletişimi: developers@pixasoftware.com
- Hata ve öneriler: [GitHub Issues](https://github.com/pixa-software/pixa-sdk/issues)
- API referansı: hesabınızın API adresinde `/api/public/reference`

## Lisans
[MIT](./LICENSE) © Pixa Software
