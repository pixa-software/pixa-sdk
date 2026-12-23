// Partner / satıcı katmanı + lab session testleri (offline, mock fetch).
// dist/ üzerinden import eder → önce `npm run build`.
import { test } from 'node:test';
import assert from 'node:assert';
import {
  createPixaClient,
  PixaApiError,
  ResourceName,
  SELLER_HEADER,
  PARTNER_ERROR_CODES,
  SESSION_ERROR_CODES,
} from '../dist/index.js';

const BASE = 'https://firma.test/api/public/v1';
const LAB = 'https://lab.pixasoftware.com';
const DROPLET = 'https://d1.pixa.test/api/public/v1';
const AUTH = { email: 'a@b.com', apiToken: 'TKN' };
const BASIC = 'Basic ' + Buffer.from('a@b.com:TKN').toString('base64');
const CFG = { baseUrl: BASE, auth: AUTH };

const SESSION_DATA = { baseUrl: DROPLET, tenantId: 'u-1', dropletId: 7 };
const RESOLVE = '/api/public/resolve';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** fetch'i mock'lar; her isteği { method, origin, path, search, seller, auth, body } olarak kaydeder. */
function recordFetch(responder) {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const url = new URL(req.url);
    const text = req.method == 'GET' || req.method == 'HEAD' ? '' : await req.clone().text();
    const call = {
      method: req.method,
      origin: url.origin,
      path: url.pathname,
      search: url.searchParams,
      seller: req.headers.get(SELLER_HEADER),
      auth: req.headers.get('authorization'),
      body: text ? JSON.parse(text) : undefined,
    };
    calls.push(call);
    if (call.path == RESOLVE) {
      return jsonResponse({ success: true, request_id: 's', data: SESSION_DATA });
    }
    return responder ? responder(call) : jsonResponse({ success: true, request_id: 'r', data: {} });
  };
  return calls;
}

test('baseUrl yoksa: lab session (POST, Basic) bir kez açılır, dropletUrl cache\'lenir', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { userId: 1 } }));
  let resolved = null;
  const pixa = createPixaClient({ auth: AUTH, onResolve: (u) => { resolved = u; } });
  assert.equal(calls.length, 0, 'client kurmak istek atmaz');

  await pixa.system.getCurrentUser();
  await pixa.orders.listOrders({ query: { limit: 1 } });

  const sessionCalls = calls.filter((c) => c.path == RESOLVE);
  assert.equal(sessionCalls.length, 1, 'session yalnız bir kez');
  assert.equal(sessionCalls[0].method, 'GET');
  assert.equal(sessionCalls[0].origin, LAB);
  assert.equal(sessionCalls[0].auth, BASIC);
  assert.equal(resolved, DROPLET);

  const dropletCalls = calls.filter((c) => c.path != RESOLVE);
  assert.deepEqual(dropletCalls.map((c) => c.origin + c.path), [
    'https://d1.pixa.test/api/public/v1/me',
    'https://d1.pixa.test/api/public/v1/orders',
  ]);
  assert.equal('connect' in pixa, false, 'oturum dışarı açılmaz');
  assert.equal('connect' in pixa.useSeller('S-1'), false);
});

test('eşzamanlı ilk istekler tek session açar; labUrl config ile değişir', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: {} }));
  const pixa = createPixaClient({ auth: AUTH, labUrl: 'http://localhost:9000/' });
  await Promise.all([pixa.system.getCurrentUser(), pixa.system.getCurrentUser(), pixa.orders.listOrders()]);
  const sessionCalls = calls.filter((c) => c.path == RESOLVE);
  assert.equal(sessionCalls.length, 1);
  assert.equal(sessionCalls[0].origin, 'http://localhost:9000');
});

test('baseUrl verilirse droplet istekleri session\'sız', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { userId: 1 } }));
  const pixa = createPixaClient(CFG);
  await pixa.system.getCurrentUser();
  await pixa.system.getCurrentUser();
  assert.deepEqual(calls.map((c) => c.origin + c.path), [
    'https://firma.test/api/public/v1/me',
    'https://firma.test/api/public/v1/me',
  ]);
});

