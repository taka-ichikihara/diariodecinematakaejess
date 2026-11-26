// Testes do painel de admin: cofre de chaves e gestão de contas.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'ddc-admin-'));
process.env.DADOS_LOCAL_DIR = pasta;
process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
process.env.TMDB_TOKEN = 'eyJ-do-netlify';
delete process.env.RESEND_API_KEY;
delete process.env.EMAIL_RESET_PARA;
delete process.env.CONFIG_SECRET;

const { hashSenha } = await import('../netlify/lib/auth.js');
const { limparCache } = await import('../netlify/lib/armazenamento.js');
const { obterConfig } = await import('../netlify/lib/config.js');
const login = (await import('../netlify/functions/login.js')).default;
const me = (await import('../netlify/functions/me.js')).default;
const adminConfig = (await import('../netlify/functions/admin-config.js')).default;
const adminUsuarios = (await import('../netlify/functions/admin-usuarios.js')).default;
const redefinir = (await import('../netlify/functions/redefinir-senha.js')).default;

async function chamar(fn, metodo, caminho, { corpo, token } = {}) {
  const headers = {};
  if (corpo !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const resp = await fn(new Request(`http://localhost${caminho}`, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) }), {});
  return { status: resp.status, dados: await resp.json() };
}

let admin;
before(async () => {
  await fs.writeFile(path.join(pasta, 'usuarios.json'), JSON.stringify({ versao: 1, usuarios: [
    { id: 'take', nome: 'Take', email: 'take@teste.com', papel: 'admin', senha_hash: hashSenha('senha-do-take'), token_v: 1 },
  ] }));
  limparCache();
  admin = (await chamar(login, 'POST', '/api/login', { corpo: { email: 'take@teste.com', senha: 'senha-do-take' } })).dados.token;
});

test('sem login ou sem ser admin, o painel fica fechado', async () => {
  assert.equal((await chamar(adminConfig, 'GET', '/api/admin/config')).status, 401);
  assert.equal((await chamar(adminUsuarios, 'GET', '/api/admin/usuarios')).status, 401);
});

let tokenJess;
test('admin cria a conta da Jess pelo painel e ela consegue entrar', async () => {
  const lista = await chamar(adminUsuarios, 'GET', '/api/admin/usuarios', { token: admin });
  assert.deepEqual(lista.dados.faltando, ['jess']);
  assert.equal((await chamar(adminUsuarios, 'POST', '/api/admin/usuarios', { token: admin, corpo: { id: 'fulano', nome: 'X', email: 'x@y.com', senha: '12345678' } })).status, 400);
  assert.equal((await chamar(adminUsuarios, 'POST', '/api/admin/usuarios', { token: admin, corpo: { id: 'jess', nome: 'Jess', email: 'take@teste.com', senha: '12345678' } })).status, 409);
  const r = await chamar(adminUsuarios, 'POST', '/api/admin/usuarios', { token: admin, corpo: { id: 'jess', nome: 'Jess', email: 'jess@teste.com', senha: 'senha-da-jess' } });
  assert.equal(r.status, 201);
  assert.equal(r.dados.conta.papel, 'membro');
  assert.equal(r.dados.conta.senha_hash, undefined);
  tokenJess = (await chamar(login, 'POST', '/api/login', { corpo: { email: 'jess@teste.com', senha: 'senha-da-jess' } })).dados.token;
  assert.ok(tokenJess);
});

test('a Jess não acessa o painel', async () => {
  assert.equal((await chamar(adminConfig, 'GET', '/api/admin/config', { token: tokenJess })).status, 403);
  assert.equal((await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: tokenJess, corpo: { TMDB_TOKEN: 'eyJroubado' } })).status, 403);
  assert.equal((await chamar(adminUsuarios, 'GET', '/api/admin/usuarios', { token: tokenJess })).status, 403);
  assert.equal((await chamar(adminUsuarios, 'POST', '/api/admin/usuarios/take/senha', { token: tokenJess, corpo: { senha: 'invasao123' } })).status, 403);
});

test('chave salva no painel fica criptografada, mascarada e vale mais que a do Netlify', async () => {
  const antes = await chamar(adminConfig, 'GET', '/api/admin/config', { token: admin });
  const tmdb = antes.dados.campos.find((c) => c.campo === 'TMDB_TOKEN');
  assert.equal(tmdb.origem, 'netlify');

  const segredo = 'eyJhbGciOiJIUzI1NiJ9.token-do-painel-bem-longo.assinatura';
  const r = await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { TMDB_TOKEN: segredo, RESEND_API_KEY: 're_chave_secreta_123', EMAIL_RESET_PARA: 'take@teste.com' } });
  assert.equal(r.status, 200);
  const porCampo = Object.fromEntries(r.dados.campos.map((c) => [c.campo, c]));
  assert.equal(porCampo.TMDB_TOKEN.origem, 'painel');
  assert.equal(porCampo.TMDB_TOKEN.valor, 'eyJh••••••tura');
  assert.equal(porCampo.RESEND_API_KEY.valor, 're_c••••••_123');
  assert.equal(porCampo.EMAIL_RESET_PARA.valor, 'take@teste.com');
  assert.ok(!JSON.stringify(r.dados).includes(segredo), 'a resposta nunca traz o segredo inteiro');

  const arquivo = await fs.readFile(path.join(pasta, 'config.json'), 'utf8');
  assert.ok(!arquivo.includes(segredo) && !arquivo.includes('re_chave_secreta_123'), 'o arquivo não guarda em texto aberto');
  assert.equal(await obterConfig('TMDB_TOKEN'), segredo);
  assert.equal(await obterConfig('RESEND_API_KEY'), 're_chave_secreta_123');
});

