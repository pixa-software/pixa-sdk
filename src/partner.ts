// Partner / satıcı katmanı — ELLE YAZILMIŞTIR (partner uçları spec/openapi.v1.json'da yok).
//
// İki hedef vardır:
//  - LAB (panel, `labUrl` + /api/partner/v1): mevcut entegrasyonlar, satıcı kaydı, satıcıya entegrasyon
//    kurma/durum/kaldırma. Satıcı yolda taşınır (/sellers/{sellerRef}/...), başlık gerekmez.
//  - DROPLET (session'ın döndüğü dropletUrl): satıcı adına veri işleri (ürün çekme, iş durumu) ve partner
//    kullanım özeti. Satıcı bağlamı `X-Pixa-Seller: <sellerRef | accountId>` başlığıyla taşınır;
//    bu başlığı `pixa.useSeller(ref)` görünümü ekler.
import { PixaApiError } from './errors';
import type { ResourceNameLike } from './resource-name.gen';

/** Satıcı bağlamını taşıyan HTTP başlığı (droplet istekleri). */
export const SELLER_HEADER = 'X-Pixa-Seller';

/** Partner katmanının döndürebileceği hata kodları (`PixaApiError.code`). */
export const PARTNER_ERROR_CODES = {
  /** Satıcı bağlamı gerekli (useSeller ile görünüm alınmadı / başlık yok). */
  sellerRequired: 'seller_required',
  /**
   * 403 — hesap partner değil ya da uç satıcı adına çağrılamaz (ör. `/usage`). Partnere bağlı olmayan satıcı için
   * sunucu bu kodu değil 404 `seller_not_found` döner.
   */
  sellerNotAllowed: 'seller_not_allowed',
  /** 404 — satıcı bulunamadı. */
  sellerNotFound: 'seller_not_found',
  /** 409 — değer birden çok satıcıya uyuyor (çift sellerRef ya da başka satıcının accountId'si); tekil değerle seçin. */
  sellerAmbiguous: 'seller_ambiguous',
  /** 409 — satıcının bu entegrasyonu bağlı değil. */
  sellerNotConnected: 'seller_not_connected',
  /** 409 — bu sellerRef ile satıcı zaten var. */
  sellerRefExists: 'seller_ref_exists',
  /** 422 — entegrasyon kimlik bilgileri geçersiz (hiçbir şey yazılmaz). */
  invalidCredentials: 'invalid_credentials',
  /** 400 — bu entegrasyon partner kurulumunda desteklenmiyor. */
  unsupportedResource: 'unsupported_resource',
  /** 400 — gönderilen isteğe bağlı alan bu entegrasyonda henüz kullanılamıyor (hiçbir şey yazılmaz). */
  fieldUnavailable: 'field_unavailable',
  /** 403 — istemci IP'si partnerin izinli listesinde değil. */
  ipNotAllowed: 'ip_not_allowed',
  /** 403 — hesap partner (ApiPartner) değil. */
  partnerNotAllowed: 'partner_not_allowed',
  /** 503 — partner/satıcı geçici olarak doğrulanamadı; yeniden deneyin. */
  partnerUnavailable: 'partner_unavailable',
  /** 503 — satıcı kaydedildi ama hazırlanması tamamlanamadı; aynı sellers.create isteğini tekrar gönderin. */
  sellerSyncPending: 'seller_sync_pending',
  /** 502 — satıcının sistemine şu an ulaşılamadı, bağlantı test edilemedi (hiçbir şey yazılmaz); yeniden deneyin. */
  testUnavailable: 'test_unavailable',
} as const;

export type PixaPartnerErrorCode = typeof PARTNER_ERROR_CODES[keyof typeof PARTNER_ERROR_CODES];

/** Kurulum formundaki bir alan (ör. Ticimax için site adresi, API anahtarı). */
export interface PartnerIntegrationField {
  key: string;
  required: boolean;
  /** Gizli alan (anahtar/şifre) — yanıtlarda geri dönmez. */
  secret?: boolean;
  [extra: string]: unknown;
}

/** Partnerin satıcılarına kurabileceği entegrasyon. */
export interface PartnerAvailableIntegration {
  resourceName: string;
  fields: PartnerIntegrationField[];
  [extra: string]: unknown;
}

