import { defineConfig } from 'tsup';

// ESM + CJS + .d.ts çıktısı. SDK müşteri ortamında (Node 18+/tarayıcı) çalışır.
export default defineConfig({
  entry: ['src/index.ts', 'src/webhook.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  minify: false,
  target: 'es2020',
  outExtension({ format }) {
    return { js: format === 'cjs' ? '.cjs' : '.js' };
  },
});
