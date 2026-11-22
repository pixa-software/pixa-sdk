// Canlı contract doğrulama: gerçek tenant'tan SALT-OKUNUR GET yanıtlarını çeker ve spec şemasına göre
// doğrular. Drift (gerçek şekil ≠ beyan edilen model) varsa raporlar. VERİ YAZMAZ.
//
//   nvm use 20 && npm run build
//   PIXA_BASE_URL="https://<firma>.pixa.../api/public/v1" \
//   PIXA_EMAIL="eposta@firma.com" PIXA_API_TOKEN="..." \
//   node scripts/contract-live.mjs
//
// Not: yalnız GET uçları çağrılır; hiçbir POST/PUT/DELETE tetiklenmez.
import { createPixaClient, PixaApiError } from '../dist/index.js';
import { validateResponse, formatErrors } from '../test/contract/validator.mjs';

const { PIXA_BASE_URL: baseUrl, PIXA_EMAIL: email, PIXA_API_TOKEN: apiToken } = process.env;
if (!baseUrl || !email || !apiToken) {
  console.error('PIXA_BASE_URL, PIXA_EMAIL ve PIXA_API_TOKEN gerekli.');
  process.exit(1);
}

const pixa = createPixaClient({ baseUrl, auth: { email, apiToken }, timeoutMs: 30000 });

// Güvenli, yan-etkisiz GET uçları (operationId → çağrı).
const TARGETS = [
  { op: 'getCurrentUser', call: () => pixa.system.getCurrentUser() },
  { op: 'getEnums', call: () => pixa.account.getEnums({ query: { type: 'status' } }) },
  { op: 'listDefinitions', call: () => pixa.account.listDefinitions() },
  { op: 'listCargoProviders', call: () => pixa.orders.listCargoProviders() },
  { op: 'listOrders', call: () => pixa.orders.listOrders({ query: { limit: 1 } }) },
];

let drift = 0;
let failed = 0;

for (const t of TARGETS) {
  try {
    const res = await t.call();
    const v = validateResponse(t.op, res.raw);
    if (v.skipped) {
      console.log(`SKIP  ${t.op} — ${v.skipped}`);
    } else if (v.ok) {
      console.log(`OK    ${t.op}`);
    } else {
      drift++;
      console.log(`DRIFT ${t.op}:`);
      for (const line of formatErrors(v.errors)) { console.log('        ' + line); }
    }
  } catch (e) {
    failed++;
    if (e instanceof PixaApiError) {
      console.log(`ERR   ${t.op} — ${e.statusCode} (${e.code}): ${e.message} [request_id=${e.requestId}]`);
    } else {
      console.log(`ERR   ${t.op} — ${e && e.message}`);
    }
  }
}

console.log(`\nÖzet: ${TARGETS.length} uç · drift=${drift} · hata=${failed}`);
process.exit(drift > 0 ? 3 : 0); // drift → non-zero (CI dışı; manuel/istek üzerine)