/** Partnere bağlı satıcı hesabı. */
export interface PartnerSeller {
  sellerRef: string;
  /** Satıcının Pixa hesap kimliği (uuid). */
  accountId: string;
  companyTitle: string | null;
  status: 'active' | 'passive';
  createdAt: string;
  /** Bağlı entegrasyonların resourceName'leri. */
  integrations: string[];
  [extra: string]: unknown;
}

/** Satıcının bir entegrasyonunun bağlantı durumu. */
export interface PartnerIntegrationStatus {
  resourceName: string;
  status: 'connected' | 'not_connected';
  [extra: string]: unknown;
}

/** Session yanıtındaki partner özeti (yalnız partner hesaplarında dolu). */
export interface PartnerInfo {
  enabled: boolean;
  sellerCount: number;
}

/** Arka plan işi başlatan çağrıların yanıtı (ör. fetchProducts). */
export interface PartnerJobStart {
  jobId?: string | number;
  [extra: string]: unknown;
}

/** Sipariş adresi. `city` ve `district` hedef platforma yazarken zorunludur. */
export interface PartnerOrderAddress {
  name: string;
  surname?: string;
  company?: string;
  fullAddress: string;
  city: string;
  district: string;
  postalCode?: string;
  phoneNumber?: string;
  taxNumber?: string;
  taxOffice?: string;
}

/** Sipariş satırı. `barcode` ya da `sku` ürün çekmede dönen değerdir. */
export interface PartnerOrderLine {
  barcode?: string;
  sku?: string;
  name?: string;
  quantity: number;
  /** Ödenen birim fiyat, KDV dahil. */
  salePrice: number;
  taxRate: number;
}

/** createOrder() girdisi; her hedef platformda aynıdır. */
export interface PartnerOrderInput {
  /** Sizin sipariş numaranız; tekrar gönderim yeni sipariş açmaz. */
  purchaseNumber: string;
  customer: { name: string; surname?: string; email: string; phoneNumber?: string };
  shipmentAddress: PartnerOrderAddress;
  /** Verilmezse teslimat adresi kullanılır. */
  invoiceAddress?: PartnerOrderAddress;
  products: PartnerOrderLine[];
  /** Kargo firmasının adı (ör. 'Aras Kargo'); verilmezse satıcının entegrasyon ayarındaki firma. */
  cargoCompanyName?: string;
  shippingAmount?: number;
  shippingTaxRate?: number;
  /** 2 = kredi kartı, 4 = havale/EFT, 8 = kapıda nakit, 9 = kapıda kredi kartı. */
  paymentType?: number;
  /** Kapıda ödeme hizmet bedeli (yalnız paymentType 8/9). */
  serviceAmount?: number;
  note?: string;
}

/** createOrder() yanıtının data alanı. */
export interface PartnerOrderResult {
  purchaseNumber: string;
  id: number;
  target: {
    platform: string;
    /** false ise sipariş Pixa'da kayıtlı, hedefe yazılamamış: aynı isteği tekrar gönderin. */
    ok: boolean;
    orderId: string;
    message: string;
    /** Yalnız SDK üretir: 'target_not_written' — sunucu hedefe yazmayı desteklemiyor; tekrar göndermeyin. */
    code?: string;
  };
}

/** createOrder() hata kodları (`PixaApiError.code`). İlk istekte hata sipariş oluşmadığı anlamına gelir (order_in_progress hariç); aynı numaranın tekrarında sipariş
 * Pixa'da kayıtlıdır (hata mesajı bunu söyler): yeni numara üretmeyin. */
export const ORDER_ERROR_CODES = {
  emailRequired: 'email_required',
  addressIncomplete: 'address_incomplete',
  variantNotMatched: 'variant_not_matched',
  quantityInvalid: 'quantity_invalid',
  totalMismatch: 'total_mismatch',
  cargoCompanyMissing: 'cargo_company_missing',
  cargoCompanyNotMatched: 'cargo_company_not_matched',
  currencyNotSupported: 'currency_not_supported',
  targetPlatformUnsupported: 'target_platform_unsupported',
  targetUnavailable: 'target_unavailable',
  discountNotSupported: 'discount_not_supported',
  priceRequired: 'price_required',
  priceInvalid: 'price_invalid',
  targetPlatformSource: 'target_platform_source',
  /** 409 — bu numaralı sipariş farklı tutarda kayıtlı. */
  orderMismatch: 'order_mismatch',
  /** 409 — aynı sipariş numarasıyla bir istek sürüyor. */
  orderInProgress: 'order_in_progress',
} as const;