test('session hataları PixaApiError; hata cache\'lenmez', async () => {
  const cases = [
    [401, 'unauthorized'],
    [403, 'ip_not_allowed'],
    [409, 'no_droplet'],
  ];
  for (const [status, code] of cases) {
    let sessionCount = 0;
    globalThis.fetch = async () => {
      sessionCount++;
      return jsonResponse({
        success: false,
        request_id: 'req_s',
        error: { status_code: status, type: 'x', code, message: 'hata ' + code },
      }, status);
    };
    const pixa = createPixaClient({ auth: AUTH, retry: false });
    await assert.rejects(() => pixa.system.getCurrentUser(), (e) => {
      assert.ok(e instanceof PixaApiError);
      assert.equal(e.statusCode, status);
      assert.equal(e.code, code);
      assert.equal(e.requestId, 'req_s');
      return true;
    });
    await assert.rejects(() => pixa.system.getCurrentUser(), (e) => e.code == code);
    assert.equal(sessionCount, 2, 'başarısız session cache\'lenmemeli');
  }
  assert.deepEqual(Object.values(SESSION_ERROR_CODES).sort(), ['ip_not_allowed', 'no_droplet', 'unauthorized']);
});

test('session 200 ama dropletUrl yoksa no_droplet', async () => {
  globalThis.fetch = async () => jsonResponse({ success: true, data: { account: {} } });
  await assert.rejects(() => createPixaClient({ auth: AUTH }).system.getCurrentUser(), (e) => e.code == 'no_droplet');
});

test('useSeller istek atmaz; görünüm başlık ekler, ana istemci eklemez', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { userId: 1 } }));
  const pixa = createPixaClient(CFG);
  const seller = pixa.useSeller('S-1');
  assert.equal(calls.length, 0, 'useSeller istek atmamalı');
  assert.equal(seller.sellerId, 'S-1');

  await seller.system.getCurrentUser();
  await pixa.system.getCurrentUser();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].seller, 'S-1');
  assert.equal(calls[1].seller, null, 'ana istemci başlıksız kalmalı');
  assert.equal(calls[0].auth, calls[1].auth, 'aynı kimlik bilgisi');
});

test('seller görünümünde kullanıcı headers korunur, paginate başlıkla çalışır', async () => {
  const calls = recordFetch((c) => {
    const offset = Number(c.search.get('offset') || 0);
    if (offset == 0) {
      return jsonResponse({ success: true, pagination: { hasMore: true, nextOffset: 1 }, data: [{ id: 1 }] });
    }
    return jsonResponse({ success: true, pagination: { hasMore: false, nextOffset: null }, data: [{ id: 2 }] });
  });
  let custom = null;
  const orig = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    custom = req.headers.get('x-custom');
    return orig(input, init);
  };
  const seller = createPixaClient(CFG).useSeller('9');
  const ids = [];
  const opts = { query: { limit: 1 }, headers: { 'X-Custom': 'v' } };
  for await (const row of seller.paginate(seller.products.listProducts, opts)) { ids.push(row.id); }
  assert.deepEqual(ids, [1, 2]);
  assert.deepEqual(calls.map((c) => c.seller), ['9', '9']);
  assert.equal(custom, 'v');
});

