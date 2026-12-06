// Partner / satıcı katmanı — ELLE YAZILMIŞTIR (partner uçları henüz spec/openapi.v1.json'da yok).
// Spec'e eklendiğinde bu modül üretilen fonksiyonlarla değiştirilebilir; public API (adlar) korunmalıdır.
//
// Partner hesabı, kendisine bağlı satıcılar (seller) adına çalışır. Satıcı bağlamı her istekte
// `X-Pixa-Seller: <id>` başlığıyla taşınır; bu başlığı `pixa.useSeller(id)` görünümü ekler.
import { PixaApiError } from './errors';

/** Satıcı bağlamını taşıyan HTTP başlığı. */
export const SELLER_HEADER = 'X-Pixa-Seller';

/** Partner katmanının döndürebileceği hata kodları (`PixaApiError.code`). */
export const PARTNER_ERROR_CODES = {
  /** Satıcı bağlamı gerekli (useSeller ile görünüm alınmadı / başlık yok). */
  sellerRequired: 'seller_required',
  /** 403 — bu satıcı partnere bağlı değil. */
  sellerNotAllowed: 'seller_not_allowed',
  /** 404 — satıcı bulunamadı. */
  sellerNotFound: 'seller_not_found',
  /** 409 — sellerRef birden çok satıcıda tanımlı; satıcıyı accountId ile seçin. */
  sellerAmbiguous: 'seller_ambiguous',
  /** 409 — satıcının bu platform entegrasyonu bağlı değil. */
  sellerNotConnected: 'seller_not_connected',
  /** 422 — entegrasyon kimlik bilgileri geçersiz. */
  invalidCredentials: 'invalid_credentials',
} as const;

export type PixaPartnerErrorCode = typeof PARTNER_ERROR_CODES[keyof typeof PARTNER_ERROR_CODES];

/** Kurulum formundaki bir alan (ör. Ticimax için site adresi, API anahtarı). */
export interface PartnerIntegrationField {
  key: string;
  required: boolean;
  [extra: string]: unknown;
}

/** Partnerin satıcılarına kurabileceği entegrasyon. */
export interface PartnerAvailableIntegration {
  platform: string;
  fields: PartnerIntegrationField[];
  [extra: string]: unknown;
}

/** Partnere bağlı satıcı hesabı. */
export interface PartnerSeller {
  accountId: string | number;
  sellerRef: string | null;
  companyTitle: string | null;
  /** Bağlı entegrasyonların platform adları. */
  integrations: string[];
  [extra: string]: unknown;
}

/** Satıcının bir platform entegrasyonunun bağlantı durumu. */
export interface PartnerIntegrationStatus {
  platform: string;
  status: 'connected' | 'not_connected';
  [extra: string]: unknown;
}

/** `/me` yanıtındaki partner özeti (yalnız partner hesaplarında dolu). */
export interface PartnerInfo {
  enabled: boolean;
  sellerCount: number;
}

/** Arka plan işi başlatan çağrıların yanıtı (ör. fetchProducts). */
export interface PartnerJobStart {
  jobId?: string | number;
  [extra: string]: unknown;
}

export interface ListSellersOptions {
  query?: { sellerRef?: string; limit?: number; offset?: number };
}

/** Zarfı soyulmuş sonuç — client.ts'teki PixaResult ile aynı şekil (döngüsel import olmasın diye burada). */
export interface PartnerResult<T> {
  data: T;
  pagination?: any;
  count?: number;
  requestId?: string;
  raw: unknown;
}

/** `pixa.partner` — partner hesabının satıcı/entegrasyon kataloğu. */
export interface PixaPartner {
  /** GET /partner/integrations/available */
  listAvailableIntegrations(): Promise<PartnerResult<PartnerAvailableIntegration[]>>;
  /** GET /partner/sellers — `total` yanıt gövdesinden taşınır. */
  listSellers(options?: ListSellersOptions): Promise<PartnerResult<PartnerSeller[]> & { total?: number }>;
  /** GET /partner/sellers/{id} */
  getSeller(id: string | number): Promise<PartnerResult<PartnerSeller>>;
}

