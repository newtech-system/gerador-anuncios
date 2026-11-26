// Gerador de imagens de anúncio para marketplaces usando a CLI oficial do Genspark (gsk img).
import express from 'express';
import multer from 'multer';
import { ZipArchive } from 'archiver';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { slug, imagensDoTipo, montarPrompt, montarPrompts, normalizarTipo } from './public/prompts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const GSK = require.resolve('@genspark/cli/dist/index.js');

const PORTA = Number(process.env.PORTA || 3030);
const MODELO = process.env.GSK_MODELO || 'gpt-image-2.5';
const QUALIDADE = process.env.GSK_QUALIDADE || 'padrao'; // padrao (1K) | alta (2K)
const PROPORCAO = process.env.GSK_PROPORCAO || '1:1';
const SIMULTANEAS = Number(process.env.GSK_SIMULTANEAS || 2);
const MOCK = process.env.GSK_MOCK === '1' || process.argv.includes('--mock'); // testa o app sem gastar créditos

const DIR_TIPOS = path.join(__dirname, 'tipos');
const DIR_SAIDAS = path.join(__dirname, 'saidas');
fs.mkdirSync(DIR_SAIDAS, { recursive: true });

// ---------- Genspark ----------
function gsk(args, timeoutMs = 10 * 60 * 1000) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [GSK, '--output', 'json', '--no-input', ...args],
      { timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          const msg = (stderr || stdout || err.message).split('\n').filter(Boolean).slice(-3).join(' ');
          return reject(new Error(msg));
        }
        resolve({ stdout, stderr });
      });
  });
}

// Qualidade: "padrao" = 1K na qualidade padrão do modelo; "alta" = 2K, qualidade alta.
// Custo medido em 25/11/2026 no plano Plus (GPT Image 2.5): padrão ≈ 30 créditos, alta ≈ 42 por imagem.
async function gerarImagem({ prompt, referencias, saida, modelo, qualidade }) {
  if (MOCK) {
    await new Promise(r => setTimeout(r, 1500 + Math.random() * 1500));
    fs.copyFileSync(referencias[0], saida);
    return { creditos: 0 };
  }
  const alta = qualidade === 'alta';
  const args = ['img', prompt, '-m', modelo, '-r', PROPORCAO, '-s', alta ? '2k' : '1k', '-o', saida];
  if (alta && modelo.startsWith('gpt-image-2.')) args.push('--tier', 'sunburst', '--quality', 'high');
  if (alta && modelo === 'nano-banana-2.1') args.push('--thinking_level', 'high');
  args.push('-i', ...referencias); // -i é variádico: fica por último
  const { stdout } = await gsk(args);
  if (!fs.existsSync(saida)) throw new Error('O Genspark respondeu, mas a imagem não foi baixada.');
  try {
    const img = JSON.parse(stdout)?.data?.generated_images?.[0] || {};
    return { creditos: img.billing === 'credits' ? Number(img.estimated_credits) || null : 0 };
  } catch { return { creditos: null }; }
}

// ---------- Prompts-base + tipos de item (tipos/*.json) ----------
// A montagem dos prompts fica em public/prompts.js (a versão online usa o mesmo arquivo).
const ARQ_BASE = path.join(__dirname, 'prompts-base.json');
const carregarBase = () => JSON.parse(fs.readFileSync(ARQ_BASE, 'utf8'));