test('partner lab uçları labUrl\'e gider, session açmaz', async () => {
  const calls = recordFetch((c) => {
    if (c.path.endsWith('/integrations/available')) {
      return jsonResponse({ success: true, data: [{ resourceName: 'Ticimax', fields: [{ key: 'site', required: true, secret: false }] }] });
    }
    if (c.path == '/api/partner/v1/sellers' && c.method == 'GET') {
      return jsonResponse({
        success: true,
        pagination: { total: 3, limit: 10, offset: 20, hasMore: false, nextOffset: null },
        data: [{ sellerRef: 'S-1', accountId: 'uuid-5', companyTitle: 'X', status: 'active', integrations: ['Ticimax'] }],
      });
    }
    const status = c.method == 'POST' ? 201 : 200;
    return jsonResponse({ success: true, data: { sellerRef: 'S-1', accountId: 'uuid-5', companyTitle: 'X', integrations: [] } }, status);
  });
  const pixa = createPixaClient({ auth: AUTH });

  const av = await pixa.partner.availableIntegrations();
  assert.equal(av.data[0].resourceName, 'Ticimax');
  assert.equal(av.data[0].fields[0].required, true);

  const ls = await pixa.partner.sellers.list({ q: 'S-', limit: 10, offset: 20 });
  assert.equal(ls.pagination.total, 3);
  assert.equal(ls.data[0].accountId, 'uuid-5');

  const one = await pixa.partner.sellers.get('S-1');
  assert.equal(one.data.sellerRef, 'S-1');
  const created = await pixa.partner.sellers.create({ sellerRef: 'S-2', companyTitle: 'Y' });
  assert.equal(created.data.sellerRef, 'S-1');

  assert.deepEqual(calls.map((c) => [c.method, c.origin + c.path]), [
    ['GET', LAB + '/api/partner/v1/integrations/available'],
    ['GET', LAB + '/api/partner/v1/sellers'],
    ['GET', LAB + '/api/partner/v1/sellers/S-1'],
    ['POST', LAB + '/api/partner/v1/sellers'],
  ]);
  assert.equal(calls[1].search.get('q'), 'S-');
  assert.equal(calls[1].search.get('limit'), '10');
  assert.equal(calls[1].search.get('offset'), '20');
  assert.deepEqual(calls[3].body, { sellerRef: 'S-2', companyTitle: 'Y' });
  assert.ok(calls.every((c) => c.auth == BASIC), 'Basic auth');
  assert.ok(calls.every((c) => c.seller == null), 'lab isteklerinde X-Pixa-Seller yok');
});

test('seller.integrations — setup/status/disconnect lab\'e; fetchProducts/job droplet\'e (X-Pixa-Seller)', async () => {
  const calls = recordFetch((c) => {
    if (c.path.endsWith('/integrations/market-task')) { return jsonResponse({ success: true, data: { jobId: 'job-1' } }); }
    if (c.path.endsWith('/integrations/jobs')) {
      return jsonResponse({ success: true, data: { jobs: [{ jobId: 'job-1', status: 'running' }], counts: {}, products: null } });
    }
    const status = c.method == 'PUT' ? 'connected' : 'not_connected';
    return jsonResponse({ success: true, data: { resourceName: 'Ticimax', status } });
  });
  const seller = createPixaClient({ auth: AUTH }).useSeller('S 1');
  const integ = seller.integrations;

  const s1 = await integ.setup(ResourceName.Ticimax, { site: 'x.example', apiKey: 'K' });
  assert.equal(s1.data.status, 'connected');
  await integ.status('Ticimax');
  await integ.disconnect(ResourceName.Ticimax);
  const fp = await integ.fetchProducts(ResourceName.Ticimax);
  assert.equal(fp.data.jobId, 'job-1');
  const j = await integ.job('job-1', { limit: 5, page: 2 });
  assert.equal(j.data.jobs[0].status, 'running');

  const api = calls.filter((c) => c.path != RESOLVE);
  assert.deepEqual(api.map((c) => [c.method, c.origin + c.path]), [
    ['PUT', LAB + '/api/partner/v1/sellers/S%201/integrations/Ticimax'],
    ['GET', LAB + '/api/partner/v1/sellers/S%201/integrations/Ticimax'],
    ['DELETE', LAB + '/api/partner/v1/sellers/S%201/integrations/Ticimax'],
    ['POST', DROPLET + '/integrations/market-task'],
    ['GET', DROPLET + '/integrations/jobs'],
  ]);
  assert.deepEqual(api[0].body, { credentials: { site: 'x.example', apiKey: 'K' } });
  assert.deepEqual(api[3].body, { resourceName: 'Ticimax', action: 'fetchProducts' });
  assert.equal(api[4].search.get('jobId'), 'job-1');
  assert.equal(api[4].search.get('limit'), '5');
  assert.equal(api[4].search.get('page'), '2');
  assert.deepEqual(api.map((c) => c.seller), [null, null, null, 'S 1', 'S 1'], 'başlık yalnız droplet isteklerinde');
  assert.equal(calls.filter((c) => c.path == RESOLVE).length, 1, 'droplet için tek session');
});

