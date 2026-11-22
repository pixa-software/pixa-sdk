// Contract testleri (offline): spec/openapi.v1.json'daki yanıt şemaları ↔ gerçekçi yanıt gövdeleri.
// Amaç: servisin döndürdüğü şekil ile spec'te beyan ettiğimiz model arasında "drift" yakalamak.
// Canlı sürüm: `node scripts/contract-live.mjs` (env kredensiyeli; CI'da çalışmaz).
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateResponse, allOperationIds, operationInfo, formatErrors } from './contract/validator.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIX_DIR = join(__dirname, 'contract', 'fixtures');

// 1) Her operasyonun 200 şeması derlenebilmeli (kırık $ref / geçersiz şema = spec bozulması).
test('tüm 200 yanıt şemaları derlenir (kırık $ref yok)', () => {
  const ids = allOperationIds();
  assert.ok(ids.length >= 80, 'operationId sayısı beklenenden az: ' + ids.length);
  const broken = [];
  for (const id of ids) {
    const info = operationInfo(id);
    if (!info || !info.schema) { continue; }
    try {
      // Boş obje ile doğrulama — amaç şemanın derlenmesi (hata atmaması); sonucun ok'u önemsiz.
      validateResponse(id, {});
    } catch (e) {
      broken.push(`${id}: ${e && e.message}`);
    }
  }
  assert.deepEqual(broken, [], 'Derlenemeyen şemalar:\n' + broken.join('\n'));
});

// 2) Fixture'lar (gerçekçi yanıt gövdeleri) ilgili operasyon şemasına uymalı.
const fixtures = readdirSync(FIX_DIR).filter((f) => f.endsWith('.json'));
for (const file of fixtures) {
  const operationId = file.replace(/\.json$/, '');
  test(`fixture şemaya uyuyor — ${operationId}`, () => {
    const body = JSON.parse(readFileSync(join(FIX_DIR, file), 'utf8'));
    const res = validateResponse(operationId, body);
    assert.ok(res.ok, `${operationId} drift:\n` + formatErrors(res.errors).join('\n'));
  });
}

// 3) Negatif: bilinçli bozuk gövde (liste ucunda data obje) doğrulamada DÜŞMELİ.
test('negatif: drift yakalanıyor (listOrders.data obje olamaz)', () => {
  const res = validateResponse('listOrders', { success: true, data: { nope: 1 } });
  assert.equal(res.ok, false, 'Bozuk gövde yanlışlıkla geçti — doğrulayıcı drift yakalamıyor');
});
