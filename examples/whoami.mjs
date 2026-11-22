// Canlı doğrulama: GET /me. Kendi tenant bilgilerinizle çalıştırın (SDK gerçek token'ı loglamaz).
//
//   nvm use 20
//   npm run build
//   PIXA_BASE_URL="https://<firma>.pixa.../api/public/v1" \
//   PIXA_EMAIL="eposta@firma.com" \
//   PIXA_API_TOKEN="..." \
//   node examples/whoami.mjs
//
import { createPixaClient, PixaApiError } from '../dist/index.js';

const baseUrl = process.env.PIXA_BASE_URL;
const email = process.env.PIXA_EMAIL;
const apiToken = process.env.PIXA_API_TOKEN;

if (!baseUrl || !email || !apiToken) {
  console.error('PIXA_BASE_URL, PIXA_EMAIL ve PIXA_API_TOKEN ortam değişkenleri gerekli.');
  process.exit(1);
}

const pixa = createPixaClient({
  baseUrl,
  auth: { email, apiToken },
  timeoutMs: 30000,
  onRequestId: (id, ctx) => console.log(`[${ctx.operationId}] request_id=${id} ok=${ctx.ok}`),
});

try {
  const me = await pixa.system.getCurrentUser();
  console.log('Kimlik:', me.data); // UserContext: { userId, name, surname, email, userType, greeting }

  const orders = await pixa.orders.listOrders({ query: { limit: 3 } });
  console.log(`Son ${orders.count} sipariş (toplam ${orders.pagination?.total}):`);
  for (const o of orders.data ?? []) {
    console.log(`  #${o.id} ${o.platform ?? ''} ${o.purchaseNumber ?? ''} — status=${o.status}`);
  }
} catch (e) {
  if (e instanceof PixaApiError) {
    console.error(`PixaApiError ${e.statusCode} (${e.code}): ${e.message}  [request_id=${e.requestId}]`);
    process.exit(2);
  }
  throw e;
}
