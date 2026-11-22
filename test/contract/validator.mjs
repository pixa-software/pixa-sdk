// Contract doğrulayıcı: bir API yanıt gövdesini spec/openapi.v1.json'daki ilgili operasyonun
// 200 yanıt şemasına göre doğrular. "Drift" = servisin döndürdüğü gerçek şekil, spec'te beyan ettiğimiz
// modelden sapıyor. Offline (fixture) ve canlı modda aynı doğrulayıcı kullanılır.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SPEC_PATH = join(__dirname, '..', '..', 'spec', 'openapi.v1.json');

// OpenAPI 3.0 `nullable: true` → JSON Schema'da null'a izin ver. Ajv bu anahtarı bilmez; null değerler
// aksi halde doğrulamada düşer. Her nullable düğümü { anyOf: [ <düğüm>, { type: 'null' } ] } ile sarar.
function stripNullable(node) {
  if (Array.isArray(node)) { return node.map(stripNullable); }
  if (!node || typeof node !== 'object') { return node; }
  const isNullable = node.nullable === true;
  const out = {};
  for (const k of Object.keys(node)) {
    if (k === 'nullable') { continue; }
    out[k] = stripNullable(node[k]);
  }
  if (isNullable) { return { anyOf: [out, { type: 'null' }] }; }
  return out;
}

let _ajv = null;
let _specRaw = null;
let _opIndex = null;

function load() {
  if (_ajv) { return; }
  _specRaw = JSON.parse(readFileSync(SPEC_PATH, 'utf8'));
  const spec = stripNullable(_specRaw);
  _ajv = new Ajv({ strict: false, allErrors: true, allowUnionTypes: true });
  addFormats(_ajv);
  // Tüm spec'i $id ile ekle → #/components/schemas/... ref'leri çözülür.
  _ajv.addSchema({ ...spec, $id: 'pixaspec' }, 'pixaspec');

  // operationId → 200 yanıt şema ref adı (ör. OrderListResponse) indeksle.
  _opIndex = {};
  for (const p of Object.keys(_specRaw.paths || {})) {
    for (const m of Object.keys(_specRaw.paths[p])) {
      const op = _specRaw.paths[p][m];
      if (!op || !op.operationId) { continue; }
      const ok = op.responses && (op.responses['200'] || op.responses['201']);
      const schema = ok && ok.content && ok.content['application/json'] && ok.content['application/json'].schema;
      _opIndex[op.operationId] = { path: p, method: m.toUpperCase(), schema: schema || null };
    }
  }
}

/** operationId → { path, method, schema } (spec indeksinden). */
export function operationInfo(operationId) {
  load();
  return _opIndex[operationId] || null;
}

/** Tüm operationId'ler. */
export function allOperationIds() {
  load();
  return Object.keys(_opIndex).sort();
}

/**
 * Bir yanıt gövdesini operasyonun 200 şemasına göre doğrular.
 * @returns {{ ok: boolean, errors: object[]|null, skipped?: string }}
 */
export function validateResponse(operationId, body) {
  load();
  const info = _opIndex[operationId];
  if (!info) { return { ok: false, errors: [{ message: 'Bilinmeyen operationId: ' + operationId }] }; }
  if (!info.schema) { return { ok: true, errors: null, skipped: '200 JSON şeması yok' }; }
  // Şemayı pixaspec köküne göre çözmek için geçici bir ref-şema derle.
  const refSchema = stripNullable(info.schema);
  // $ref'ler '#/components/...' biçiminde → pixaspec köküne yönlendir.
  const rebased = rebaseRefs(refSchema, 'pixaspec');
  const validate = _ajv.compile(rebased);
  const ok = validate(body);
  return { ok: !!ok, errors: ok ? null : validate.errors };
}

// '#/components/...' ref'lerini 'pixaspec#/components/...' yapar (eklenen spec $id'sine).
function rebaseRefs(node, specId) {
  if (Array.isArray(node)) { return node.map((n) => rebaseRefs(n, specId)); }
  if (!node || typeof node !== 'object') { return node; }
  const out = {};
  for (const k of Object.keys(node)) {
    if (k === '$ref' && typeof node[k] === 'string' && node[k].startsWith('#/')) {
      out[k] = specId + node[k];
    } else {
      out[k] = rebaseRefs(node[k], specId);
    }
  }
  return out;
}

/** Ajv hatalarını tek satırlık okunur dizgilere çevirir. */
export function formatErrors(errors) {
  if (!errors) { return []; }
  return errors.map((e) => `${e.instancePath || '(kök)'} ${e.message}` + (e.params && Object.keys(e.params).length ? ` ${JSON.stringify(e.params)}` : ''));
}
