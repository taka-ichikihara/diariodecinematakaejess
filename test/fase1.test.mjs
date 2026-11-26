// Testes da fase 1: rodam as functions de verdade, com o banco numa pasta temporária
// e o TMDB simulado. Comando: npm test

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'ddc-'));
process.env.DADOS_LOCAL_DIR = pasta;
process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
process.env.TMDB_TOKEN = 'eyJ-token-falso';
delete process.env.RESEND_API_KEY;

const { hashSenha } = await import('../netlify/lib/auth.js');
const { limparCache } = await import('../netlify/lib/armazenamento.js');
const { detectarTipo } = await import('../netlify/lib/tmdb.js');
const login = (await import('../netlify/functions/login.js')).default;
const me = (await import('../netlify/functions/me.js')).default;
const obras = (await import('../netlify/functions/obras.js')).default;
const esqueci = (await import('../netlify/functions/esqueci-senha.js')).default;
const redefinir = (await import('../netlify/functions/redefinir-senha.js')).default;
const trocar = (await import('../netlify/functions/trocar-senha.js')).default;
const tmdb = (await import('../netlify/functions/tmdb.js')).default;

async function chamar(fn, metodo, caminho, { corpo, token } = {}) {
  const headers = {};
  if (corpo !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const req = new Request(`http://localhost${caminho}`, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const resp = await fn(req, {});
  return { status: resp.status, dados: await resp.json() };
}

let tokenTake, tokenJess;

before(async () => {
  await fs.writeFile(path.join(pasta, 'usuarios.json'), JSON.stringify({
    versao: 1,
    usuarios: [
      { id: 'take', nome: 'Take', email: 'take@teste.com', papel: 'admin', senha_hash: hashSenha('senha-do-take'), token_v: 1, reset: null },
      { id: 'jess', nome: 'Jess', email: 'jess@teste.com', papel: 'membro', senha_hash: hashSenha('senha-da-jess'), token_v: 1, reset: null },
    ],
  }));
  await fs.writeFile(path.join(pasta, 'obras.json'), JSON.stringify({ versao: 1, obras: [] }));
  limparCache();
});

// ---------- Login e contas ----------

test('login com senha errada é recusado', async () => {
  const r = await chamar(login, 'POST', '/api/login', { corpo: { email: 'take@teste.com', senha: 'errada' } });
  assert.equal(r.status, 401);
});

test('login certo devolve token e conta, sem o hash da senha', async () => {
  const r = await chamar(login, 'POST', '/api/login', { corpo: { email: 'TAKE@teste.com ', senha: 'senha-do-take' } });
  assert.equal(r.status, 200);
  assert.equal(r.dados.usuario.id, 'take');
  assert.equal(r.dados.usuario.senha_hash, undefined);
  tokenTake = r.dados.token;
  tokenJess = (await chamar(login, 'POST', '/api/login', { corpo: { email: 'jess@teste.com', senha: 'senha-da-jess' } })).dados.token;
});

test('sem login: dá para ver a vitrine, mas não mexer nem ver a lixeira', async () => {
  assert.equal((await chamar(obras, 'GET', '/api/obras')).status, 200);
  assert.equal((await chamar(obras, 'GET', '/api/obras?lixeira=1')).status, 401);
  assert.equal((await chamar(obras, 'POST', '/api/obras', { corpo: { titulo: 'X' } })).status, 401);
  assert.equal((await chamar(obras, 'POST', '/api/obras', { token: 'token.falso.aqui', corpo: { titulo: 'X' } })).status, 401);
});

test('me devolve e atualiza o perfil', async () => {
  const r = await chamar(me, 'GET', '/api/me', { token: tokenJess });
  assert.equal(r.dados.usuario.nome, 'Jess');
  const r2 = await chamar(me, 'PATCH', '/api/me', { token: tokenJess, corpo: { nome: 'Jessica' } });
  assert.equal(r2.dados.usuario.nome, 'Jessica');
  const r3 = await chamar(me, 'PATCH', '/api/me', { token: tokenJess, corpo: { email: 'take@teste.com' } });
  assert.equal(r3.status, 409);
});

// ---------- Obras ----------

let idFilme, idSerie;

test('Take cadastra um filme com a própria nota e a do casal', async () => {
  const r = await chamar(obras, 'POST', '/api/obras', {
    token: tokenTake,
    corpo: {
      tipo: 'filme', titulo: 'Interestelar', ano: 2014, tmdb_id: 157336, tmdb_tipo: 'movie',
      plataforma: 'Netflix', quem_escolheu: 'take', frase_marcante: 'Frase de teste',
      creditos: { autor: [{ nome: 'Jonathan Nolan', funcao: 'Roteiro' }], direcao: [{ nome: 'Christopher Nolan' }], elenco: [] },
      notas: { take: 10, casal: 4.5 },
    },
  });
  assert.equal(r.status, 201);
  assert.equal(r.dados.obra.notas.take, 10);
  assert.equal(r.dados.obra.notas.jess, null);
  assert.equal(r.dados.obra.notas.casal, 4.5);
  assert.ok(r.dados.obra.criado_em);
  idFilme = r.dados.obra.id;
});

test('quem está com o celular pode dar a nota dos dois', async () => {
  const r = await chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenTake, corpo: { notas: { jess: 3 } } });
  assert.equal(r.status, 200);
  assert.equal(r.dados.obra.notas.jess, 3);
  const r2 = await chamar(obras, 'POST', '/api/obras', { token: tokenTake, corpo: { titulo: 'X', notas: { take: 7, jess: 5 } } });
  assert.equal(r2.status, 201);
  assert.deepEqual([r2.dados.obra.notas.take, r2.dados.obra.notas.jess], [7, 5]);
  await chamar(obras, 'DELETE', `/api/obras/${r2.dados.obra.id}`, { token: tokenTake });
  await chamar(obras, 'DELETE', `/api/obras/${r2.dados.obra.id}?definitivo=1`, { token: tokenTake });
});