/** `seller.integration(platform)` — bir satıcının tek platform entegrasyonu. */
export interface PixaSellerIntegration {
  readonly platform: string;
  /** POST /partner/integrations — gövde { platform, credentials }. */
  setup(credentials: Record<string, unknown>): Promise<PartnerResult<PartnerIntegrationStatus>>;
  /** GET /partner/integrations/{platform} */
  status(): Promise<PartnerResult<PartnerIntegrationStatus>>;
  /** DELETE /partner/integrations/{platform} */
  disconnect(): Promise<PartnerResult<PartnerIntegrationStatus>>;
  /** POST /integrations/market-task — gövde { platform, action: 'fetchProducts' }; yanıtta data.jobId. */
  fetchProducts(): Promise<PartnerResult<PartnerJobStart>>;
  /**
   * GET /integrations/jobs?jobId=... — iş durumunu sorar.
   * `finished` = tetikleme tamamlandı; ürünlerin/verinin yüklendiği garanti değildir. Sonucu ilgili uçla
   * doğrulayın (ör. fetchProducts sonrası `seller.products.listProducts`).
   */
  job(jobId: string | number): Promise<PartnerResult<unknown>>;
}

/** İstek yöntemi + yol + seçenekler; client.ts bu çağrıyı retry/timeout/hata eşlemesiyle yürütür. */
export type PartnerCall = (
  operationId: string,
  method: 'get' | 'post' | 'delete',
  url: string,
  options?: { query?: Record<string, unknown>; body?: unknown; path?: Record<string, unknown> },
) => Promise<PartnerResult<any>>;

/** GET (idempotent) partner operasyonları — 5xx retry yalnız bunlarda güvenli. */
export const PARTNER_IDEMPOTENT_OPS = new Set<string>([
  'partnerListAvailableIntegrations',
  'partnerListSellers',
  'partnerGetSeller',
  'partnerGetIntegrationStatus',
  'partnerGetJob',
]);

/** `pixa.partner` nesnesini kurar. */
export function createPartner(call: PartnerCall): PixaPartner {
  return {
    listAvailableIntegrations() {
      return call('partnerListAvailableIntegrations', 'get', '/partner/integrations/available');
    },
    async listSellers(options?: ListSellersOptions) {
      let query = (options && options.query) || undefined;
      let res = await call('partnerListSellers', 'get', '/partner/sellers', { query });
      let raw: any = res.raw;
      return Object.assign(res, { total: raw && raw.total != null ? raw.total : undefined });
    },
    getSeller(id: string | number) {
      return call('partnerGetSeller', 'get', '/partner/sellers/{id}', { path: { id } });
    },
  };
}

/** Satıcı görünümünde `integration(platform)` nesnesini kurar. */
export function createSellerIntegration(call: PartnerCall, platform: string): PixaSellerIntegration {
  if (!platform || typeof platform != 'string') {
    throw new Error('integration(platform): platform adı zorunludur (ör. "Ticimax").');
  }
  let path = { platform };
  return {
    platform,
    setup(credentials: Record<string, unknown>) {
      let body = { platform, credentials };
      return call('partnerSetupIntegration', 'post', '/partner/integrations', { body });
    },
    status() {
      return call('partnerGetIntegrationStatus', 'get', '/partner/integrations/{platform}', { path });
    },
    disconnect() {
      return call('partnerDisconnectIntegration', 'delete', '/partner/integrations/{platform}', { path });
    },
    fetchProducts() {
      let body = { platform, action: 'fetchProducts' };
      return call('partnerFetchProducts', 'post', '/integrations/market-task', { body });
    },
    job(jobId: string | number) {
      return call('partnerGetJob', 'get', '/integrations/jobs', { query: { jobId } });
    },
  };
}

/** Ana istemcide `integration()` çağrılınca — istek atmadan fırlatılan hata. */
export function sellerRequiredError(): PixaApiError {
  return new PixaApiError({
    code: PARTNER_ERROR_CODES.sellerRequired,
    message: 'integration() yalnız satıcı görünümünde kullanılabilir: pixa.useSeller(id).integration(platform).',
  });
}
