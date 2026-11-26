// Testa a gravação no GitHub (API de "contents") com um GitHub simulado,
// incluindo conflito quando duas gravações acontecem ao mesmo tempo.

import { test } from 'node:test';
import assert from 'node:assert/strict';

delete process.env.DADOS_LOCAL_DIR;
process.env.GITHUB_REPO_DADOS = 'take/diariodecinema-dados';
process.env.GITHUB_PASTA_DADOS = 'dados';
process.env.GITHUB_TOKEN = 'github_pat_teste';
process.env.GITHUB_BRANCH = 'main';

const { lerJSON, atualizarJSON, limparCache } = await import('../netlify/lib/armazenamento.js');

function githubFalso() {
  const estado = { arquivos: new Map(), commits: [], versao: 0, atrasarProximoPut: false };
  globalThis.fetch = async (url, opcoes = {}) => {
    const u = new URL(url);
    assert.equal(u.hostname, 'api.github.com');
    assert.equal(opcoes.headers.authorization, 'Bearer github_pat_teste');
    const nome = u.pathname.split('/contents/')[1].replace(/^dados\//, '');
    assert.ok(u.pathname.includes('/contents/dados/'), 'grava dentro da pasta dados/');
    const atual = estado.arquivos.get(nome);

    if (!opcoes.method || opcoes.method === 'GET') {
      assert.equal(u.searchParams.get('ref'), 'main');
      if (!atual) return new Response('{"message":"Not Found"}', { status: 404 });
      return Response.json({ sha: atual.sha, encoding: 'base64', content: Buffer.from(atual.texto).toString('base64') });
    }
    if (opcoes.method === 'PUT') {
      const corpo = JSON.parse(opcoes.body);
      if (estado.atrasarProximoPut) { estado.atrasarProximoPut = false; await new Promise((r) => setTimeout(r, 30)); }
      const atualAgora = estado.arquivos.get(nome);
      if ((atualAgora?.sha ?? undefined) !== corpo.sha) return new Response('{"message":"conflict"}', { status: 409 });
      const sha = `sha${++estado.versao}`;
      estado.arquivos.set(nome, { sha, texto: Buffer.from(corpo.content, 'base64').toString('utf8') });
      estado.commits.push(corpo.message);
      return Response.json({ content: { sha } });
    }
    throw new Error('método inesperado');
  };
  return estado;
}

test('cria o arquivo no primeiro commit e lê de volta', async () => {
  const gh = githubFalso();
  limparCache();
  const r = await atualizarJSON('obras.json', { versao: 1, obras: [] }, (d) => {
    d.obras.push({ titulo: 'Interestelar' });
    return { resultado: 'ok', mensagem: 'Take adicionou: Interestelar' };
  });
  assert.equal(r, 'ok');
  assert.deepEqual(gh.commits, ['Take adicionou: Interestelar']);
  limparCache();
  const { dados, sha } = await lerJSON('obras.json');
  assert.equal(dados.obras[0].titulo, 'Interestelar');
  assert.equal(sha, 'sha1');
});

test('duas gravações ao mesmo tempo: a segunda refaz e nada se perde', async () => {
  const gh = githubFalso();
  gh.arquivos.set('obras.json', { sha: 'sha0', texto: JSON.stringify({ versao: 1, obras: [] }) });
  gh.atrasarProximoPut = true;
  limparCache();
  const adicionar = (titulo) => atualizarJSON('obras.json', { versao: 1, obras: [] }, (d) => {
    d.obras.push({ titulo });
    return { resultado: titulo, mensagem: `adicionou: ${titulo}` };
  });
  await Promise.all([adicionar('Parasita'), adicionar('Whiplash')]);
  const final = JSON.parse(gh.arquivos.get('obras.json').texto);
  assert.deepEqual(final.obras.map((o) => o.titulo).sort(), ['Parasita', 'Whiplash']);
  assert.equal(gh.commits.length, 2);
});

test('arquivo inexistente é tratado como vazio', async () => {
  githubFalso();
  limparCache();
  const { dados, sha } = await lerJSON('usuarios.json');
  assert.equal(dados, null);
  assert.equal(sha, null);
});