test('notas fora do intervalo são recusadas', async () => {
  assert.equal((await chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenJess, corpo: { notas: { jess: 11 } } })).status, 400);
  assert.equal((await chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenJess, corpo: { notas: { casal: 4.3 } } })).status, 400);
});

test('Jess dá a nota dela e muda a do casal; os dois editam ao mesmo tempo sem perder nada', async () => {
  const [a, b] = await Promise.all([
    chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenJess, corpo: { notas: { jess: 9, casal: 5 }, comentarios: { jess: 'Chorei' } } }),
    chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenTake, corpo: { tags: ['Rever'], comentarios: { take: 'Obra-prima' } } }),
  ]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  limparCache();
  const r = await chamar(obras, 'GET', `/api/obras/${idFilme}`, { token: tokenTake });
  assert.deepEqual(r.dados.obra.notas, { take: 10, jess: 9, casal: 5 });
  assert.deepEqual(r.dados.obra.comentarios, { take: 'Obra-prima', jess: 'Chorei' });
  assert.deepEqual(r.dados.obra.tags, ['Rever']);
});

test('quem está com o celular pode escrever o comentário dos dois', async () => {
  const r = await chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenJess, corpo: { comentarios: { take: 'Obra-prima!' } } });
  assert.equal(r.status, 200);
  assert.equal(r.dados.obra.comentarios.take, 'Obra-prima!');
  assert.equal((await chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { token: tokenJess, corpo: { comentarios: { fulano: 'x' } } })).status, 400);
});

test('a mesma obra do TMDB não entra duas vezes', async () => {
  const r = await chamar(obras, 'POST', '/api/obras', { token: tokenJess, corpo: { titulo: 'Interestelar', tmdb_id: 157336, tmdb_tipo: 'movie' } });
  assert.equal(r.status, 409);
  assert.equal(r.dados.id, idFilme);
});

