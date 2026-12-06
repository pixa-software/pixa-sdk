import { createClient, createConfig } from '@hey-api/client-fetch';
import type { Pagination, UserContext } from '../generated';
import { RESOURCES, IDEMPOTENT_OPS } from './resources.gen';
import { PixaApiError } from './errors';
import {
  SELLER_HEADER,
  PARTNER_IDEMPOTENT_OPS,
  createPartner,
  sellerRequiredError,
  createSellerIntegration,
} from './partner';
import type { PartnerCall, PartnerInfo, PixaPartner, PixaSellerIntegration } from './partner';

export interface PixaRetryConfig {
  /** Ek deneme sayısı (ilk denemenin üstüne). Varsayılan 2. */
  attempts?: number;
  /** Hangi HTTP statülerinde yeniden denensin. Varsayılan [429, 500, 502, 503, 504]. */
  retryOnStatuses?: number[];
  /** Üstel backoff taban gecikmesi (ms). Varsayılan 300. */
  baseDelayMs?: number;
  /** En fazla gecikme (ms). Varsayılan 5000. */
  maxDelayMs?: number;
}

const DEFAULT_RETRY: Required<PixaRetryConfig> = {
  attempts: 2,
  retryOnStatuses: [429, 500, 502, 503, 504],
  baseDelayMs: 300,
  maxDelayMs: 5000,
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export interface PixaAuth {
  /** HTTP Basic kullanıcı adı: Pixa hesabınızın e-posta adresi. */
  email: string;
  /** HTTP Basic parola: API token (Pixa paneli > Hesabım > API Token). Asla loglanmaz. */
  apiToken: string;
}

export interface PixaClientConfig {
  /**
   * Firmaya ÖZEL taban URL (ör. https://<firma>.pixa.../api/public/v1). **Opsiyonel:** verilmezse SDK,
   * `resolveUrl`'den e-posta ile bir kez çözer (bkz. resolveUrl). Verilirse çözümleme atlanır.
   */
  baseUrl?: string;
  auth: PixaAuth;
  /**
   * `baseUrl` verilmediğinde, firmanın taban URL'ini e-postadan çözen uç. Varsayılan:
   * `https://lab.pixasoftware.com/api/public/resolve`. SDK buraya `Authorization: Basic` (e-posta) ile
   * GET atar, dönen `baseUrl`'i bir kez çözüp cache'ler (e-posta URL query'sine KONMAZ).
   */
  resolveUrl?: string;
  /** baseUrl çözüldüğünde çağrılır (kalıcı saklamak isteyen uygulama için; SDK saklamaz). */
  onResolve?: (baseUrl: string) => void;
  /** İstek zaman aşımı (ms). Varsayılan: yok (sınırsız). */
  timeoutMs?: number;
  /** Her istekte request_id'yi yüzeye çıkarır (destek/izleme). */
  onRequestId?: (requestId: string | undefined, ctx: { operationId: string; ok: boolean }) => void;
  /**
   * Yeniden deneme davranışı. `false` ile tamamen kapatılır. Varsayılan: 429 her metotta,
   * 5xx yalnız GET (idempotent) uçlarında, üstel backoff + jitter, `Retry-After` başlığına saygılı.
   */
  retry?: PixaRetryConfig | false;
}

/** Zarfı soyulmuş sonuç: data (tipli) + liste uçlarında pagination/count + request_id + ham zarf. */
export interface PixaResult<T> {
  data: T;
  pagination?: Pagination;
  count?: number;
  requestId?: string;
  raw: unknown;
}

// Üretilen hey-api fonksiyonlarının ortak imzası (gevşek).
type HeyFn = (options?: any) => Promise<{ data?: any; error?: any; response?: Response; request?: Request }>;
// hey-api dönüşü ayrık birleşimdir: { data: Env } | { data: undefined, error }. Birleşim üzerinde
// `infer` dağılırsa error-dalının `undefined`'ı sonucu `unknown`'a çeker — bu yüzden her adımda
// NonNullable ile undefined'ı eleyip önce zarfı (Env), sonra zarfın iç data'sını (Model) çıkarırız.
type EnvOf<R> = NonNullable<R extends { data?: infer E } ? E : never>;
type InnerOf<R> = NonNullable<EnvOf<R> extends { data?: infer D } ? D : never>;
// Bir kaynak grubundaki fonksiyonları, zarf-soyan sarmalayıcılara dönüştürür.
type Bound<R> = {
  [K in keyof R]: R[K] extends HeyFn
    ? (options?: Parameters<R[K]>[0]) => Promise<PixaResult<InnerOf<Awaited<ReturnType<R[K]>>>>>
    : never;
};
type PixaResourcesGen = { [R in keyof typeof RESOURCES]: Bound<typeof RESOURCES[R]> };

/** `/me` yanıtı — partner hesaplarında opsiyonel `partner` özeti taşır. */
export type PixaUserContext = UserContext & { partner?: PartnerInfo };

// system.getCurrentUser dönüş tipi partner alanıyla zenginleştirilir; diğer kaynaklar üretildiği gibi.
type PixaResources = Omit<PixaResourcesGen, 'system'> & {
  system: Omit<PixaResourcesGen['system'], 'getCurrentUser'> & {
    getCurrentUser: (
      options?: Parameters<PixaResourcesGen['system']['getCurrentUser']>[0],
    ) => Promise<PixaResult<PixaUserContext>>;
  };
};

/** Liste uçlarını otomatik sayfalayan asenkron üreteç — `pagination.hasMore/nextOffset` izlenir. */
export type PixaPaginate = <T>(
  method: (options?: any) => Promise<PixaResult<T[]>>,
  options?: any,
) => AsyncGenerator<T, void, unknown>;

export type PixaClient = PixaResources & {
  readonly client: ReturnType<typeof createClient>;
  /** `for await (const row of pixa.paginate(pixa.orders.listOrders, { query: { limit: 100 } }))` */
  readonly paginate: PixaPaginate;
  /** Partner kataloğu: kurulabilir entegrasyonlar ve bağlı satıcılar. */
  readonly partner: PixaPartner;
  /**
   * Satıcı görünümü döner (İSTEK ATMAZ): aynı API, her isteğe `X-Pixa-Seller: <id>` başlığı eklenir.
   * Ana istemci başlıksız kalır.
   */
  useSeller(id: string | number): PixaSellerClient;
  /** Ana istemcide her zaman `seller_required` fırlatır — `useSeller(id).integration(platform)` kullanın. */
  integration(platform: string): never;
};

/** `pixa.useSeller(id)` görünümü — tüm kaynaklar + satıcıya özel entegrasyon yönetimi. */
export type PixaSellerClient = Omit<PixaClient, 'integration'> & {
  /** Görünümün satıcı kimliği (X-Pixa-Seller değeri). */
  readonly sellerId: string;
  /** Satıcının tek platform entegrasyonu (kurulum, durum, bağlantı kesme, ürün çekme). */
  integration(platform: string): PixaSellerIntegration;
};

function toBase64(s: string): string {
  if (typeof Buffer !== 'undefined') { return Buffer.from(s, 'utf8').toString('base64'); }
  // Tarayıcı
  return btoa(unescape(encodeURIComponent(s)));
}

/**
 * Pixa Public API istemcisi oluşturur. Tüm uçlar `pixa.<kaynak>.<operationId>()` ile çağrılır; yanıt
 * zarfı soyulur ve tipli `data` döner. Hatalar `PixaApiError` olarak fırlatılır.
 */
const DEFAULT_RESOLVE_URL = 'https://lab.pixasoftware.com/api/public/resolve';
const API_PATH = '/api/public/v1';

/**
 * Yalnız origin verilmiş baseUrl'e (ör. lokal `http://localhost:3000`) API yolunu ekler.
 * Yol içeren baseUrl (0.2.0 kullanımı) olduğu gibi kalır.
 */
export function normalizeBaseUrl(baseUrl: string): string {
  let trimmed = String(baseUrl).replace(/\/+$/, '');
  let m = /^(https?:\/\/[^/?#]+)$/i.exec(trimmed);
  return m ? trimmed + API_PATH : trimmed;
}

export function createPixaClient(config: PixaClientConfig): PixaClient {
  const auth = config && config.auth;
  if (!auth || !auth.email || !auth.apiToken) {
    throw new Error('auth.email ve auth.apiToken zorunludur (HTTP Basic: e-posta + API token).');
  }

  const authHeader = 'Basic ' + toBase64(auth.email + ':' + auth.apiToken);
  const makeHey = (baseUrl: string) => createClient(createConfig({
    baseUrl: normalizeBaseUrl(baseUrl),
    headers: { Authorization: authHeader },
  }));

  // baseUrl verildiyse eager; verilmediyse ilk istekte resolveUrl'den çözülüp oluşturulur (lazy).
  let heyClient: ReturnType<typeof createClient> | null = config.baseUrl ? makeHey(config.baseUrl) : null;
  let heyPromise: Promise<ReturnType<typeof createClient>> | null = null;

  // baseUrl'i e-postadan çözer (Authorization: Basic ile; e-posta URL'e konmaz). Dönen { baseUrl }.
  async function resolveBaseUrl(): Promise<string> {
    const url = config.resolveUrl || DEFAULT_RESOLVE_URL;
    let res: Response;
    try {
      res = await fetch(url, { headers: { Authorization: authHeader, Accept: 'application/json' } });
    } catch (err: any) {
      throw new PixaApiError({ message: 'baseUrl çözülemedi (ağ): ' + ((err && err.message) || err), code: 'resolve_failed' });
    }
    const body: any = await res.json().catch(() => null);
    const env = (body && (body.data || body)) || {};
    const baseUrl: string | undefined = env.baseUrl;
    if (!res.ok || !baseUrl) {
      throw new PixaApiError({
        message: (body && (body.message || (body.error && body.error.message))) || ('baseUrl çözülemedi (HTTP ' + res.status + ')'),
        statusCode: res.status, code: 'resolve_failed',
      });
    }
    if (config.onResolve) { try { config.onResolve(baseUrl); } catch (e) { /* yut */ } }
    return baseUrl;
  }

  // İstemciyi hazırlar: baseUrl varsa onu, yoksa bir kez resolve edip oluşturur (tek uçuş).
  function ensureClient(): Promise<ReturnType<typeof createClient>> {
    if (heyClient) { return Promise.resolve(heyClient); }
    if (!heyPromise) {
      heyPromise = resolveBaseUrl().then((b) => { heyClient = makeHey(b); return heyClient; });
    }
    return heyPromise;
  }

  // GET operasyonu mu? Üretilen uçlar + elle yazılan partner uçları.
  function isIdempotent(operationId: string): boolean {
    return IDEMPOTENT_OPS.has(operationId) || PARTNER_IDEMPOTENT_OPS.has(operationId);
  }

  const retryCfg: Required<PixaRetryConfig> | null =
    config.retry === false ? null : { ...DEFAULT_RETRY, ...(config.retry || {}) };

  // Bu status + operasyon için yeniden deneme güvenli mi? 429 her metotta; 5xx yalnız GET (idempotent).
  function shouldRetry(status: number | undefined, operationId: string): boolean {
    if (!retryCfg || status == null) { return false; }
    if (retryCfg.retryOnStatuses.indexOf(status) === -1) { return false; }
    if (status === 429) { return true; }
    return isIdempotent(operationId);
  }

  // Bir sonraki denemeden önce beklenecek süre (ms). 429'da Retry-After'a saygılı; aksi halde üstel + jitter.
  function retryDelayMs(attempt: number, res: Awaited<ReturnType<HeyFn>> | undefined): number {
    const cfg = retryCfg as Required<PixaRetryConfig>;
    const header = res && res.response && res.response.headers && res.response.headers.get
      ? res.response.headers.get('retry-after')
      : null;
    if (header) {
      const sec = Number(header);
      if (!isNaN(sec) && sec >= 0) { return Math.min(sec * 1000, cfg.maxDelayMs); }
    }
    const expo = cfg.baseDelayMs * Math.pow(2, attempt);
    const jitter = Math.random() * cfg.baseDelayMs;
    return Math.min(expo + jitter, cfg.maxDelayMs);
  }

  // sellerId verilirse isteğe X-Pixa-Seller başlığı eklenir (kullanıcının headers'ı korunur).
  async function unwrap(operationId: string, fn: HeyFn, options?: any, sellerId?: string): Promise<PixaResult<any>> {
    const client = await ensureClient(); // baseUrl verilmediyse ilk çağrıda resolve eder
    if (sellerId != null) {
      const userHeaders = (options && options.headers) || {};
      const headers = Object.assign({}, userHeaders, { [SELLER_HEADER]: sellerId });
      options = Object.assign({}, options, { headers });
    }
    const maxAttempts = retryCfg ? retryCfg.attempts : 0;
    let attempt = 0;
    // for (bounded) — sonsuz döngü riski yok; maxAttempts + 1 deneme.
    for (;;) {
      const controller = config.timeoutMs ? new AbortController() : undefined;
      const timer = controller ? setTimeout(() => controller.abort(), config.timeoutMs) : undefined;
      let res: Awaited<ReturnType<HeyFn>>;
      try {
        res = await fn(Object.assign({}, options, { client }, controller ? { signal: controller.signal } : undefined));
      } catch (err: any) {
        if (timer) { clearTimeout(timer); }
        const aborted = !!err && (err.name === 'AbortError' || /abort/i.test(String(err && err.message)));
        // Ağ/abort hatası GET'te yeniden denenebilir; aksi halde tipli hata fırlat.
        if (attempt < maxAttempts && isIdempotent(operationId)) {
          await sleep(retryDelayMs(attempt, undefined));
          attempt++;
          continue;
        }
        throw new PixaApiError({
          message: aborted
            ? ('İstek zaman aşımına uğradı (' + config.timeoutMs + 'ms)')
            : ('Ağ hatası: ' + ((err && err.message) || String(err))),
          code: aborted ? 'timeout' : 'network_error',
          operationId,
        });
      } finally {
        if (timer) { clearTimeout(timer); }
      }
      // Başarı gövdesi res.data'da, hata gövdesi res.error'da (hey-api). Zarf nerede olursa oradan oku.
      const env: any = (res && (res.data || res.error)) || {};
      const requestId: string | undefined = env.request_id;
      const httpOk = !!(res && res.response && res.response.ok);
      const ok = !res.error && env.success !== false && httpOk;
      if (ok) {
        if (config.onRequestId) { config.onRequestId(requestId, { operationId, ok: true }); }
        return { data: env.data, pagination: env.pagination, count: env.count, requestId, raw: env };
      }
      const status = res && res.response ? res.response.status : undefined;
      if (attempt < maxAttempts && shouldRetry(status, operationId)) {
        await sleep(retryDelayMs(attempt, res));
        attempt++;
        continue;
      }
      if (config.onRequestId) { config.onRequestId(requestId, { operationId, ok: false }); }
      throw PixaApiError.from(res, requestId, operationId);
    }
  }

  // Liste uçlarını otomatik sayfalar: pagination.hasMore/nextOffset izlenir, güvenli sayfa tavanı var.
  async function* paginate<T>(method: (options?: any) => Promise<PixaResult<T[]>>, options?: any): AsyncGenerator<T, void, unknown> {
    const MAX_PAGES = 100000; // emniyet supabı — sonsuz döngüye karşı
    const baseQuery = (options && options.query) || {};
    let offset: number = Number(baseQuery.offset) || 0;
    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await method(Object.assign({}, options, { query: Object.assign({}, baseQuery, { offset }) }));
      const items = res.data || [];
      for (const it of items) { yield it; }
      const pg: any = res.pagination;
      if (!pg || pg.hasMore !== true || pg.nextOffset == null) { break; }
      if (pg.nextOffset <= offset) { break; } // ilerleme yoksa dur
      offset = pg.nextOffset;
    }
  }

  // Elle yazılan (spec'te olmayan) uçlar için hey-api çağrısı: yöntem + yol, seçenekler aynen geçer.
  function rawOp(method: 'get' | 'post' | 'delete', url: string): HeyFn {
    return (opts?: any) => opts.client[method](Object.assign({ url }, opts));
  }

  // Bir istemci görünümü kurar. sellerId null → ana istemci (başlıksız); dolu → satıcı görünümü.
  // Görünümler aynı hey-api istemcisini / resolve cache'ini paylaşır; görünüm kurmak istek atmaz.
  function buildView(sellerId: string | null): any {
    const sid = sellerId == null ? undefined : sellerId;
    const call: PartnerCall = (operationId, method, url, options) =>
      unwrap(operationId, rawOp(method, url), options, sid);

    const view: any = { paginate };
    // Alttaki hey-api istemcisi — lazy modda ilk istekten sonra hazır olur.
    Object.defineProperty(view, 'client', {
      enumerable: true,
      get() {
        if (!heyClient) { throw new Error('İstemci henüz hazır değil — baseUrl resolve ediliyor; önce bir istek atın.'); }
        return heyClient;
      },
    });
    for (const resName of Object.keys(RESOURCES)) {
      const ops: Record<string, HeyFn> = (RESOURCES as any)[resName];
      const bound: Record<string, (o?: any) => Promise<PixaResult<any>>> = {};
      for (const opId of Object.keys(ops)) {
        const fn = ops[opId];
        if (!fn) { continue; }
        bound[opId] = (options?: any) => unwrap(opId, fn, options, sid);
      }
      view[resName] = bound;
    }
    view.partner = createPartner(call);
    view.useSeller = (id: string | number) => {
      if (id == null || String(id).trim() == '') {
        throw new Error('useSeller(id): satıcı kimliği zorunludur.');
      }
      return buildView(String(id).trim());
    };
    if (sid == null) {
      view.integration = () => { throw sellerRequiredError(); };
    } else {
      view.sellerId = sid;
      view.integration = (platform: string) => createSellerIntegration(call, platform);
    }
    return view;
  }

  return buildView(null) as PixaClient;
}
