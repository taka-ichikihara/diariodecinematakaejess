// Lê e grava os arquivos JSON do banco.
// Produção: pasta dados/ do repositório privado no GitHub (cada gravação vira um commit).
// Testes no computador: pasta local, se DADOS_LOCAL_DIR estiver definida.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpErro, esperar } from './http.js';

const API = 'https://api.github.com';

class ConflitoErro extends Error {}

function modoLocal() {
  return Boolean(process.env.DADOS_LOCAL_DIR);
}

function configGithub() {
  const repo = process.env.GITHUB_REPO_DADOS;
  const token = process.env.GITHUB_TOKEN;
  const branch = process.env.GITHUB_BRANCH || 'main';
  // Pasta do banco dentro do repositório (padrão: "dados"). Use "/" para a raiz.
  const pasta = (process.env.GITHUB_PASTA_DADOS ?? 'dados').replace(/^\/+|\/+$/g, '');
  if (!repo || !token) {
    throw new HttpErro(500, 'Servidor sem configuração do GitHub (GITHUB_REPO_DADOS / GITHUB_TOKEN).');
  }
  return { repo, token, branch, pasta };
}

function cabecalhosGithub(token, accept = 'application/vnd.github+json') {
  return {
    authorization: `Bearer ${token}`,
    accept,
    'x-github-api-version': '2022-11-28',
    'user-agent': 'diario-de-cinema',
  };
}

function caminhoArquivo(arquivo) {
  if (!/^[a-z0-9_-]+\.json$/i.test(arquivo)) throw new Error(`Nome de arquivo inválido: ${arquivo}`);
  return arquivo;
}

// ---------- Modo local ----------

async function lerLocal(arquivo) {
  const caminho = path.join(process.env.DADOS_LOCAL_DIR, arquivo);
  try {
    const texto = await fs.readFile(caminho, 'utf8');
    return { dados: JSON.parse(texto), sha: hash(texto) };
  } catch (e) {
    if (e.code === 'ENOENT') return { dados: null, sha: null };
    throw e;
  }
}

// Fila por arquivo: no modo local, "conferir sha + gravar" acontece sem intercalação,
// imitando a gravação atômica do GitHub.
const filas = new Map();

function salvarLocal(arquivo, dados, shaAnterior) {
  const anterior = filas.get(arquivo) || Promise.resolve();
  const proxima = anterior.catch(() => {}).then(async () => {
    const atual = await lerLocal(arquivo);
    if (atual.sha !== shaAnterior) throw new ConflitoErro();
    const texto = JSON.stringify(dados, null, 2) + '\n';
    await fs.mkdir(process.env.DADOS_LOCAL_DIR, { recursive: true });
    await fs.writeFile(path.join(process.env.DADOS_LOCAL_DIR, arquivo), texto, 'utf8');
    return hash(texto);
  });
  filas.set(arquivo, proxima);
  return proxima;
}

function hash(texto) {
  return crypto.createHash('sha1').update(texto).digest('hex');
}

// ---------- Modo GitHub ----------

async function lerGithub(arquivo) {
  const { repo, token, branch, pasta } = configGithub();
  const url = `${API}/repos/${repo}/contents/${pasta ? `${pasta}/` : ''}${arquivo}?ref=${encodeURIComponent(branch)}`;
  const resp = await fetch(url, { headers: cabecalhosGithub(token) });
  if (resp.status === 404) return { dados: null, sha: null };
  if (!resp.ok) throw new Error(`GitHub leitura ${resp.status}: ${await resp.text()}`);
  const info = await resp.json();

  let texto;
  if (info.encoding === 'base64' && info.content) {
    texto = Buffer.from(info.content, 'base64').toString('utf8');
  } else {
    // Arquivos acima de 1 MB vêm sem conteúdo: busca a versão "raw".
    const bruto = await fetch(url, { headers: cabecalhosGithub(token, 'application/vnd.github.raw+json') });
    if (!bruto.ok) throw new Error(`GitHub leitura raw ${bruto.status}`);
    texto = await bruto.text();
  }
  return { dados: JSON.parse(texto), sha: info.sha };
}

async function salvarGithub(arquivo, dados, shaAnterior, mensagem) {
  const { repo, token, branch, pasta } = configGithub();
  const texto = JSON.stringify(dados, null, 2) + '\n';
  const corpo = {
    message: mensagem,
    content: Buffer.from(texto, 'utf8').toString('base64'),
    branch,
    committer: { name: 'Diário de Cinema', email: 'diario-de-cinema@users.noreply.github.com' },
  };
  if (shaAnterior) corpo.sha = shaAnterior;

  const resp = await fetch(`${API}/repos/${repo}/contents/${pasta ? `${pasta}/` : ''}${arquivo}`, {
    method: 'PUT',
    headers: { ...cabecalhosGithub(token), 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  if (resp.status === 409 || resp.status === 422) throw new ConflitoErro();
  if (!resp.ok) throw new Error(`GitHub gravação ${resp.status}: ${await resp.text()}`);
  const info = await resp.json();
  return info.content.sha;
}

// ---------- API pública ----------

const cache = new Map(); // arquivo -> { dados, sha, ts }

export async function lerJSON(arquivo, { cacheMs = 0 } = {}) {
  caminhoArquivo(arquivo);
  const guardado = cache.get(arquivo);
  if (cacheMs > 0 && guardado && Date.now() - guardado.ts < cacheMs) {
    return { dados: structuredClone(guardado.dados), sha: guardado.sha };
  }
  const lido = modoLocal() ? await lerLocal(arquivo) : await lerGithub(arquivo);
  cache.set(arquivo, { ...lido, ts: Date.now() });
  return { dados: structuredClone(lido.dados), sha: lido.sha };
}

/**
 * Lê o arquivo, aplica `mutar(dados)` e grava. Se outra pessoa gravou no meio
 * do caminho (conflito), lê de novo e reaplica, até 4 vezes.
 * `mutar` devolve { resultado, mensagem } ou null para não gravar nada.
 */
export async function atualizarJSON(arquivo, padrao, mutar) {
  caminhoArquivo(arquivo);
  for (let tentativa = 1; tentativa <= 4; tentativa++) {
    const lido = modoLocal() ? await lerLocal(arquivo) : await lerGithub(arquivo);
    const dados = lido.dados ?? structuredClone(padrao);
    const saida = await mutar(dados);
    if (!saida) return undefined;
    try {
      const sha = modoLocal()
        ? await salvarLocal(arquivo, dados, lido.sha)
        : await salvarGithub(arquivo, dados, lido.sha, saida.mensagem);
      cache.set(arquivo, { dados: structuredClone(dados), sha, ts: Date.now() });
      return saida.resultado;
    } catch (e) {
      if (!(e instanceof ConflitoErro)) throw e;
      await esperar(150 * tentativa + Math.random() * 200);
    }
  }
  throw new HttpErro(409, 'Outra alteração foi salva ao mesmo tempo. Tente de novo.');
}

export function limparCache() {
  cache.clear();
}