test('apagar do painel volta a valer o Netlify', async () => {
  const r = await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { TMDB_TOKEN: null } });
  assert.equal(r.dados.campos.find((c) => c.campo === 'TMDB_TOKEN').origem, 'netlify');
  assert.equal(await obterConfig('TMDB_TOKEN'), 'eyJ-do-netlify');
});

test('valores inválidos são recusados', async () => {
  assert.equal((await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { RESEND_API_KEY: 'sem-prefixo' } })).status, 400);
  assert.equal((await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { EMAIL_RESET_PARA: 'nao-e-email' } })).status, 400);
  assert.equal((await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { OUTRA: 'x' } })).status, 400);
});

test('se a chave do cofre mudar, o painel é ignorado e vale o Netlify (sem quebrar)', async () => {
  await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { TMDB_TOKEN: 'eyJpainel-antigo-xxxxxxxx' } });
  process.env.CONFIG_SECRET = 'outra-chave-do-cofre-com-mais-de-32-caracteres';
  limparCache();
  assert.equal(await obterConfig('TMDB_TOKEN'), 'eyJ-do-netlify');
  delete process.env.CONFIG_SECRET;
  limparCache();
  assert.equal(await obterConfig('TMDB_TOKEN'), 'eyJpainel-antigo-xxxxxxxx');
});

test('botão Testar do TMDB usa o token digitado, sem salvar', async () => {
  const original = globalThis.fetch;
  let usado;
  globalThis.fetch = async (url, op) => { usado = op.headers.authorization; return Response.json({ results: [{ title: 'Duna', release_date: '2021-09-15' }] }); };
  try {
    const r = await chamar(adminConfig, 'POST', '/api/admin/config/testar', { token: admin, corpo: { teste: 'tmdb', valor: 'eyJtoken-para-testar' } });
    assert.equal(r.dados.ok, true);
    assert.match(r.dados.mensagem, /Duna \(2021\)/);
    assert.equal(usado, 'Bearer eyJtoken-para-testar');
  } finally { globalThis.fetch = original; }
});

test('botão Testar do e-mail manda para o EMAIL_RESET_PARA', async () => {
  await chamar(adminConfig, 'PATCH', '/api/admin/config', { token: admin, corpo: { EMAIL_RESET_PARA: 'caixa@teste.com', RESEND_API_KEY: 're_chave_do_painel_1' } });
  const original = globalThis.fetch;
  let enviado;
  globalThis.fetch = async (url, op) => { enviado = { url, auth: op.headers.authorization, corpo: JSON.parse(op.body) }; return Response.json({ id: 'x' }); };
  try {
    const r = await chamar(adminConfig, 'POST', '/api/admin/config/testar', { token: admin, corpo: { teste: 'email' } });
    assert.equal(r.dados.ok, true);
    assert.equal(enviado.url, 'https://api.resend.com/emails');
    assert.equal(enviado.auth, 'Bearer re_chave_do_painel_1');
    assert.deepEqual(enviado.corpo.to, ['caixa@teste.com']);
  } finally { globalThis.fetch = original; }
});

test('admin gera link de nova senha para a Jess e ela cria a própria senha', async () => {
  const r = await chamar(adminUsuarios, 'POST', '/api/admin/usuarios/jess/link-senha', { token: admin, corpo: {} });
  assert.equal(r.status, 200);
  assert.equal(r.dados.validade_horas, 24);
  const link = new URL(r.dados.link);
  const ok = await chamar(redefinir, 'POST', '/api/redefinir-senha', { corpo: { usuario: link.searchParams.get('u'), token: link.searchParams.get('t'), senha: 'jess-nova-senha' } });
  assert.equal(ok.status, 200);
  assert.equal((await chamar(login, 'POST', '/api/login', { corpo: { email: 'jess@teste.com', senha: 'jess-nova-senha' } })).status, 200);
});

test('admin define senha, edita e desconecta os aparelhos da Jess', async () => {
  const tj = (await chamar(login, 'POST', '/api/login', { corpo: { email: 'jess@teste.com', senha: 'jess-nova-senha' } })).dados.token;
  assert.equal((await chamar(adminUsuarios, 'POST', '/api/admin/usuarios/jess/senha', { token: admin, corpo: { senha: 'curta' } })).status, 400);
  assert.equal((await chamar(adminUsuarios, 'POST', '/api/admin/usuarios/jess/senha', { token: admin, corpo: { senha: 'definida-pelo-take' } })).status, 200);
  limparCache();
  assert.equal((await chamar(me, 'GET', '/api/me', { token: tj })).status, 401, 'aparelho antigo da Jess saiu');
  const e = await chamar(adminUsuarios, 'PATCH', '/api/admin/usuarios/jess', { token: admin, corpo: { nome: 'Jessica', email: 'JESS2@teste.com' } });
  assert.equal(e.dados.conta.email, 'jess2@teste.com');
  const tj2 = (await chamar(login, 'POST', '/api/login', { corpo: { email: 'jess2@teste.com', senha: 'definida-pelo-take' } })).dados.token;
  await chamar(adminUsuarios, 'POST', '/api/admin/usuarios/jess/desconectar', { token: admin, corpo: {} });
  limparCache();
  assert.equal((await chamar(me, 'GET', '/api/me', { token: tj2 })).status, 401);
  assert.equal((await chamar(adminUsuarios, 'POST', '/api/admin/usuarios/fulano/senha', { token: admin, corpo: { senha: '12345678' } })).status, 404);
});

test('nada do admin vaza o hash das senhas', async () => {
  const r = await chamar(adminUsuarios, 'GET', '/api/admin/usuarios', { token: admin });
  assert.ok(!JSON.stringify(r.dados).includes('scrypt'));
});
