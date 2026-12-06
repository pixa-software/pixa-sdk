// Partner / satıcı katmanı testleri (offline, mock fetch). dist/ üzerinden import eder → önce `npm run build`.
import { test } from 'node:test';
import assert from 'node:assert';
import { createPixaClient, PixaApiError, SELLER_HEADER, PARTNER_ERROR_CODES } from '../dist/index.js';

const BASE = 'https://firma.test/api/public/v1';
const CFG = { baseUrl: BASE, auth: { email: 'a@b.com', apiToken: 'TKN' } };

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** fetch'i mock'lar; her isteği { method, path, search, seller, body } olarak kaydeder. */
function recordFetch(responder) {
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    const url = new URL(req.url);
    const text = req.method == 'GET' || req.method == 'HEAD' ? '' : await req.clone().text();
    const call = {
      method: req.method,
      path: url.pathname.replace('/api/public/v1', ''),
      search: url.searchParams,
      seller: req.headers.get(SELLER_HEADER),
      auth: req.headers.get('authorization'),
      body: text ? JSON.parse(text) : undefined,
    };
    calls.push(call);
    return responder ? responder(call) : jsonResponse({ success: true, request_id: 'r', data: {} });
  };
  return calls;
}

test('useSeller istek atmaz; görünüm başlık ekler, ana istemci eklemez', async () => {
  const calls = recordFetch(() => jsonResponse({ success: true, data: { userId: 1 } }));
  const pixa = createPixaClient(CFG);
  const seller = pixa.useSeller(1234);
  assert.equal(calls.length, 0, 'useSeller istek atmamalı');
  assert.equal(seller.sellerId, '1234');

  await seller.system.getCurrentUser();
  await pixa.system.getCurrentUser();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].seller, '1234');
  assert.equal(calls[1].seller, null, 'ana istemci başlıksız kalmalı');
  assert.equal(calls[0].auth, calls[1].auth, 'aynı kimlik bilgisi');
});

test('seller görünümünde kullanıcı headers korunur, X-Pixa-Seller eklenir', async () => {
  let seen;
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    seen = { seller: req.headers.get(SELLER_HEADER), custom: req.headers.get('x-custom') };
    return jsonResponse({ success: true, data: [] });
  };
  const seller = createPixaClient(CFG).useSeller('77');
  await seller.products.listProducts({ query: { limit: 1 }, headers: { 'X-Custom': 'v' } });
  assert.deepEqual(seen, { seller: '77', custom: 'v' });
});

test('seller görünümünde paginate de başlıkla çalışır', async () => {
  const calls = recordFetch((c) => {
    const offset = Number(c.search.get('offset') || 0);
    if (offset == 0) {
      return jsonResponse({ success: true, pagination: { hasMore: true, nextOffset: 1 }, data: [{ id: 1 }] });
    }
    return jsonResponse({ success: true, pagination: { hasMore: false, nextOffset: null }, data: [{ id: 2 }] });
  });
  const seller = createPixaClient(CFG).useSeller('9');
  const ids = [];
  for await (const row of seller.paginate(seller.products.listProducts, { query: { limit: 1 } })) { ids.push(row.id); }
  assert.deepEqual(ids, [1, 2]);
  assert.deepEqual(calls.map((c) => c.seller), ['9', '9']);
});