test('série recebe notas por temporada e da série inteira', async () => {
  const r = await chamar(obras, 'POST', '/api/obras', {
    token: tokenJess,
    corpo: {
      tipo: 'serie', titulo: 'Breaking Bad', tmdb_id: 1396, tmdb_tipo: 'tv',
      temporadas: [{ numero: 1, nome: 'Temporada 1', episodios: 7 }, { numero: 2, episodios: 13 }],
      notas: { jess: 10 },
    },
  });
  assert.equal(r.status, 201);
  idSerie = r.dados.obra.id;
  const r2 = await chamar(obras, 'PATCH', `/api/obras/${idSerie}`, {
    token: tokenTake,
    corpo: { notas: { take: 10, casal: 5 }, temporadas: [{ numero: 2, notas: { take: 9, casal: 4 } }, { numero: 3, notas: { take: 9 } }] },
  });
  assert.equal(r2.status, 200);
  const t = r2.dados.obra.temporadas;
  assert.deepEqual(t.map((x) => x.numero), [1, 2, 3]);
  assert.deepEqual(t[1].notas, { take: 9, jess: null, casal: 4 });
  assert.equal(t[0].episodios, 7);
  const r3 = await chamar(obras, 'PATCH', `/api/obras/${idSerie}`, { token: tokenTake, corpo: { temporadas: [{ numero: 1, notas: { jess: 8 } }] } });
  assert.equal(r3.status, 200);
  assert.equal(r3.dados.obra.temporadas[0].notas.jess, 8);
});

test('lixeira: mover, sumir da lista, restaurar e apagar de vez', async () => {
  assert.equal((await chamar(obras, 'DELETE', `/api/obras/${idSerie}?definitivo=1`, { token: tokenTake })).status, 400);
  assert.equal((await chamar(obras, 'DELETE', `/api/obras/${idSerie}`, { token: tokenTake })).status, 200);
  const lista = await chamar(obras, 'GET', '/api/obras', { token: tokenTake });
  assert.deepEqual(lista.dados.obras.map((o) => o.titulo), ['Interestelar']);
  const lixo = await chamar(obras, 'GET', '/api/obras?lixeira=1', { token: tokenTake });
  assert.equal(lixo.dados.obras[0].excluido_por, 'take');
  assert.equal((await chamar(obras, 'PATCH', `/api/obras/${idSerie}`, { token: tokenTake, corpo: { tags: ['x'] } })).status, 400);
  assert.equal((await chamar(obras, 'POST', `/api/obras/${idSerie}/restaurar`, { token: tokenJess })).status, 200);
  assert.equal((await chamar(obras, 'GET', '/api/obras', { token: tokenTake })).dados.total, 2);
  await chamar(obras, 'DELETE', `/api/obras/${idSerie}`, { token: tokenJess });
  assert.equal((await chamar(obras, 'DELETE', `/api/obras/${idSerie}?definitivo=1`, { token: tokenJess })).status, 200);
  assert.equal((await chamar(obras, 'GET', `/api/obras/${idSerie}`, { token: tokenJess })).status, 404);
  assert.equal((await chamar(obras, 'PATCH', `/api/obras/${idFilme}`, { corpo: { notas: { take: 1 } } })).status, 401, 'visitante não edita');
});

test('cada alteração fica gravada no arquivo JSON', async () => {
  const arquivo = JSON.parse(await fs.readFile(path.join(pasta, 'obras.json'), 'utf8'));
  assert.equal(arquivo.obras.length, 1);
  assert.equal(arquivo.obras[0].titulo, 'Interestelar');
});

// ---------- Senhas ----------

