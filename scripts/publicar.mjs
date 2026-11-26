// Publica a versão online: monta _site/ e envia para o ramo gh-pages (o GitHub Pages serve desse ramo).
// Uso: npm run publicar
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(raiz, '_site');
const git = (args, cwd = raiz) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

execFileSync(process.execPath, [path.join(raiz, 'scripts', 'build-site.mjs')], { stdio: 'inherit' });
const remoto = git(['remote', 'get-url', 'origin']);
const versao = git(['rev-parse', '--short', 'HEAD']);

git(['init', '-q', '-b', 'gh-pages'], site);
git(['add', '-A'], site);
git(['-c', 'user.name=Gerador de anúncios', '-c', 'user.email=gerador@users.noreply.github.com',
  'commit', '-q', '-m', `Site gerado a partir de ${versao}`], site);
git(['push', '-q', '--force', remoto, 'gh-pages'], site);
console.log('Publicado no ramo gh-pages. O site atualiza em 1 a 2 minutos.');
