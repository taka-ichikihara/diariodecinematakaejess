// GET /api/status → diagnóstico da configuração (não mostra nenhuma chave).

import { json } from '../lib/http.js';

export default async () => {
  const repo = process.env.GITHUB_REPO_DADOS || null;
  const token = process.env.GITHUB_TOKEN || '';
  const branch = process.env.GITHUB_BRANCH || 'main';
  const pasta = (process.env.GITHUB_PASTA_DADOS ?? 'dados').replace(/^\/+|\/+$/g, '');
  const saida = {
    variaveis: {
      GITHUB_REPO_DADOS: repo || 'FALTANDO',
      GITHUB_TOKEN: token ? `definido (${token.slice(0, 11)}…, ${token.length} caracteres)` : 'FALTANDO',
      JWT_SECRET: process.env.JWT_SECRET ? `definido (${process.env.JWT_SECRET.length} caracteres)` : 'FALTANDO',
      SITE_URL: process.env.SITE_URL || 'FALTANDO',
      branch,
      pasta,
    },
  };
  if (!repo || !token) return json(200, { ...saida, diagnostico: 'Falta GITHUB_REPO_DADOS ou GITHUB_TOKEN no Netlify.' });

  const h = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'diario-de-cinema' };
  const r1 = await fetch(`https://api.github.com/repos/${repo}`, { headers: h });
  saida.repositorio = r1.ok ? 'encontrado' : `GitHub respondeu ${r1.status}`;
  if (r1.status === 401) return json(200, { ...saida, diagnostico: 'O GitHub recusou o token (vencido, apagado ou copiado errado). Gere outro e troque GITHUB_TOKEN.' });
  if (!r1.ok) return json(200, { ...saida, diagnostico: `O token não enxerga "${repo}". Confira o nome (com j) e, no token, Repository access → esse repositório.` });

  const r2 = await fetch(`https://api.github.com/repos/${repo}/contents/${pasta}/usuarios.json?ref=${encodeURIComponent(branch)}`, { headers: h });
  if (!r2.ok) return json(200, { ...saida, usuarios_json: `GitHub respondeu ${r2.status}`, diagnostico: r2.status === 404 ? `Não achei ${pasta}/usuarios.json na branch ${branch}.` : 'Erro ao ler o arquivo. Confira a permissão Contents do token.' });
  const info = await r2.json();
  let contas = 0;
  try { contas = JSON.parse(Buffer.from(info.content, 'base64').toString('utf8')).usuarios.length; } catch { /* ignora */ }
  return json(200, { ...saida, usuarios_json: `ok (${contas} contas)`, diagnostico: contas ? 'Tudo certo para o login.' : 'O arquivo de contas está vazio.' });
};

export const config = { path: '/api/status' };