/** job() sayfalama seçenekleri (yalnız ürün getirme sonucunda kullanılır). */
export interface PartnerJobOptions {
  limit?: number;
  page?: number;
}

/** job() yanıtının data alanı. */
export interface PartnerJobResult {
  jobs: Array<{ jobId: string; status: 'running' | 'finished' | 'error'; lastMessage?: string | null; [extra: string]: unknown }>;
  counts: Record<string, number>;
  /** Ürün getirme işinde: bittiyse ürünler, sürüyor/hata ise null; başka işte alan yok. */
  products?: Array<Record<string, unknown>> | null;
  productsPagination?: Record<string, unknown>;
  note?: string | null;
  [extra: string]: unknown;
}

/** sellers.list() seçenekleri. */
export interface ListSellersOptions {
  limit?: number;
  offset?: number;
  /** sellerRef ön eki: bu değerle başlayan sellerRef'ler döner (firma adında arama yapmaz). */
  q?: string;
}

/** sellers.create() gövdesi. */
export interface CreateSellerInput {
  sellerRef: string;
  companyTitle?: string;
}

/** usage() seçenekleri. */
export interface PartnerUsageOptions {
  /** Geriye dönük gün sayısı. Varsayılan sunucuda 30. */
  days?: number;
}

/** Bir uç için istek sayısı. */
export interface PartnerUsageEndpoint {
  method: string;
  route: string;
  count: number;
  errors: number;
}

/** Toplam ya da satıcı bazında kullanım. */
export interface PartnerUsageTotals {
  totalRequests: number;
  errors: number;
  byEndpoint: PartnerUsageEndpoint[];
}

/** GET /partner/usage yanıtının data alanı. */
export interface PartnerUsage {
  days: number;
  total: PartnerUsageTotals;
  sellers: Array<PartnerUsageTotals & { sellerRef: string | null; accountId: string }>;
  [extra: string]: unknown;
}

/** Zarfı soyulmuş sonuç — client.ts'teki PixaResult ile aynı şekil (döngüsel import olmasın diye burada). */
export interface PartnerResult<T> {
  data: T;
  pagination?: any;
  count?: number;
  requestId?: string;
  raw: unknown;
}

/** `pixa.partner.sellers` — partnerin satıcı kaydı (lab). */
export interface PixaPartnerSellers {
  /** GET /api/partner/v1/sellers?limit&offset&q — `pagination` zarftan gelir. */
  list(options?: ListSellersOptions): Promise<PartnerResult<PartnerSeller[]>>;
  /** GET /api/partner/v1/sellers/{sellerRef} */
  get(sellerRef: string): Promise<PartnerResult<PartnerSeller>>;
  /** POST /api/partner/v1/sellers — tekrar edilebilir: aynı sellerRef mevcut satıcıyı döner (201 yeni, 200 var olan). */
  create(input: CreateSellerInput): Promise<PartnerResult<PartnerSeller>>;
}

/** `pixa.partner` — partner hesabının satıcı/entegrasyon kataloğu. */
export interface PixaPartner {
  /** GET /api/partner/v1/integrations/available (lab) */
  availableIntegrations(): Promise<PartnerResult<PartnerAvailableIntegration[]>>;
  readonly sellers: PixaPartnerSellers;
  /** GET /partner/usage?days= (droplet, satıcısız) — istek sayıları, toplam ve satıcı bazında. */
  usage(options?: PartnerUsageOptions): Promise<PartnerResult<PartnerUsage>>;
}

