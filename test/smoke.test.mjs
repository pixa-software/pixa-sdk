// M2 smoke testleri (offline, mock fetch): auth header + zarf soyma + hata eşleme + zorunlu config.
// Ağ/kimlik gerektirmez. dist/ (tsup çıktısı) üzerinden import eder → `npm run build` önce koşmalı.
import { test } from 'node:test';
import assert from 'node:assert';
import { createPixaClient, PixaApiError, SDK_VERSION } from '../dist/index.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
// hey-api fetch'i Request objesiyle de çağırabilir → her iki formu normalize et.
function mockFetch(responder) {
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    return responder(req);
  };
}
const hdr = (req, name) => req.headers.get(name);

const CFG = { baseUrl: 'https://firma.test/api/public/v1', auth: { email: 'a@b.com', apiToken: 'TKN' } };

test('sürüm export edildi', () => {
  assert.equal(SDK_VERSION, '0.3.0');
});

test('auth zorunlu, baseUrl OPSİYONEL (lab session ile)', () => {
  assert.throws(() => createPixaClient({ baseUrl: CFG.baseUrl }), /auth/);   // auth şart
  assert.doesNotThrow(() => createPixaClient({ auth: CFG.auth }));           // baseUrl yoksa session ile çözülecek
});

test('baseUrl yoksa lab session\'dan çözülür (bir kez)', async () => {
  let resolveCount = 0, resolveAuth = null, apiUrl = null;
  mockFetch(async (req) => {
    if (String(req.url) == 'https://dir.test/api/public/session') {
      resolveCount++; resolveAuth = hdr(req, 'authorization');
      return jsonResponse({ success: true, data: { dropletUrl: 'https://acme.api.test/api/public/v1', account: {}, partner: null } });
    }
    apiUrl = req.url;
    if (String(req.url).includes('/orders')) { return jsonResponse({ success: true, request_id: 'r', data: [{ id: 1 }] }); }
    return jsonResponse({ success: true, request_id: 'r', data: { userId: 1 } });
  });
  const pixa = createPixaClient({ auth: CFG.auth, labUrl: 'https://dir.test' });
  const a = await pixa.system.getCurrentUser();
  const b = await pixa.orders.listOrders({ query: { limit: 1 } }); // ikinci çağrı session'ı TEKRAR açmamalı
  assert.equal(a.data.userId, 1);
  assert.equal(resolveCount, 1, 'session yalnız bir kez (cache)');
  assert.equal(resolveAuth, 'Basic ' + Buffer.from('a@b.com:TKN').toString('base64')); // e-posta Basic'ten
  assert.ok(String(apiUrl).startsWith('https://acme.api.test/api/public/v1'), 'session dropletUrl kullanıldı');
  assert.ok(Array.isArray(b.data));
});

test('auth header (Basic) + zarf soyma — getCurrentUser', async () => {
  let captured;
  mockFetch(async (req) => {
    captured = { url: req.url, auth: hdr(req, 'authorization') };
    return jsonResponse({ success: true, request_id: 'req_123', data: { userId: 42, email: 'a@b.com', greeting: 'Merhaba' } });
  });
  let seenRequestId;
  const pixa = createPixaClient({ ...CFG, onRequestId: (id) => { seenRequestId = id; } });
  const res = await pixa.system.getCurrentUser();

  assert.equal(res.data.userId, 42);                       // zarf soyuldu → inner data
  assert.equal(res.requestId, 'req_123');
  assert.equal(seenRequestId, 'req_123');                  // onRequestId yüzeyi
  assert.ok(String(captured.url).startsWith('https://firma.test/api/public/v1')); // tenant baseUrl
  assert.equal(captured.auth, 'Basic ' + Buffer.from('a@b.com:TKN').toString('base64')); // HTTP Basic
});

test('liste ucu: data + pagination', async () => {
  mockFetch(async () => jsonResponse({ success: true, request_id: 'req_l', count: 2, pagination: { total: 2, limit: 5, offset: 0, hasMore: false, nextOffset: null }, data: [{ id: 1 }, { id: 2 }] }));
  const pixa = createPixaClient(CFG);
  const res = await pixa.orders.listOrders({ query: { limit: 5 } });
  assert.equal(res.data.length, 2);
  assert.equal(res.count, 2);
  assert.equal(res.pagination.total, 2);
});

