// Otomatik sayfalama: pixa.paginate ile tüm siparişleri dolaş (SDK sonraki sayfaları otomatik çeker).
//
//   nvm use 20 && npm run build
//   PIXA_BASE_URL=... PIXA_EMAIL=... PIXA_API_TOKEN=... node examples/list-all-orders.mjs
//
import { createPixaClient, PixaApiError } from '../dist/index.js';

const { PIXA_BASE_URL: baseUrl, PIXA_EMAIL: email, PIXA_API_TOKEN: apiToken } = process.env;
if (!baseUrl || !email || !apiToken) {
  console.error('PIXA_BASE_URL, PIXA_EMAIL ve PIXA_API_TOKEN gerekli.');
  process.exit(1);
}

const pixa = createPixaClient({ baseUrl, auth: { email, apiToken }, timeoutMs: 30000 });

try {
  let total = 0;
  // status=4 örnek bir filtre; kendi senaryonuza göre değiştirin.
  for await (const order of pixa.paginate(pixa.orders.listOrders, { query: { limit: 100, status: 4 } })) {
    total++;
    if (total <= 5) { console.log(`  #${order.id} ${order.platform ?? ''} ${order.purchaseNumber ?? ''}`); }
  }
  console.log(`Toplam ${total} sipariş dolaşıldı.`);
} catch (e) {
  if (e instanceof PixaApiError) {
    console.error(`PixaApiError ${e.statusCode} (${e.code}): ${e.message}  [request_id=${e.requestId}]`);
    process.exit(2);
  }
  throw e;
}
