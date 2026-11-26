// Monta a versão online (estática) em _site/: a pasta public/ + os tipos e prompts-base em dados/.
// Usado pelo GitHub Pages (ver .github/workflows/pages.yml). Rode local com: npm run site
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const destino = path.join(raiz, '_site');

fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(path.join(raiz, 'public'), destino, { recursive: true });
fs.mkdirSync(path.join(destino, 'dados'), { recursive: true });

fs.copyFileSync(path.join(raiz, 'prompts-base.json'), path.join(destino, 'dados', 'prompts-base.json'));

const dirTipos = path.join(raiz, 'tipos');
const tipos = fs.readdirSync(dirTipos).filter(f => f.endsWith('.json')).map(f => ({
  id: path.basename(f, '.json'),
  ...JSON.parse(fs.readFileSync(path.join(dirTipos, f), 'utf8')),
}));
fs.writeFileSync(path.join(destino, 'dados', 'tipos.json'), JSON.stringify(tipos, null, 2));
fs.writeFileSync(path.join(destino, '.nojekyll'), '');

console.log(`_site pronto: ${tipos.length} tipos de item.`);