test('esqueci a senha → redefinir → token antigo para de valer', async () => {
  const desconhecido = await chamar(esqueci, 'POST', '/api/esqueci-senha', { corpo: { email: 'ninguem@teste.com' } });
  assert.equal(desconhecido.status, 200);
  assert.equal(desconhecido.dados.link_dev, undefined);

  const r = await chamar(esqueci, 'POST', '/api/esqueci-senha', { corpo: { email: 'jess@teste.com' } });
  const link = new URL(r.dados.link_dev);
  const [u, t] = [link.searchParams.get('u'), link.searchParams.get('t')];

  assert.equal((await chamar(redefinir, 'POST', '/api/redefinir-senha', { corpo: { usuario: u, token: 'errado', senha: 'nova-senha-123' } })).status, 400);
  assert.equal((await chamar(redefinir, 'POST', '/api/redefinir-senha', { corpo: { usuario: u, token: t, senha: 'curta' } })).status, 400);
  const ok = await chamar(redefinir, 'POST', '/api/redefinir-senha', { corpo: { usuario: u, token: t, senha: 'nova-senha-123' } });
  assert.equal(ok.status, 200);
  assert.equal((await chamar(redefinir, 'POST', '/api/redefinir-senha', { corpo: { usuario: u, token: t, senha: 'outra-senha-123' } })).status, 400, 'link só vale uma vez');

  limparCache();
  assert.equal((await chamar(me, 'GET', '/api/me', { token: tokenJess })).status, 401, 'token antigo desconectado');
  assert.equal((await chamar(me, 'GET', '/api/me', { token: ok.dados.token })).status, 200);
  assert.equal((await chamar(login, 'POST', '/api/login', { corpo: { email: 'jess@teste.com', senha: 'nova-senha-123' } })).status, 200);
});

test('trocar senha exige a senha atual', async () => {
  assert.equal((await chamar(trocar, 'POST', '/api/trocar-senha', { token: tokenTake, corpo: { senha_atual: 'errada', nova_senha: 'nova-senha-take' } })).status, 400);
  const r = await chamar(trocar, 'POST', '/api/trocar-senha', { token: tokenTake, corpo: { senha_atual: 'senha-do-take', nova_senha: 'nova-senha-take' } });
  assert.equal(r.status, 200);
  assert.equal((await chamar(login, 'POST', '/api/login', { corpo: { email: 'take@teste.com', senha: 'nova-senha-take' } })).status, 200);
  tokenTake = r.dados.token;
});

// ---------- TMDB ----------

test('detecção de tipo: filme, animação, série, dorama, anime', () => {
  assert.equal(detectarTipo('movie', [878, 18], ['US']), 'filme');
  assert.equal(detectarTipo('movie', [16, 14], ['JP']), 'animacao');
  assert.equal(detectarTipo('tv', [18], ['US']), 'serie');
  assert.equal(detectarTipo('tv', [18, 10749], ['KR']), 'dorama');
  assert.equal(detectarTipo('tv', [16, 10759], ['JP']), 'serie');
});

function simularTmdb(respostas) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opcoes) => {
    const u = new URL(url);
    assert.equal(u.hostname, 'api.themoviedb.org');
    assert.equal(opcoes.headers.authorization, 'Bearer eyJ-token-falso');
    assert.equal(u.searchParams.get('language'), 'pt-BR');
    const corpo = respostas[u.pathname];
    return new Response(JSON.stringify(corpo ?? {}), { status: corpo ? 200 : 404 });
  };
  return () => { globalThis.fetch = original; };
}

test('busca no TMDB filtra pessoas e sugere o tipo', async () => {
  const restaurar = simularTmdb({
    '/3/search/multi': { results: [
      { id: 693134, media_type: 'movie', title: 'Duna: Parte Dois', release_date: '2024-02-27', genre_ids: [878, 12], poster_path: '/a.jpg' },
      { id: 1, media_type: 'person', name: 'Alguém' },
      { id: 94796, media_type: 'tv', name: 'Pousando no Amor', first_air_date: '2019-12-14', genre_ids: [18], origin_country: ['KR'] },
    ] },
  });
  try {
    const r = await chamar(tmdb, 'GET', '/api/tmdb/buscar?q=duna', { token: tokenTake });
    assert.equal(r.status, 200);
    assert.deepEqual(r.dados.resultados.map((x) => [x.titulo, x.tipo_sugerido, x.ano]), [['Duna: Parte Dois', 'filme', 2024], ['Pousando no Amor', 'dorama', 2019]]);
    assert.equal(r.dados.resultados[0].poster, 'https://image.tmdb.org/t/p/w342/a.jpg');
  } finally { restaurar(); }
});

