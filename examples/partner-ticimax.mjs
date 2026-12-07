// Partner akışı: bir satıcıya Ticimax entegrasyonu kurup ürünlerini çekmek.
//
//   nvm use 20 && npm run build
//   PIXA_EMAIL=... PIXA_API_TOKEN=... SELLER_REF=... \
//   TICIMAX_SITE=... TICIMAX_API_KEY=... \           # opsiyonel (kurulum için)
//   node examples/partner-ticimax.mjs
//
// Ya da: node --env-file=examples/.env examples/partner-ticimax.mjs  (Node 20.6+)
// Adres girilmez: SDK oturum açarken (POST /api/public/session) firmanızın API adresini kendisi bulur.
// API token ve Ticimax anahtarı hiçbir adımda ekrana yazdırılmaz.
import { createPixaClient, PixaApiError, ResourceName } from '../dist/index.js';

let env = process.env;
let email = env.PIXA_EMAIL;
let apiToken = env.PIXA_API_TOKEN;
let sellerRef = env.SELLER_REF;
let ticimaxSite = env.TICIMAX_SITE;
let ticimaxApiKey = env.TICIMAX_API_KEY;

if (!email || !apiToken || !sellerRef) {
  console.error('PIXA_EMAIL, PIXA_API_TOKEN ve SELLER_REF gerekli (bkz. examples/.env.example).');
  process.exit(1);
}

let sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let step = (n, title) => console.log(`\n[${n}] ${title}`);

let pixa = createPixaClient({ auth: { email, apiToken }, timeoutMs: 30000 });

try {
  step(1, 'Oturum (connect)');
  let session = await pixa.connect();
  let partner = session.partner;
  console.log(`  firma=${session.account ? session.account.companyTitle : '-'} partner=${partner ? partner.enabled : 'yok'}`
    + (partner ? ` satıcı sayısı=${partner.sellerCount}` : ''));

  step(2, 'Kurulabilir entegrasyonlar');
  let available = await pixa.partner.availableIntegrations();
  for (let it of available.data || []) {
    let fields = (it.fields || []).map((f) => f.key + (f.required ? '*' : '')).join(', ');
    console.log(`  ${it.resourceName}: ${fields}`);
  }

  step(3, 'Satıcılar (ilk 10)');
  let sellers = await pixa.partner.sellers.list({ limit: 10 });
  let total = sellers.pagination ? sellers.pagination.total : null;
  console.log(`  toplam=${total != null ? total : '?'}`);
  for (let s of sellers.data || []) {
    console.log(`  ${s.sellerRef} ${s.companyTitle || ''} (${s.status}) [${(s.integrations || []).join(', ')}]`);
  }

  step(4, `Satıcı görünümü (useSeller ${sellerRef})`);
  let seller = pixa.useSeller(sellerRef);
  let ticimax = seller.integration(ResourceName.Ticimax);

  step(5, 'Ticimax durumu');
  let st = await ticimax.status();
  console.log(`  ${st.data.resourceName}: ${st.data.status}`);

  if (ticimaxSite && ticimaxApiKey) {
    step(6, 'Ticimax kurulumu (setup)');
    // Anahtar adları (site, ApiKey, ssl) 2. adımdaki Ticimax `fields` listesiyle aynı olmalı.
    let setup = await ticimax.setup({ site: ticimaxSite, ApiKey: ticimaxApiKey, ssl: "1" });
    console.log(`  ${setup.data.resourceName}: ${setup.data.status}`);
  } else {
    step(6, 'Kurulum atlandı (TICIMAX_SITE / TICIMAX_API_KEY yok)');
  }

  step(7, 'Ürün çekme işi (fetchProducts)');
  let started = await ticimax.fetchProducts();
  let jobId = started.data && started.data.jobId;
  console.log(`  jobId=${jobId != null ? jobId : '(dönmedi)'}`);

  if (jobId != null) {
    step(8, 'İş durumu ve sonucu (5 deneme, 3 sn arayla)');
    for (let i = 1; i <= 5; i++) {
      let job = await ticimax.job(jobId, { limit: 5 });
      let jobs = job.data && Array.isArray(job.data.jobs) ? job.data.jobs : [];
      let state = jobs.length > 0 ? jobs[0].status : 'bulunamadı';
      console.log(`  deneme ${i}: ${state}`);
      if (state == 'finished') {
        let pg = job.data.productsPagination;
        console.log(`  toplam ürün=${pg && pg.total != null ? pg.total : '?'}`);
        for (let p of job.data.products || []) {
          console.log(`  #${p.id} ${p.sku || ''} ${p.name || ''}`);
        }
      }
      if (state == 'finished' || state == 'error') { break; }
      if (i < 5) { await sleep(3000); }
    }
  }
} catch (e) {
  if (e instanceof PixaApiError) {
    console.error(`\nPixaApiError ${e.statusCode != null ? e.statusCode : '-'} (${e.code}): ${e.message}`
      + `  [request_id=${e.requestId || '-'}]`);
    process.exit(2);
  }
  throw e;
}