test('seller.integration(resourceName) kısayolu aynı uçlara gider', async () => {
  const calls = recordFetch((c) => {
    if (c.path.endsWith('/integrations/market-task')) { return jsonResponse({ success: true, data: { jobId: 'j' } }); }
    return jsonResponse({ success: true, data: { resourceName: 'Ticimax', status: 'connected' } });
  });
  const ticimax = createPixaClient(CFG).useSeller('S-1').integration(ResourceName.Ticimax);
  assert.equal(ticimax.resourceName, 'Ticimax');
  await ticimax.status();
  await ticimax.fetchProducts();
  await ticimax.job('j');
  assert.deepEqual(calls.map((c) => [c.method, c.origin + c.path]), [
    ['GET', LAB + '/api/partner/v1/sellers/S-1/integrations/Ticimax'],
    ['POST', 'https://firma.test/api/public/v1/integrations/market-task'],
    ['GET', 'https://firma.test/api/public/v1/integrations/jobs'],
  ]);
  assert.equal(calls[2].search.get('limit'), null);
});

test('partner.usage → droplet GET /partner/usage?days, satıcı başlığı yok', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { days: 7, total: { totalRequests: 3, errors: 0, byEndpoint: [] }, sellers: [] } }));
  const pixa = createPixaClient({ auth: AUTH });
  const u = await pixa.useSeller('S-1').partner.usage({ days: 7 });
  assert.equal(u.data.total.totalRequests, 3);
  await pixa.partner.usage();
  const api = calls.filter((c) => c.path != RESOLVE);
  assert.deepEqual(api.map((c) => c.origin + c.path), [DROPLET + '/partner/usage', DROPLET + '/partner/usage']);
  assert.equal(api[0].search.get('days'), '7');
  assert.equal(api[1].search.get('days'), null);
  assert.ok(api.every((c) => c.seller == null));
});

test('ana istemcide integration() istek atmadan seller_required fırlatır', () => {
  const calls = recordFetch();
  const pixa = createPixaClient(CFG);
  assert.throws(() => pixa.integration('Ticimax'), (e) => e instanceof PixaApiError && e.code == 'seller_required');
  assert.equal(calls.length, 0);
});