function carregarTipos() {
  return fs.readdirSync(DIR_TIPOS).filter(f => f.endsWith('.json')).map(f => {
    const t = JSON.parse(fs.readFileSync(path.join(DIR_TIPOS, f), 'utf8'));
    return { id: path.basename(f, '.json'), ...t };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ---------- Jobs em memória ----------
const jobs = new Map();
let rodando = 0;
const fila = [];

function enfileirar(job, slot) {
  slot.status = 'na fila';
  slot.erro = null;
  fila.push({ job, slot });
  bombear();
}

function bombear() {
  while (rodando < SIMULTANEAS && fila.length) {
    const { job, slot } = fila.shift();
    rodando++;
    slot.status = 'gerando';
    slot.versao++;
    const arquivo = `${slot.indice + 1}-${slot.chave}-v${slot.versao}.png`;
    gerarImagem({
      prompt: slot.prompt,
      referencias: job.referencias,
      saida: path.join(job.dir, arquivo),
      modelo: job.modelo,
      qualidade: job.qualidade,
    }).then(({ creditos }) => {
      slot.status = 'pronta';
      slot.arquivo = arquivo;
      slot.creditos = (slot.creditos || 0) + (creditos || 0);
      if (creditos === null) slot.custoDesconhecido = true;
    }).catch(e => {
      slot.status = 'erro';
      slot.erro = e.message;
    }).finally(() => { rodando--; bombear(); });
  }
}


function visao(job) {
  return {
    id: job.id, tipo: job.tipo, produto: job.produto, modelo: job.modelo, qualidade: job.qualidade,
    creditos: Math.round(job.slots.reduce((t, s) => t + (s.creditos || 0), 0) * 10) / 10,
    slots: job.slots.map(s => ({
      indice: s.indice, titulo: s.titulo, status: s.status, erro: s.erro, prompt: s.prompt, creditos: s.creditos || 0,
      url: s.arquivo ? `/saidas/${job.pasta}/${encodeURIComponent(s.arquivo)}?v=${s.versao}` : null,
    })),
  };
}

// ---------- HTTP ----------
const app = express();
const upload = multer({
  dest: path.join(DIR_SAIDAS, '_tmp'),
  limits: { fileSize: 15 * 1024 * 1024, files: 6 },
  fileFilter: (_req, f, cb) => cb(null, /^image\/(png|jpe?g|webp)$/.test(f.mimetype)),
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
// núcleo do ffmpeg.wasm para o editor de vídeo (online ele vem do CDN)
app.use('/vendor/core', express.static(path.join(__dirname, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm')));
app.use('/saidas', express.static(DIR_SAIDAS));

app.get('/api/config', (_req, res) => res.json({ modelo: MODELO, qualidade: QUALIDADE, proporcao: PROPORCAO, mock: MOCK }));

app.get('/api/status', async (_req, res) => {
  if (MOCK) return res.json({ ok: true, info: 'Modo teste (GSK_MOCK=1): nenhuma imagem é gerada de verdade.' });
  try {
    const { stdout } = await gsk(['me'], 30000);
    res.json({ ok: true, info: stdout.trim() });
  } catch (e) {
    res.json({ ok: false, info: e.message });
  }
});

app.get('/api/tipos', (_req, res) => {
  const base = carregarBase();
  res.json({
    base: { imagens: base.imagens },
    tipos: carregarTipos().map(t => ({ ...t, personalizadas: (t.imagens || []).map(i => !!i?.prompt?.trim()) })),
  });
});

// Cadastrar ou editar tipo. Prompts iguais aos da base não são gravados (seguem a base se ela mudar).
app.post('/api/tipos', (req, res) => {
  const b = req.body || {};
  if (!b.nome?.trim()) return res.status(400).json({ erro: 'Informe o nome do tipo.' });
  const id = b.id && fs.existsSync(path.join(DIR_TIPOS, `${b.id}.json`)) ? b.id : slug(b.nome);
  if (!b.id && fs.existsSync(path.join(DIR_TIPOS, `${id}.json`)))
    return res.status(400).json({ erro: 'Já existe um tipo com esse nome.' });

  const tipo = normalizarTipo(b, carregarBase());

  fs.writeFileSync(path.join(DIR_TIPOS, `${id}.json`), JSON.stringify(tipo, null, 2) + '\n');
  res.json({ id });
});

app.delete('/api/tipos/:id', (req, res) => {
  const arq = path.join(DIR_TIPOS, `${slug(req.params.id)}.json`);
  if (!fs.existsSync(arq)) return res.status(404).json({ erro: 'Tipo não encontrado.' });
  fs.renameSync(arq, `${arq}.excluido`); // não apaga de vez: dá para recuperar renomeando
  res.json({ ok: true });
});

app.post('/api/prompts', (req, res) => {
  const b = req.body || {};
  const tipo = carregarTipos().find(t => t.id === b.tipo);
  if (!tipo) return res.status(400).json({ erro: 'Tipo de item inválido.' });
  const dados = Object.fromEntries(['produto', 'cor', 'beneficios', 'observacoes'].map(k => [k, b[k]?.trim()]));
  res.json(montarPrompts(tipo, carregarBase(), dados));
});

app.post('/api/gerar', upload.array('fotos', 6), (req, res) => {
  const tipo = carregarTipos().find(t => t.id === req.body.tipo);
  if (!tipo) return res.status(400).json({ erro: 'Tipo de item inválido.' });
  const base = carregarBase();
  if (!req.files?.length) return res.status(400).json({ erro: 'Envie pelo menos uma foto do produto.' });

  const id = Date.now().toString(36);
  const pasta = `${slug(req.body.produto || tipo.nome)}/${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
  const dir = path.join(DIR_SAIDAS, pasta);
  fs.mkdirSync(path.join(dir, 'referencias'), { recursive: true });

  const referencias = req.files.map((f, i) => {
    const ext = path.extname(f.originalname).toLowerCase() || '.jpg';
    const destino = path.join(dir, 'referencias', `ref-${i + 1}${ext}`);
    fs.renameSync(f.path, destino);
    return destino;
  });

  const dados = {
    produto: req.body.produto?.trim(),
    cor: req.body.cor?.trim(),
    beneficios: req.body.beneficios?.trim(),
    observacoes: req.body.observacoes?.trim(),
  };

  const job = {
    id, pasta, dir, referencias, tipo: tipo.nome, produto: dados.produto || tipo.nome,
    modelo: req.body.modelo || MODELO,
    qualidade: req.body.qualidade === 'alta' ? 'alta' : (req.body.qualidade === 'padrao' ? 'padrao' : QUALIDADE),
    slots: imagensDoTipo(tipo, base).map((img, indice) => ({
      indice, titulo: img.titulo, chave: slug(img.titulo),
      prompt: montarPrompt(img.prompt, tipo, base, dados),
      status: 'na fila', erro: null, arquivo: null, versao: 0,
    })),
  };
  fs.writeFileSync(path.join(dir, 'prompts.json'), JSON.stringify({ tipo: tipo.nome, modelo: job.modelo, qualidade: job.qualidade, dados, prompts: job.slots.map(s => ({ titulo: s.titulo, prompt: s.prompt })) }, null, 2));
  jobs.set(id, job);
  job.slots.forEach(s => enfileirar(job, s));
  res.json(visao(job));
});

app.get('/api/job/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  job ? res.json(visao(job)) : res.status(404).json({ erro: 'Geração não encontrada (o servidor foi reiniciado?).' });
});

app.post('/api/job/:id/regerar/:indice', (req, res) => {
  const job = jobs.get(req.params.id);
  const slot = job?.slots[Number(req.params.indice)];
  if (!slot) return res.status(404).json({ erro: 'Imagem não encontrada.' });
  if (slot.status === 'gerando' || slot.status === 'na fila') return res.json(visao(job));
  if (req.body?.ajuste) slot.prompt = `${slot.prompt}\n\nREQUESTED ADJUSTMENT (in Portuguese): ${req.body.ajuste}`;
  enfileirar(job, slot);
  res.json(visao(job));
});

app.get('/api/job/:id/zip', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).end();
  res.attachment(`${slug(job.produto)}-anuncio.zip`);
  const zip = new ZipArchive();
  zip.pipe(res);
  job.slots.filter(s => s.arquivo).forEach(s =>
    zip.file(path.join(job.dir, s.arquivo), { name: `${s.indice + 1}-${s.chave}.png` }));
  zip.finalize();
});

app.listen(PORTA, () => {
  console.log(`Gerador de anúncios em http://localhost:${PORTA}  (modelo ${MODELO}${MOCK ? ', MODO TESTE' : ''})`);
});
