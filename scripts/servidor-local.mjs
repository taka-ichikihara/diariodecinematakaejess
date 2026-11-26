#!/usr/bin/env node
// Servidor local simples: serve a pasta public/ e as functions em /api/*,
// sem precisar instalar o Netlify CLI. Lê as variáveis do arquivo .env.
//
//   npm run local      →  http://localhost:8888

import http from 'node:http';
import { promises as fs, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Carrega .env (formato CHAVE=valor)
const arqEnv = path.join(raiz, '.env');
if (existsSync(arqEnv)) {
  for (const linha of readFileSync(arqEnv, 'utf8').split('\n')) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
if (process.env.DADOS_LOCAL_DIR) process.env.DADOS_LOCAL_DIR = path.resolve(raiz, process.env.DADOS_LOCAL_DIR);

// Monta a tabela de rotas a partir do `config.path` de cada function
const rotas = [];
const pastaFn = path.join(raiz, 'netlify/functions');
for (const arq of await fs.readdir(pastaFn)) {
  if (!arq.endsWith('.js')) continue;
  const mod = await import(pathToFileURL(path.join(pastaFn, arq)));
  for (const p of [].concat(mod.config?.path || [])) rotas.push({ padrao: padraoDe(p), fn: mod.default });
}

// "/api/obras/:id" → /^\/api\/obras\/[^/]+\/?$/  (o mesmo formato de rota do Netlify)
function padraoDe(p) {
  const corpo = p.split('/').map((s) => (s.startsWith(':') ? '[^/]+' : s === '*' ? '.*' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/');
  const re = new RegExp(`^${corpo}/?$`);
  return { test: ({ pathname }) => re.test(pathname) };
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    const rota = rotas.find((r) => r.padrao.test({ pathname: url.pathname }));
    if (rota) {
      const corpo = ['GET', 'HEAD'].includes(req.method) ? undefined : await new Promise((ok) => { const p = []; req.on('data', (c) => p.push(c)); req.on('end', () => ok(Buffer.concat(p))); });
      const resp = await rota.fn(new Request(url, { method: req.method, headers: req.headers, body: corpo }), {});
      res.writeHead(resp.status, Object.fromEntries(resp.headers));
      return res.end(Buffer.from(await resp.arrayBuffer()));
    }
    let arquivo = path.join(raiz, 'public', decodeURIComponent(url.pathname));
    if (!arquivo.startsWith(path.join(raiz, 'public'))) throw Object.assign(new Error(), { code: 'ENOENT' });
    if (url.pathname.endsWith('/')) arquivo = path.join(arquivo, 'index.html');
    const conteudo = await fs.readFile(arquivo);
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
    res.end(conteudo);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(e);
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(e.code === 'ENOENT' ? 'Não encontrado' : 'Erro');
  }
}).listen(Number(process.env.PORT) || 8888, () => {
  console.log(`Diário de Cinema rodando em http://localhost:${Number(process.env.PORT) || 8888}`);
  console.log(process.env.DADOS_LOCAL_DIR ? `Dados na pasta local: ${process.env.DADOS_LOCAL_DIR}` : `Dados no GitHub: ${process.env.GITHUB_REPO_DADOS}`);
});
