// Pixa API tipli hatası. Spec `Error` modeliyle hizalı: { status_code, type, code, message } + request_id.
export interface PixaErrorShape {
  statusCode?: number;
  type?: string;
  code?: string;
  message: string;
  requestId?: string;
  operationId?: string;
  /** 429 (rate limit) yanıtında tekrar denemeden önce beklenecek saniye. */
  retryAfter?: number;
  /** API'nin döndürdüğü ham `error` nesnesi (ör. 429'da `limit`, `window_seconds`, `how_to_fix`). */
  details?: Record<string, unknown>;
}

export class PixaApiError extends Error {
  readonly statusCode?: number;
  readonly type?: string;
  readonly code?: string;
  readonly requestId?: string;
  readonly operationId?: string;
  readonly retryAfter?: number;
  readonly details?: Record<string, unknown>;

  constructor(shape: PixaErrorShape) {
    super(shape.message);
    this.name = 'PixaApiError';
    this.statusCode = shape.statusCode;
    this.type = shape.type;
    this.code = shape.code;
    this.requestId = shape.requestId;
    this.operationId = shape.operationId;
    this.retryAfter = shape.retryAfter;
    this.details = shape.details;
    // V8 stack düzeltmesi
    if (typeof (Error as any).captureStackTrace === 'function') {
      (Error as any).captureStackTrace(this, PixaApiError);
    }
  }

  // hey-api sonucundan (zarf + response) tipli hata üretir.
  // NOT: hey-api non-ok (4xx/5xx) yanıt gövdesini `res.error`'a koyar; başarı gövdesi `res.data`'dadır.
  // Zarf her iki yerde de olabilir; iç hata nesnesi zarfın `.error` alanıdır.
  static from(res: any, requestId?: string, operationId?: string): PixaApiError {
    const env = (res && (res.data || res.error)) || {};
    // Hata nesnesi iki biçimde gelebilir: { error: { code, message, ... } } ya da düz kod
    // { error: 'seller_required', message: '...' } (partner uçları). İkisi de `code`'a eşlenir.
    const errStr: string | null = typeof (env && env.error) === 'string' ? env.error : null;
    const err = (!errStr && env && env.error) || {};
    const statusCode = (err && err.status_code) != null ? err.status_code : (res && res.response && res.response.status);
    const message = (err && err.message)
      || (errStr && env && typeof env.message === 'string' ? env.message : null)
      || errStr
      || (typeof (res && res.error) === 'string' ? res.error : null)
      || ('İstek başarısız (HTTP ' + (statusCode != null ? statusCode : '?') + ')');
    const code = (err && err.code) || errStr || (env && typeof env.code === 'string' ? env.code : undefined);
    const headerRetry = res && res.response && res.response.headers && typeof res.response.headers.get === 'function'
      ? Number(res.response.headers.get('retry-after'))
      : NaN;
    const bodyRetry = Number(err && err.retry_after);
    const retryAfter = isFinite(bodyRetry) && bodyRetry > 0 ? bodyRetry : (isFinite(headerRetry) && headerRetry > 0 ? headerRetry : undefined);
    return new PixaApiError({
      statusCode,
      type: err && err.type,
      code,
      message,
      requestId: requestId != null ? requestId : (env && env.request_id),
      operationId,
      retryAfter,
      details: err && typeof err === 'object' && Object.keys(err).length ? err : undefined,
    });
  }
}
