import { defineConfig } from '@hey-api/openapi-ts';

// Faz 1 — spec snapshot'ından (Faz 0 çıktısı) tipli client üretir.
// Kaynak: spec/openapi.v1.json (Pixa Public API'nin yayınlanan OpenAPI tanımı; /api/public/openapi.json).
// Çalışma zamanı: fetch (@hey-api/client-fetch). Gruplama tag'e göre; metot adları operationId'den.
//
// NOT (D1/D2 kilitli): jeneratör @hey-api/openapi-ts, HTTP fetch. hey-api sürümü güncellendiğinde
// plugin/opsiyon adları değişebilir — `npm run generate` ilk çalıştırmada doğrulanır.
export default defineConfig({
  input: './spec/openapi.v1.json',
  output: {
    path: './generated',
    format: 'prettier',
  },
  plugins: [
    '@hey-api/client-fetch',
    {
      name: '@hey-api/typescript',
      enums: 'javascript',
    },
    {
      name: '@hey-api/sdk',
      // tag'e göre gruplu, tree-shake'lenebilir servis fonksiyonları
      asClass: false,
    },
  ],
});