test('ficha de filme baseado em livro: autor do livro, direção, elenco e plataformas BR', async () => {
  const restaurar = simularTmdb({
    '/3/movie/693134': {
      id: 693134, title: 'Duna: Parte Dois', original_title: 'Dune: Part Two', release_date: '2024-02-27', runtime: 166,
      genres: [{ id: 878, name: 'Ficção científica' }, { id: 12, name: 'Aventura' }], origin_country: ['US'],
      overview: 'Sinopse.', poster_path: '/p.jpg', backdrop_path: '/b.jpg',
      credits: {
        cast: [{ id: 2, name: 'Zendaya', character: 'Chani', order: 1 }, { id: 1, name: 'Timothée Chalamet', character: 'Paul Atreides', order: 0, profile_path: '/t.jpg' }],
        crew: [{ id: 10, name: 'Denis Villeneuve', job: 'Director' }, { id: 11, name: 'Frank Herbert', job: 'Novel' }, { id: 10, name: 'Denis Villeneuve', job: 'Screenplay' }],
      },
      'watch/providers': { results: { BR: { flatrate: [{ provider_name: 'Max' }], ads: [{ provider_name: 'Max' }] } } },
    },
  });
  try {
    const r = await chamar(tmdb, 'GET', '/api/tmdb/detalhes?tipo=movie&id=693134', { token: tokenTake });
    const f = r.dados.ficha;
    assert.equal(f.tipo, 'filme');
    assert.equal(f.duracao_min, 166);
    assert.deepEqual(f.creditos.autor, [{ nome: 'Frank Herbert', funcao: 'Autor do livro', tmdb_id: 11 }]);
    assert.equal(f.creditos.baseado_em_livro, true);
    assert.deepEqual(f.creditos.direcao.map((d) => d.nome), ['Denis Villeneuve']);
    assert.deepEqual(f.creditos.elenco.map((e) => e.nome), ['Timothée Chalamet', 'Zendaya']);
    assert.equal(f.creditos.elenco[0].foto, 'https://image.tmdb.org/t/p/w185/t.jpg');
    assert.deepEqual(f.plataformas_sugeridas, ['Max']);
    assert.equal(f.fundo, 'https://image.tmdb.org/t/p/w1280/b.jpg');
  } finally { restaurar(); }
});

test('ficha de dorama: criação, temporadas e elenco da série', async () => {
  const restaurar = simularTmdb({
    '/3/tv/94796': {
      id: 94796, name: 'Pousando no Amor', first_air_date: '2019-12-14', origin_country: ['KR'], genres: [{ id: 18, name: 'Drama' }],
      number_of_seasons: 1, number_of_episodes: 16, status: 'Ended', episode_run_time: [80],
      created_by: [{ id: 5, name: 'Park Ji-eun' }],
      seasons: [{ season_number: 0, name: 'Especiais' }, { season_number: 1, name: 'Temporada 1', episode_count: 16 }],
      aggregate_credits: {
        cast: [{ id: 7, name: 'Hyun Bin', roles: [{ character: 'Ri Jeong-hyeok' }], total_episode_count: 16 }],
        crew: [{ id: 8, name: 'Lee Jeong-hyo', jobs: [{ job: 'Director', episode_count: 16 }] }],
      },
    },
  });
  try {
    const r = await chamar(tmdb, 'GET', '/api/tmdb/detalhes?tipo=tv&id=94796', { token: tokenTake });
    const f = r.dados.ficha;
    assert.equal(f.tipo, 'dorama');
    assert.equal(f.status_serie, 'finalizada');
    assert.deepEqual(f.temporadas, [{ numero: 1, nome: 'Temporada 1', episodios: 16 }]);
    assert.deepEqual(f.creditos.autor, [{ nome: 'Park Ji-eun', funcao: 'Criação', tmdb_id: 5 }]);
    assert.deepEqual(f.creditos.direcao.map((d) => d.nome), ['Lee Jeong-hyo']);
    assert.equal(f.creditos.elenco[0].personagem, 'Ri Jeong-hyeok');
  } finally { restaurar(); }
});

