#!/usr/bin/env node
// gen-resource-name — droplet `source/enums/resourcename.ts` içindeki `export enum ResourceName` bloğunun
// STRING değerli üyelerini okuyup `src/resource-name.gen.ts` yazar (sayı değerli üyeler alınmaz).
//
//   node scripts/gen-resource-name.mjs <droplet>/source/enums/resourcename.ts
//   (ya da DROPLET_RESOURCENAME_TS=<yol> npm run gen:resource-name)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

let __dirname = dirname(fileURLToPath(import.meta.url));
let ROOT = join(__dirname, '..');
let OUT = join(ROOT, 'src/resource-name.gen.ts');

let source = process.argv[2] || process.env.DROPLET_RESOURCENAME_TS;
if (!source) {
  console.error('Kullanım: node scripts/gen-resource-name.mjs <droplet>/source/enums/resourcename.ts');
  process.exit(1);
}

let lines = readFileSync(source, 'utf8').split(/\r?\n/);
let start = lines.findIndex((l) => /^\s*export\s+enum\s+ResourceName\s*\{/.test(l));
if (start == -1) {
  console.error('export enum ResourceName bloğu bulunamadı: ' + source);
  process.exit(1);
}

// Blok, başlangıçtan sonraki ilk `}` satırında biter.
let members = [];
let seen = new Set();
let closed = false;
for (let i = start + 1; i < lines.length; i++) {
  let line = lines[i];
  if (/^\s*\}/.test(line)) { closed = true; break; }
  let m = /^\s*([A-Za-z_$][\w$]*)\s*=\s*(["'])(.*?)\2\s*,?\s*(\/\/.*)?$/.exec(line);
  if (!m || seen.has(m[1])) { continue; }
  seen.add(m[1]);
  members.push([m[1], m[3]]);
}
if (!closed || members.length == 0) {
  console.error('ResourceName bloğu okunamadı (kapanış yok ya da string üye yok): ' + source);
  process.exit(1);
}

let body = members
  .map(([key, value]) => '  ' + key + ' = ' + JSON.stringify(value) + ',')
  .join('\n');

let out = `// OTOMATİK ÜRETİLDİ — elle düzenlemeyin. Kaynak: droplet source/enums/resourcename.ts
// Üretici: scripts/gen-resource-name.mjs (yalnız string değerli üyeler).

/** Pixa entegrasyon adları (droplet ResourceName ile birebir). Örn. \`ResourceName.Ticimax\`. */
export enum ResourceName {
${body}
}

/** ResourceName üyesi ya da aynı değerde düz string (ör. "Ticimax"). */
export type ResourceNameLike = ResourceName | \`\${ResourceName}\` | (string & {});
`;

writeFileSync(OUT, out);
console.log('src/resource-name.gen.ts yazıldı: ' + members.length + ' üye');