/** `seller.integrations` — satıcının entegrasyonları; resourceName her çağrıda verilir. */
export interface PixaSellerIntegrations {
  /** PUT /api/partner/v1/sellers/{ref}/integrations/{resourceName} (lab) — gövde { credentials }. */
  setup(resourceName: ResourceNameLike, credentials: Record<string, unknown>): Promise<PartnerResult<PartnerIntegrationStatus>>;
  /** GET /api/partner/v1/sellers/{ref}/integrations/{resourceName} (lab) */
  status(resourceName: ResourceNameLike): Promise<PartnerResult<PartnerIntegrationStatus>>;
  /** DELETE /api/partner/v1/sellers/{ref}/integrations/{resourceName} (lab) */
  disconnect(resourceName: ResourceNameLike): Promise<PartnerResult<PartnerIntegrationStatus>>;
  /** POST /integrations/market-task (droplet) — gövde { resourceName, action: 'fetchProducts' }; data.jobId. */
  fetchProducts(resourceName: ResourceNameLike): Promise<PartnerResult<PartnerJobStart>>;
  /**
   * POST /orders/manual (droplet) — gövde { ...order, targetPlatform: resourceName }. Siparişi satıcının Pixa
   * hesabında açar ve aynı istekte satıcının sitesine yazar.
   */
  createOrder(resourceName: ResourceNameLike, order: PartnerOrderInput): Promise<PartnerResult<PartnerOrderResult>>;
  /**
   * GET /integrations/jobs?jobId=... (droplet) — iş durumunu ve sonucunu tek istekte verir.
   * Ürün getirme işinde: bittiyse `data.products` (+ `data.productsPagination`), sürüyor ya da hata ise
   * `data.products = null`. `limit` / `page` yalnız ürün listesini sayfalar. İş kaydı 24 saat tutulur.
   */
  job(jobId: string | number, options?: PartnerJobOptions): Promise<PartnerResult<PartnerJobResult>>;
}

/** `seller.integration(resourceName)` — tek entegrasyona bağlı kısayol (aynı uçlar). */
export interface PixaSellerIntegration {
  readonly resourceName: string;
  setup(credentials: Record<string, unknown>): Promise<PartnerResult<PartnerIntegrationStatus>>;
  status(): Promise<PartnerResult<PartnerIntegrationStatus>>;
  disconnect(): Promise<PartnerResult<PartnerIntegrationStatus>>;
  fetchProducts(): Promise<PartnerResult<PartnerJobStart>>;
  createOrder(order: PartnerOrderInput): Promise<PartnerResult<PartnerOrderResult>>;
  job(jobId: string | number, options?: PartnerJobOptions): Promise<PartnerResult<PartnerJobResult>>;
}

/** İstek yöntemi + yol + seçenekler; client.ts bu çağrıyı retry/timeout/hata eşlemesiyle yürütür. */
export type PartnerCall = (
  operationId: string,
  method: 'get' | 'post' | 'put' | 'delete',
  url: string,
  options?: { query?: Record<string, unknown>; body?: unknown; path?: Record<string, unknown> },
) => Promise<PartnerResult<any>>;

/** GET (idempotent) partner operasyonları — 5xx retry yalnız bunlarda güvenli. */
export const PARTNER_IDEMPOTENT_OPS = new Set<string>([
  'partnerAvailableIntegrations',
  'partnerListSellers',
  'partnerGetSeller',
  'partnerGetIntegrationStatus',
  'partnerGetJob',
  'partnerUsage',
]);

/** Boş olmayan resourceName'i string'e çevirir; boşsa fırlatır. */
function requireResourceName(resourceName: ResourceNameLike): string {
  let value = resourceName == null ? '' : String(resourceName).trim();
  if (value == '') {
    throw new Error('resourceName zorunludur (ör. ResourceName.Ticimax).');
  }
  return value;
}

/**
 * `targetPlatform`'u tanımayan (güncellenmemiş) sunucu siparişi açar ama `data.target` dönmez; sessiz kalmasın diye
 * aynı alan "yazılmadı" olarak doldurulur.
 */
function markTargetNotWritten(result: PartnerResult<any>, platform: string): PartnerResult<any> {
  if (result.data && !result.data.target) {
    let message = 'Pixa sunucusu hedefe yazmayı desteklemiyor: sipariş Pixa\'da açıldı, siteye yazılmadı. ' +
      'Tekrar göndermeyin, Pixa desteğine başvurun.';
    result.data.target = { platform, ok: false, orderId: '', code: 'target_not_written', message };
  }
  return result;
}

/** Tanımsız alanları atarak sorgu nesnesi kurar. */
function compactQuery(source: Record<string, unknown>): Record<string, unknown> | undefined {
  let query: Record<string, unknown> = {};
  for (let key of Object.keys(source)) {
    if (source[key] != null) { query[key] = source[key]; }
  }
  return Object.keys(query).length ? query : undefined;
}

/**
 * `pixa.partner` nesnesini kurar.
 * @param labCall lab'e (labUrl + /api/partner/v1) giden çağrı
 * @param dropletCall droplet'e satıcı başlığı OLMADAN giden çağrı
 */
