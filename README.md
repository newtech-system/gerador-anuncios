# Gerador de imagens para anúncios (Genspark)

**Online:** https://newtech-system.github.io/gerador-anuncios/
(modo copiar e colar + editor de vídeo; o modo automático só funciona rodando no computador)

## Editor de vídeo

Na página **Editor de vídeo**: muda a proporção (1:1, 9:16, 4:5, 16:9) cortando, com faixas ou
com fundo desfocado; reduz tamanho (1080/720/480/360) e qualidade; corta trecho; remove áudio.
Roda no navegador com ffmpeg.wasm: o vídeo não sai do computador. Na primeira vez baixa o
editor (~32 MB, do CDN jsDelivr; rodando local, vem de `node_modules`).

## Publicar a versão online

```powershell
npm run publicar   # monta _site/ e envia para o ramo gh-pages (GitHub Pages)
```

Rode depois de mudar `public/`, `prompts-base.json` ou `tipos/` (e de dar `git push` no main).
Na versão online, tipos cadastrados ficam só no navegador de quem cadastrou; use Exportar/Importar
para passar adiante, ou coloque o arquivo em `tipos/` e publique de novo para valer para todos.

Escolha o tipo de item, envie 1 a 3 fotos do produto e o app gera **5 imagens** de anúncio
pelo Genspark, usando a CLI oficial (`@genspark/cli`, comando `gsk img`) com as fotos como referência.

## Primeira vez

```powershell
cd C:\dev\gerador-anuncios
npm install
npm run login      # abre o navegador para entrar na conta Genspark (uma vez só)
npm run conta      # confere se conectou e mostra os créditos
```

Alternativa ao login: crie uma chave em genspark.ai › Configurações › API Keys,
copie `.env.exemplo` para `.env` e preencha `GSK_API_KEY`.

## Usar

```powershell
npm start          # abre em http://localhost:3030
npm run teste      # modo teste: não chama o Genspark, não gasta créditos
```

### Dois modos

**Copiar e colar · grátis (padrão).** O app monta os prompts e você gera no site do Genspark:
1. Escolha o tipo e, se quiser, preencha nome, cor e benefícios. Clique em **Montar os 5 prompts**.
2. No genspark.ai, abra o AI Image ou o agente de mídia no modo **Standard**, escolha o **GPT Image 2** (cota grátis) e a proporção **1:1**, e anexe as fotos do produto.
3. Cole o **pedido único** para gerar as 5 de uma vez, ou cole cada prompt separado.

**Automático · gasta créditos.** O app gera as 5 sozinho pela CLI. Em testes de 25/11/2026 no plano Plus,
a CLI sempre cobrou créditos, mesmo no GPT Image 2 e mesmo pelo agente de mídia:
cerca de 30 créditos por imagem em 1K e 42 em 2K com o GPT Image 2.5. A cota grátis só vale gerando no site.

Cada geração fica salva em `saidas/<produto>/<data>/`, com as fotos de referência e um
`prompts.json` com exatamente o que foi enviado ao Genspark.

## Como os prompts são montados

**`prompts-base.json`**: as 5 fotos profissionais, usadas por todos os tipos.
- `instrucao_geral` vai no começo de todo prompt: regras de fidelidade ao produto (mesmas cores, costuras, solado, par esquerdo/direito correto) e padrão de estúdio (lente, luz, nitidez).
- `imagens` são as 5 fotos, cada uma com posição, ângulo de câmera, enquadramento e fundo:
  1. Principal (capa): o par sobre fundo branco puro, pé direito em perfil e o esquerdo em 3/4 atrás.
  2. Vistas do produto: grade 2x2 com as vistas lateral, frontal, traseira e superior.
  3. Detalhes e solado: close-up macro dos detalhes ao lado do solado visto de baixo.
  4. Em uso: criança usando, dos joelhos para baixo e sem rosto, com o calçado em foco.
  5. Benefícios: infográfico com o produto e os textos dos benefícios.

**Tipos de item**: cadastre pela tela em **"+ Cadastrar novo tipo de item"** ou edite com **Editar**.
Cada tipo só preenche o que muda (fica salvo em `tipos/<nome>.json`):

| Campo | Vira no prompt |
|---|---|
| O que é o calçado | `{tipo}` |
| Detalhes para destacar | `{destaques}` (imagem 3) |
| Cena de uso | `{cena_uso}` (imagem 4) |
| Benefícios padrão | `{beneficios}` (imagem 5) |
| Regra extra | é acrescentada em todas as imagens daquele tipo |

No formulário de geração, `{produto}` e `{cor}` vêm do nome e da cor digitados. Em
**"Personalizar os 5 prompts (avançado)"** dá para trocar o prompt de uma foto só para aquele tipo.
Prompts que ficam iguais ao padrão não são copiados, então melhorar `prompts-base.json` melhora todos os tipos.

Excluir um tipo apenas renomeia o arquivo para `.excluido`. Para recuperá-lo, é só tirar essa extensão.
Em cada imagem gerada, **"Ver prompt enviado"** mostra o texto exato que foi para o Genspark.

## Ajustes (`.env`)

| Variável | Padrão | O que faz |
|---|---|---|
| `GSK_MODELO` | `gpt-image-2.5` | modelo padrão (dá para trocar na tela) |
| `GSK_TAMANHO` | `2k` | `1k`, `2k`, `4k`… |
| `GSK_PROPORCAO` | `1:1` | proporção da imagem |
| `GSK_SIMULTANEAS` | `2` | quantas imagens gerar ao mesmo tempo |
| `PORTA` | `3030` | porta do app |