test('hata kodu eşlemesi — nesne ve düz-string error biçimleri', async () => {
  const cases = [
    [403, { success: false, error: { status_code: 403, code: 'seller_not_allowed', message: 'İzin yok' } }, 'seller_not_allowed'],
    [404, { success: false, error: 'seller_not_found', message: 'Satıcı yok' }, 'seller_not_found'],
    [409, { success: false, error: 'seller_not_connected' }, 'seller_not_connected'],
    [409, { success: false, error: { status_code: 409, code: 'seller_ambiguous', message: 'Birden fazla' } }, 'seller_ambiguous'],
    [422, { success: false, error: { code: 'invalid_credentials', message: 'Geçersiz anahtar' } }, 'invalid_credentials'],
    [400, { success: false, error: 'seller_required', message: 'Satıcı başlığı gerekli' }, 'seller_required'],
    [403, { success: false, error: { status_code: 403, code: 'ip_not_allowed', message: 'IP' } }, 'ip_not_allowed'],
    [403, { success: false, error: { status_code: 403, code: 'partner_not_allowed', message: 'Partner değil' } }, 'partner_not_allowed'],
    [409, { success: false, error: { status_code: 409, code: 'seller_ref_exists', message: 'Var' } }, 'seller_ref_exists'],
    [400, { success: false, error: { status_code: 400, code: 'unsupported_resource', message: 'Yok' } }, 'unsupported_resource'],
    [503, { success: false, error: { status_code: 503, code: 'partner_unavailable', message: 'Lab yok' } }, 'partner_unavailable'],
  ];
  for (const [status, body, code] of cases) {
    recordFetch(() => jsonResponse(body, status));
    const seller = createPixaClient({ ...CFG, retry: false }).useSeller('1');
    await assert.rejects(() => seller.integration('Ticimax').status(), (e) => {
      assert.ok(e instanceof PixaApiError);
      assert.equal(e.statusCode, status);
      assert.equal(e.code, code);
      assert.ok(e.message && e.message.length > 0);
      return true;
    });
  }
  const values = Object.values(PARTNER_ERROR_CODES);
  for (const c of ['ip_not_allowed', 'partner_not_allowed', 'seller_ref_exists', 'unsupported_resource', 'partner_unavailable']) {
    assert.ok(values.includes(c), c);
  }
});

test('ResourceName yalnız string üyeleri taşır', () => {
  assert.equal(ResourceName.Ticimax, 'Ticimax');
  assert.equal(ResourceName.Trendyol, 'Trendyol');
  assert.ok(Object.values(ResourceName).every((v) => typeof v == 'string'));
  assert.throws(() => createPixaClient(CFG).useSeller('1').integrations.status(''), /resourceName/);
});

test('baseUrl yalnız origin ise (lokal) API yolu eklenir, session atlanır', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { userId: 1 } }));
  await createPixaClient({ baseUrl: 'http://localhost:3000', auth: AUTH }).system.getCurrentUser();
  await createPixaClient({ baseUrl: 'http://localhost:3000/', auth: AUTH }).system.getCurrentUser();
  await createPixaClient({ baseUrl: BASE, auth: AUTH }).system.getCurrentUser();
  assert.deepEqual(calls.map((c) => c.origin + c.path), [
    'http://localhost:3000/api/public/v1/me',
    'http://localhost:3000/api/public/v1/me',
    BASE + '/me',
  ]);
});

test('seller.integrations.createOrder — /orders/manual, targetPlatform ve X-Pixa-Seller', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { purchaseNumber: 'S1', id: 1, target: { platform: 'Ticimax', ok: true, orderId: '9', message: '' } } }));
  const ticimax = createPixaClient(CFG).useSeller('S-1').integration(ResourceName.Ticimax);
  const res = await ticimax.createOrder({ purchaseNumber: 'S1', products: [] });
  assert.equal(res.data.target.orderId, '9');
  assert.deepEqual(calls.map((c) => [c.method, c.origin + c.path]), [['POST', 'https://firma.test/api/public/v1/orders/manual']]);
  assert.deepEqual(calls[0].body, { purchaseNumber: 'S1', products: [], targetPlatform: 'Ticimax' });
  assert.equal(calls[0].seller, 'S-1');
});

test('createOrder — yanıtta target yoksa (eski sunucu) ok:false ve açık uyarı döner', async () => {
  recordFetch(() => jsonResponse({ success: true, data: { purchaseNumber: 'S2', id: 2 } }));
  const res = await createPixaClient(CFG).useSeller('S-1').integrations.createOrder(ResourceName.Ticimax, { purchaseNumber: 'S2', products: [] });
  assert.equal(res.data.id, 2);
  assert.equal(res.data.target.ok, false);
  assert.equal(res.data.target.code, 'target_not_written');
  assert.equal(res.data.target.platform, 'Ticimax');
  assert.equal(res.data.target.orderId, '');
  assert.match(res.data.target.message, /siteye yazılmadı/);
});