test('hata → PixaApiError (tipli)', async () => {
  mockFetch(async () => jsonResponse({ success: false, request_id: 'req_err', error: { status_code: 404, type: 'not_found_error', code: 'not_found', message: 'Sipariş bulunamadı.' } }, 404));
  const pixa = createPixaClient(CFG);
  await assert.rejects(
    () => pixa.orders.diagnoseOrder({ path: { id: 999 } }),
    (e) => e instanceof PixaApiError && e.statusCode === 404 && e.code === 'not_found' && e.requestId === 'req_err' && /bulunamadı/.test(e.message)
  );
});

test('429 → backoff + aynı isteği yeniden dener (sonunda başarı)', async () => {
  let calls = 0;
  mockFetch(async () => {
    calls++;
    if (calls === 1) {
      return jsonResponse({ success: false, error: { status_code: 429, code: 'rate_limited', message: 'Çok fazla istek.' } }, 429);
    }
    return jsonResponse({ success: true, request_id: 'req_ok', data: { userId: 7 } });
  });
  // baseDelayMs=1 → test hızlı; attempts=2 (varsayılan)
  const pixa = createPixaClient({ ...CFG, retry: { baseDelayMs: 1, maxDelayMs: 5 } });
  const res = await pixa.system.getCurrentUser();
  assert.equal(calls, 2);                 // 1 başarısız + 1 başarılı
  assert.equal(res.data.userId, 7);
});

test('429 tekrar denemeden sonra da sürerse: retryAfter ve details hataya taşınır', async () => {
  mockFetch(async () => new Response(JSON.stringify({
    success: false, request_id: 'req_rl',
    error: { status_code: 429, type: 'rate_limit_error', code: 'rate_limited', message: 'Rate limit exceeded: max 100 requests per minute per account. Retry after 12 seconds.', limit: 100, window_seconds: 60, retry_after: 12, how_to_fix: ['Wait for Retry-After.'] }
  }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '12' } }));
  const pixa = createPixaClient({ ...CFG, retry: false });
  await assert.rejects(() => pixa.system.getCurrentUser(), (e) => e instanceof PixaApiError
    && e.statusCode === 429 && e.code === 'rate_limited' && e.retryAfter === 12
    && e.details && e.details.limit === 100 && Array.isArray(e.details.how_to_fix) && e.requestId === 'req_rl');
});

test('5xx → GET yeniden denenir, retry:false devre dışı bırakır', async () => {
  let calls = 0;
  mockFetch(async () => {
    calls++;
    return jsonResponse({ success: false, error: { status_code: 503, code: 'unavailable', message: 'Geçici hata.' } }, 503);
  });
  const pixa = createPixaClient({ ...CFG, retry: false });
  await assert.rejects(() => pixa.system.getCurrentUser(), (e) => e instanceof PixaApiError && e.statusCode === 503);
  assert.equal(calls, 1);                 // retry:false → tek deneme
});

test('paginate: tüm sayfaları dolaşır (nextOffset izlenir)', async () => {
  let calls = 0;
  mockFetch(async (req) => {
    calls++;
    const offset = Number(new URL(req.url).searchParams.get('offset') || 0);
    if (offset === 0) {
      return jsonResponse({ success: true, count: 2, pagination: { total: 3, limit: 2, offset: 0, hasMore: true, nextOffset: 2 }, data: [{ id: 1 }, { id: 2 }] });
    }
    return jsonResponse({ success: true, count: 1, pagination: { total: 3, limit: 2, offset: 2, hasMore: false, nextOffset: null }, data: [{ id: 3 }] });
  });
  const pixa = createPixaClient(CFG);
  const ids = [];
  for await (const row of pixa.paginate(pixa.orders.listOrders, { query: { limit: 2 } })) {
    ids.push(row.id);
  }
  assert.deepEqual(ids, [1, 2, 3]);
  assert.equal(calls, 2);                 // 2 sayfa
});
