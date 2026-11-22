// Kargo etiketi çekme + tipli hata yönetimi. Etiket yoksa/oluşmadıysa PixaApiError ile ele alınır.
//
//   nvm use 20 && npm run build
//   PIXA_BASE_URL=... PIXA_EMAIL=... PIXA_API_TOKEN=... ORDER_ID=123 node examples/cargo-label.mjs
//
import { createPixaClient, PixaApiError } from '../dist/index.js';

const { PIXA_BASE_URL: baseUrl, PIXA_EMAIL: email, PIXA_API_TOKEN: apiToken, ORDER_ID } = process.env;
if (!baseUrl || !email || !apiToken || !ORDER_ID) {
  console.error('PIXA_BASE_URL, PIXA_EMAIL, PIXA_API_TOKEN ve ORDER_ID gerekli.');
  process.exit(1);
}

const pixa = createPixaClient({
  baseUrl,
  auth: { email, apiToken },
  timeoutMs: 30000,
  onRequestId: (id, ctx) => console.log(`[${ctx.operationId}] request_id=${id} ok=${ctx.ok}`),
});

try {
  const res = await pixa.orders.getOrderCargoLabel({ path: { id: Number(ORDER_ID) } });
  const label = res.data; // CargoLabel: { pdfLink, zplLink, ... }
  console.log('PDF :', label.pdfLink ?? '(yok)');
  console.log('ZPL :', label.zplLink ?? '(yok)');
} catch (e) {
  if (e instanceof PixaApiError) {
    // 404 = etiket yok, 409/422 = henüz oluşmadı gibi durumlar burada tiplidir.
    console.error(`Etiket alınamadı — ${e.statusCode} (${e.code}): ${e.message}  [request_id=${e.requestId}]`);
    process.exit(2);
  }
  throw e;
}
