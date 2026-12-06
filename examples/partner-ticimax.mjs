// Partner akışı: bir satıcıya Ticimax entegrasyonu kurup ürünlerini çekmek.
//
//   nvm use 20 && npm run build
//   PIXA_EMAIL=... PIXA_API_TOKEN=... SELLER_ID=... \
//   PIXA_BASE_URL=http://localhost:3000 \            # opsiyonel (lokal droplet)
//   TICIMAX_SITE=... TICIMAX_API_KEY=... \           # opsiyonel (kurulum için)
//   node examples/partner-ticimax.mjs
//
// Ya da: node --env-file=examples/.env examples/partner-ticimax.mjs  (Node 20.6+)
// API token ve Ticimax anahtarı hiçbir adımda ekrana yazdırılmaz.
import { createPixaClient, PixaApiError } from '../dist/index.js';

let env = process.env;
let email = env.PIXA_EMAIL;
let apiToken = env.PIXA_API_TOKEN;
let baseUrl = env.PIXA_BASE_URL || undefined;
let sellerId = env.SELLER_ID;
let ticimaxSite = env.TICIMAX_SITE;
let ticimaxApiKey = env.TICIMAX_API_KEY;

if (!email || !apiToken || !sellerId) {
  console.error('PIXA_EMAIL, PIXA_API_TOKEN ve SELLER_ID gerekli (bkz. examples/.env.example).');
  process.exit(1);
}

let sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let step = (n, title) => console.log(`\n[${n}] ${title}`);

let pixa = createPixaClient({ baseUrl, auth: { email, apiToken }, timeoutMs: 30000 });

try {
  step(1, 'Kimlik (/me)');
  let me = await pixa.system.getCurrentUser();
  let partner = me.data.partner;
  console.log(`  userId=${me.data.userId} partner=${partner ? partner.enabled : 'yok'}`
    + (partner ? ` satıcı sayısı=${partner.sellerCount}` : ''));

  step(2, 'Kurulabilir entegrasyonlar');
  let available = await pixa.partner.listAvailableIntegrations();
  for (let it of available.data || []) {
    let fields = (it.fields || []).map((f) => f.key + (f.required ? '*' : '')).join(', ');
    console.log(`  ${it.platform}: ${fields}`);
  }

  step(3, 'Satıcılar (ilk 10)');
  let sellers = await pixa.partner.listSellers({ query: { limit: 10 } });
  console.log(`  toplam=${sellers.total != null ? sellers.total : '?'}`);
  for (let s of sellers.data || []) {
    console.log(`  #${s.accountId} ${s.sellerRef || '-'} ${s.companyTitle || ''} [${(s.integrations || []).join(', ')}]`);
  }

  step(4, `Satıcı görünümü (useSeller ${sellerId})`);
  let seller = pixa.useSeller(sellerId);
  let ticimax = seller.integration('Ticimax');

  step(5, 'Ticimax durumu');
  let st = await ticimax.status();
  console.log(`  ${st.data.platform}: ${st.data.status}`);

  if (ticimaxSite && ticimaxApiKey) {
    step(6, 'Ticimax kurulumu (setup)');
    // Anahtar adları (site, ApiKey, ssl) 2. adımdaki Ticimax `fields` listesiyle aynı olmalı.
    let setup = await ticimax.setup({ site: ticimaxSite, ApiKey: ticimaxApiKey, ssl: "1" });
    console.log(`  ${setup.data.platform}: ${setup.data.status}`);
  } else {
    step(6, 'Kurulum atlandı (TICIMAX_SITE / TICIMAX_API_KEY yok)');
  }

  step(7, 'Ürün çekme işi (fetchProducts)');
  let started = await ticimax.fetchProducts();
  let jobId = started.data && started.data.jobId;
  console.log(`  jobId=${jobId != null ? jobId : '(dönmedi)'}`);

  if (jobId != null) {
    step(8, 'İş durumu (5 deneme, 3 sn arayla)');
    for (let i = 1; i <= 5; i++) {
      let job = await ticimax.job(jobId);
      let jobs = job.data && Array.isArray(job.data.jobs) ? job.data.jobs : [];
      let state = jobs.length > 0 ? jobs[0].status : 'bulunamadı';
      console.log(`  deneme ${i}: ${state}`);
      if (state == 'finished' || state == 'error') { break; }
      if (i < 5) { await sleep(3000); }
    }
  }

  step(9, 'Satıcının ürünleri (ilk sayfa)');
  let products = await seller.products.listProducts({ query: { limit: 5 } });
  console.log(`  toplam=${products.pagination ? products.pagination.total : products.count}`);
  for (let p of products.data || []) {
    console.log(`  #${p.id} ${p.sku || ''} ${p.name || ''}`);
  }
} catch (e) {
  if (e instanceof PixaApiError) {
    console.error(`\nPixaApiError ${e.statusCode != null ? e.statusCode : '-'} (${e.code}): ${e.message}`
      + `  [request_id=${e.requestId || '-'}]`);
    process.exit(2);
  }
  throw e;
}