test('a ficha do TMDB pode ser salva direto como obra', async () => {
  const restaurar = simularTmdb({
    '/3/tv/94796': { id: 94796, name: 'Pousando no Amor', origin_country: ['KR'], genres: [], seasons: [{ season_number: 1, episode_count: 16 }], aggregate_credits: { cast: [], crew: [] } },
  });
  try {
    const { ficha } = (await chamar(tmdb, 'GET', '/api/tmdb/detalhes?tipo=tv&id=94796', { token: tokenTake })).dados;
    const r = await chamar(obras, 'POST', '/api/obras', { token: tokenTake, corpo: { ...ficha, notas: { take: 9 } } });
    assert.equal(r.status, 201);
    assert.equal(r.dados.obra.tipo, 'dorama');
    assert.equal(r.dados.obra.temporadas[0].episodios, 16);
  } finally { restaurar(); }
});

test('TMDB exige login', async () => {
  assert.equal((await chamar(tmdb, 'GET', '/api/tmdb/buscar?q=duna')).status, 401);
});

test('limpeza dos dados do TMDB: plataformas, gêneros de série, "(voice)" e história original', async () => {
  const restaurar = simularTmdb({
    '/3/tv/94605': {
      id: 94605, name: 'Arcane', origin_country: ['US'], genres: [{ id: 16, name: 'Animação' }, { id: 10759, name: 'Action & Adventure' }, { id: 10765, name: 'Sci-Fi & Fantasy' }],
      seasons: [], created_by: [{ id: 1, name: 'Christian Linke' }],
      aggregate_credits: { cast: [{ id: 3, name: 'Ella Purnell', roles: [{ character: 'Jinx (voice)' }], total_episode_count: 18 }], crew: [] },
      'watch/providers': { results: { BR: { flatrate: [{ provider_name: 'Netflix' }], ads: [{ provider_name: 'Netflix Standard with Ads' }] } } },
    },
    '/3/movie/129': {
      id: 129, title: 'A Viagem de Chihiro', genres: [{ id: 16, name: 'Animação' }],
      credits: { cast: [], crew: [{ id: 9, name: 'Hayao Miyazaki', job: 'Original Story' }, { id: 9, name: 'Hayao Miyazaki', job: 'Screenplay' }] },
      'watch/providers': { results: { BR: { flatrate: [{ provider_name: 'HBO Max Amazon Channel' }, { provider_name: 'HBO Max' }] } } },
    },
  });
  try {
    const arcane = (await chamar(tmdb, 'GET', '/api/tmdb/detalhes?tipo=tv&id=94605', { token: tokenTake })).dados.ficha;
    assert.equal(arcane.tipo, 'serie');
    assert.deepEqual(arcane.generos, ['Animação', 'Ação', 'Aventura', 'Ficção científica', 'Fantasia']);
    assert.deepEqual(arcane.plataformas_sugeridas, ['Netflix']);
    assert.equal(arcane.creditos.elenco[0].personagem, 'Jinx (voz)');
    const chihiro = (await chamar(tmdb, 'GET', '/api/tmdb/detalhes?tipo=movie&id=129', { token: tokenTake })).dados.ficha;
    assert.equal(chihiro.creditos.baseado_em_livro, false);
    assert.deepEqual(chihiro.creditos.autor, [{ nome: 'Hayao Miyazaki', funcao: 'Roteiro', tmdb_id: 9 }]);
    assert.deepEqual(chihiro.plataformas_sugeridas, ['HBO Max']);
  } finally { restaurar(); }
});
