// Copia as partes pequenas do ffmpeg.wasm (classe FFmpeg + utilitários) para public/vendor.
// O núcleo (ffmpeg-core.wasm, ~32 MB) não vai para o repositório: o editor baixa do CDN jsDelivr,
// ou de /vendor/core quando roda pelo servidor local. Rode depois de atualizar as versões: npm run vendor
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const pacote of ['ffmpeg', 'util']) {
  const de = path.join(raiz, 'node_modules', '@ffmpeg', pacote, 'dist', 'esm');
  const para = path.join(raiz, 'public', 'vendor', pacote);
  fs.rmSync(para, { recursive: true, force: true });
  fs.mkdirSync(para, { recursive: true });
  for (const f of fs.readdirSync(de).filter(f => f.endsWith('.js'))) fs.copyFileSync(path.join(de, f), path.join(para, f));
}
const versao = JSON.parse(fs.readFileSync(path.join(raiz, 'node_modules/@ffmpeg/core/package.json'), 'utf8')).version;
fs.writeFileSync(path.join(raiz, 'public', 'vendor', 'versao-core.js'), `export const VERSAO_CORE = '${versao}';\n`);
console.log(`vendor pronto (núcleo ${versao} via CDN)`);