test('partner.listAvailableIntegrations / listSellers / getSeller — yöntem + yol + sorgu', async () => {
  const calls = recordFetch((c) => {
    if (c.path == '/partner/integrations/available') {
      return jsonResponse({ success: true, data: [{ platform: 'Ticimax', fields: [{ key: 'site', required: true }] }] });
    }
    if (c.path == '/partner/sellers') {
      return jsonResponse({ success: true, total: 3, data: [{ accountId: 5, sellerRef: 'S-1', companyTitle: 'X', integrations: ['Ticimax'] }] });
    }
    return jsonResponse({ success: true, data: { accountId: 5, sellerRef: 'S-1', companyTitle: 'X', integrations: [] } });
  });
  const pixa = createPixaClient(CFG);

  const av = await pixa.partner.listAvailableIntegrations();
  assert.equal(av.data[0].platform, 'Ticimax');
  assert.equal(av.data[0].fields[0].required, true);

  const ls = await pixa.partner.listSellers({ query: { sellerRef: 'S-1', limit: 10, offset: 20 } });
  assert.equal(ls.total, 3);
  assert.equal(ls.data[0].accountId, 5);

  const one = await pixa.partner.getSeller(5);
  assert.equal(one.data.sellerRef, 'S-1');

  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['GET', '/partner/integrations/available'],
    ['GET', '/partner/sellers'],
    ['GET', '/partner/sellers/5'],
  ]);
  assert.equal(calls[1].search.get('sellerRef'), 'S-1');
  assert.equal(calls[1].search.get('limit'), '10');
  assert.equal(calls[1].search.get('offset'), '20');
  assert.ok(calls.every((c) => c.seller == null), 'ana istemcide başlık yok');
});

test('seller.integration — setup/status/disconnect/fetchProducts/job yöntem + yol + gövde', async () => {
  const calls = recordFetch((c) => {
    if (c.path == '/integrations/market-task') { return jsonResponse({ success: true, data: { jobId: 'job-1' } }); }
    if (c.path == '/integrations/jobs') { return jsonResponse({ success: true, data: { jobId: 'job-1', state: 'running' } }); }
    const status = c.method == 'POST' ? 'connected' : 'not_connected';
    return jsonResponse({ success: true, data: { platform: 'Ticimax', status } });
  });
  const integ = createPixaClient(CFG).useSeller('42').integration('Ticimax');

  const s1 = await integ.setup({ site: 'x.example', apiKey: 'K' });
  assert.equal(s1.data.status, 'connected');
  await integ.status();
  await integ.disconnect();
  const fp = await integ.fetchProducts();
  assert.equal(fp.data.jobId, 'job-1');
  const j = await integ.job('job-1');
  assert.equal(j.data.state, 'running');

  assert.deepEqual(calls.map((c) => [c.method, c.path]), [
    ['POST', '/partner/integrations'],
    ['GET', '/partner/integrations/Ticimax'],
    ['DELETE', '/partner/integrations/Ticimax'],
    ['POST', '/integrations/market-task'],
    ['GET', '/integrations/jobs'],
  ]);
  assert.deepEqual(calls[0].body, { platform: 'Ticimax', credentials: { site: 'x.example', apiKey: 'K' } });
  assert.deepEqual(calls[3].body, { platform: 'Ticimax', action: 'fetchProducts' });
  assert.equal(calls[4].search.get('jobId'), 'job-1');
  assert.ok(calls.every((c) => c.seller == '42'), 'tüm isteklerde X-Pixa-Seller: 42');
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
    [409, { success: false, error: { status_code: 409, type: 'conflict_error', code: 'seller_ambiguous', message: 'Kod birden fazla satıcıda' } }, 'seller_ambiguous'],
    [422, { success: false, error: { code: 'invalid_credentials', message: 'Geçersiz anahtar' } }, 'invalid_credentials'],
    [400, { success: false, error: 'seller_required', message: 'Satıcı başlığı gerekli' }, 'seller_required'],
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
  assert.ok(Object.values(PARTNER_ERROR_CODES).includes('invalid_credentials'));
  assert.ok(Object.values(PARTNER_ERROR_CODES).includes('seller_ambiguous'));
});

test('baseUrl yalnız origin ise (lokal) API yolu eklenir, resolve atlanır', async () => {
  const urls = [];
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    urls.push(req.url);
    return jsonResponse({ success: true, data: { userId: 1 } });
  };
  await createPixaClient({ baseUrl: 'http://localhost:3000', auth: CFG.auth }).system.getCurrentUser();
  await createPixaClient({ baseUrl: 'http://localhost:3000/', auth: CFG.auth }).system.getCurrentUser();
  await createPixaClient({ baseUrl: BASE, auth: CFG.auth }).system.getCurrentUser();
  assert.deepEqual(urls, [
    'http://localhost:3000/api/public/v1/me',
    'http://localhost:3000/api/public/v1/me',
    BASE + '/me',
  ]);
});
