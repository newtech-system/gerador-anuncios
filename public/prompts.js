// Montagem dos prompts. Usado pelo servidor (Node) e direto no navegador (versão online, sem servidor).
// prompts-base.json tem as 5 fotos detalhadas; cada tipo só preenche o que muda
// e pode, opcionalmente, substituir o prompt de alguma foto em "imagens".

export const CAMPOS_TIPO = ['nome', 'tipo', 'destaques', 'cena_uso', 'beneficios_padrao', 'extra'];

export function slug(s) {
  return (s || 'produto').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'produto';
}

export function imagensDoTipo(tipo, base) {
  return base.imagens.map((img, i) => ({
    titulo: img.titulo,
    prompt: tipo.imagens?.[i]?.prompt?.trim() || img.prompt,
  }));
}

// Limpa um tipo vindo do formulário: só guarda os prompts que diferem do padrão.
export function normalizarTipo(dados, base) {
  const tipo = {};
  for (const c of CAMPOS_TIPO) if (dados[c]?.trim()) tipo[c] = dados[c].trim();
  const imagens = base.imagens.map((img, i) => {
    const p = dados.imagens?.[i]?.trim();
    return p && p !== img.prompt.trim() ? { titulo: img.titulo, prompt: p } : {};
  });
  if (imagens.some(i => i.prompt)) tipo.imagens = imagens;
  return tipo;
}

function listaBeneficios(texto) {
  const itens = (texto || '').split(/[;\n]/).map(s => s.trim()).filter(Boolean).map(s => `"${s}"`);
  return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] || '');
}

const preencher = (texto, valores) => texto.replace(/\{(\w+)\}/g, (m, k) => valores[k] ?? m);

function valoresDe(tipo, dados) {
  return {
    produto: dados.produto || tipo.nome.toLowerCase(),
    tipo: tipo.tipo || tipo.nome.toLowerCase(),
    cor: dados.cor || 'exactly the same color as the reference',
    destaques: tipo.destaques || 'the main finishing details',
    cena_uso: tipo.cena_uso || 'a child playing in a bright, cozy room',
    beneficios: listaBeneficios(dados.beneficios || tipo.beneficios_padrao),
  };
}

const notas = dados => dados.observacoes ? `EXTRA NOTES FOR THIS PRODUCT (in Portuguese): ${dados.observacoes}` : '';

// Prompt completo de uma imagem: regras gerais + regra extra do tipo + a foto + observações.
export function montarPrompt(promptImagem, tipo, base, dados) {
  const partes = [base.instrucao_geral, tipo.extra, promptImagem, notas(dados)];
  return preencher(partes.filter(Boolean).join('\n\n'), valoresDe(tipo, dados));
}

// Modo copiar e colar: os 5 prompts completos + um pedido único para gerar as 5 de uma vez no site.
export function montarPrompts(tipo, base, dados) {
  const imagens = imagensDoTipo(tipo, base);
  const valores = valoresDe(tipo, dados);
  const individuais = imagens.map(img => ({ titulo: img.titulo, prompt: montarPrompt(img.prompt, tipo, base, dados) }));
  const regras = preencher([base.instrucao_geral, tipo.extra, notas(dados)].filter(Boolean).join('\n\n'), valores);
  const unico = [
    `I attached photos of a real product that I sell online. Product: ${valores.tipo}. Create ${imagens.length} SEPARATE images, one for each item below, every image in 1:1 square format, using the attached photos as the only product reference. Generate all ${imagens.length} images now, without asking questions and without extra variations.`,
    `RULES FOR ALL IMAGES:\n${regras}`,
    ...imagens.map((img, i) => `IMAGE ${i + 1} — ${img.titulo}:\n${preencher(img.prompt, valores)}`),
  ].join('\n\n');
  return { individuais, unico };
}