export function createPartner(labCall: PartnerCall, dropletCall: PartnerCall): PixaPartner {
  let sellers: PixaPartnerSellers = {
    list(options?: ListSellersOptions) {
      let o = options || {};
      let query = compactQuery({ limit: o.limit, offset: o.offset, q: o.q });
      return labCall('partnerListSellers', 'get', '/sellers', { query });
    },
    get(sellerRef: string) {
      return labCall('partnerGetSeller', 'get', '/sellers/{sellerRef}', { path: { sellerRef } });
    },
    create(input: CreateSellerInput) {
      return labCall('partnerCreateSeller', 'post', '/sellers', { body: input });
    },
  };
  return {
    availableIntegrations() {
      return labCall('partnerAvailableIntegrations', 'get', '/integrations/available');
    },
    sellers,
    usage(options?: PartnerUsageOptions) {
      let query = compactQuery({ days: options ? options.days : undefined });
      return dropletCall('partnerUsage', 'get', '/partner/usage', { query });
    },
  };
}

/**
 * Satıcı görünümündeki `integrations` nesnesini kurar.
 * @param labCall lab çağrısı (satıcı yolda)
 * @param sellerCall droplet çağrısı (X-Pixa-Seller başlıklı)
 * @param sellerRef satıcı kimliği (sellerRef ya da accountId)
 */
export function createSellerIntegrations(labCall: PartnerCall, sellerCall: PartnerCall, sellerRef: string): PixaSellerIntegrations {
  let integrationPath = '/sellers/{sellerRef}/integrations/{resourceName}';
  let pathOf = (resourceName: ResourceNameLike) => ({ sellerRef, resourceName: requireResourceName(resourceName) });
  return {
    setup(resourceName: ResourceNameLike, credentials: Record<string, unknown>) {
      let path = pathOf(resourceName);
      return labCall('partnerSetupIntegration', 'put', integrationPath, { path, body: { credentials } });
    },
    status(resourceName: ResourceNameLike) {
      let path = pathOf(resourceName);
      return labCall('partnerGetIntegrationStatus', 'get', integrationPath, { path });
    },
    disconnect(resourceName: ResourceNameLike) {
      let path = pathOf(resourceName);
      return labCall('partnerDisconnectIntegration', 'delete', integrationPath, { path });
    },
    fetchProducts(resourceName: ResourceNameLike) {
      let body = { resourceName: requireResourceName(resourceName), action: 'fetchProducts' };
      return sellerCall('partnerFetchProducts', 'post', '/integrations/market-task', { body });
    },
    createOrder(resourceName: ResourceNameLike, order: PartnerOrderInput) {
      let body = { ...order, targetPlatform: requireResourceName(resourceName) };
      return sellerCall('createOrderManual', 'post', '/orders/manual', { body })
        .then((result) => markTargetNotWritten(result, body.targetPlatform));
    },
    job(jobId: string | number, options?: PartnerJobOptions) {
      let o = options || {};
      let query = compactQuery({ jobId, limit: o.limit, page: o.page });
      return sellerCall('partnerGetJob', 'get', '/integrations/jobs', { query });
    },
  };
}

/** `seller.integration(resourceName)` kısayolunu kurar — integrations nesnesine bağlanır. */
export function bindSellerIntegration(integrations: PixaSellerIntegrations, resourceName: ResourceNameLike): PixaSellerIntegration {
  let name = requireResourceName(resourceName);
  return {
    resourceName: name,
    setup: (credentials: Record<string, unknown>) => integrations.setup(name, credentials),
    status: () => integrations.status(name),
    disconnect: () => integrations.disconnect(name),
    fetchProducts: () => integrations.fetchProducts(name),
    createOrder: (order: PartnerOrderInput) => integrations.createOrder(name, order),
    job: (jobId: string | number, options?: PartnerJobOptions) => integrations.job(jobId, options),
  };
}

/** Ana istemcide `integration()` çağrılınca — istek atmadan fırlatılan hata. */
export function sellerRequiredError(): PixaApiError {
  return new PixaApiError({
    code: PARTNER_ERROR_CODES.sellerRequired,
    message: 'integration() yalnız satıcı görünümünde kullanılabilir: pixa.useSeller(ref).integration(resourceName).',
  });
}
