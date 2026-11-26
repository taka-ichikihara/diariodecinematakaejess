// Integração com o TMDB: busca e ficha completa já no formato do diário.

import { HttpErro } from './http.js';
import { obterConfig } from './config.js';

const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const IDIOMA = 'pt-BR';
const REGIAO = 'BR';

// Séries de origem asiática viram "dorama" (exceto animações, que ficam em "série").
export const PAISES_DORAMA = ['KR', 'JP', 'CN', 'TW', 'TH', 'HK', 'PH', 'VN', 'SG', 'MY', 'ID'];
const GENERO_ANIMACAO = 16;
// Função no TMDB → como aparece no diário. Só livro e HQ contam como "baseado em livro".
const FUNCOES_LIVRO = { Novel: 'Autor do livro', Book: 'Autor do livro', Author: 'Autor do livro', 'Short Story': 'Autor do livro', 'Comic Book': 'Autor da HQ', 'Graphic Novel': 'Autor da HQ' };
const FUNCOES_ROTEIRO = ['Screenplay', 'Writer', 'Story', 'Screenstory', 'Original Story'];

// Gêneros de série que o TMDB não traduz: viram os mesmos gêneros dos filmes.
const GENEROS_SERIE = {
  'Action & Adventure': ['Ação', 'Aventura'],
  'Sci-Fi & Fantasy': ['Ficção científica', 'Fantasia'],
  'War & Politics': ['Guerra', 'Política'],
  Kids: ['Infantil'],
  News: ['Notícias'],
  Reality: ['Reality'],
  Soap: ['Novela'],
  Talk: ['Talk show'],
};

function generosEmPortugues(generos) {
  return [...new Set(generos.flatMap((g) => GENEROS_SERIE[g.name] || [g.name]))];
}

// "Netflix Standard with Ads" → "Netflix"; "HBO Max Amazon Channel" → "HBO Max"
function nomePlataforma(nome) {
  return nome
    .replace(/\s+(standard|basic|premium)?\s*with ads$/i, '')
    .replace(/\s+amazon channel$/i, '')
    .replace(/\s+apple tv channel$/i, '')
    .trim();
}

const personagem = (p) => (p ? p.replace(/\(voice\)/gi, '(voz)').trim() : null);

// Nomes em coreano, japonês, chinês, tailandês, cirílico… → versão em alfabeto latino.
const ALFABETO_NAO_LATINO = /[Ѐ-ӿ฀-๿぀-ヿ㐀-鿿가-힯]/;

async function romanizarNomes(pessoas) {
  const alvos = [...new Set(pessoas.filter((p) => p.tmdb_id && ALFABETO_NAO_LATINO.test(p.nome)).map((p) => p.tmdb_id))].slice(0, 12);
  if (!alvos.length) return;
  const nomes = new Map();
  await Promise.all(alvos.map(async (id) => {
    try {
      const p = await chamar(`/person/${id}`, { language: 'en-US' });
      const latino = [p.name, ...(p.also_known_as || [])].map((n) => String(n || '').trim()).find((n) => n && !ALFABETO_NAO_LATINO.test(n));
      if (latino) nomes.set(id, latino);
    } catch { /* fica o nome original */ }
  }));
  for (const p of pessoas) if (nomes.has(p.tmdb_id)) p.nome = nomes.get(p.tmdb_id);
}

async function credenciais(tokenTeste) {
  const t = tokenTeste || (await obterConfig('TMDB_TOKEN'));
  if (!t) throw new HttpErro(500, 'Token do TMDB não configurado (painel de admin ou Netlify).');
  // Aceita o "API Read Access Token" (longo, começa com eyJ) ou a API Key curta.
  return t.startsWith('eyJ') ? { headers: { authorization: `Bearer ${t}` }, chave: null } : { headers: {}, chave: t };
}

async function chamar(caminho, params = {}, tokenTeste) {
  const { headers, chave } = await credenciais(tokenTeste);
  const busca = new URLSearchParams({ language: IDIOMA, ...params });
  if (chave) busca.set('api_key', chave);
  const resp = await fetch(`${API}${caminho}?${busca}`, { headers: { accept: 'application/json', ...headers } });
  if (resp.status === 404) throw new HttpErro(404, 'Não encontrado no TMDB.');
  if (resp.status === 401) throw new HttpErro(500, 'Token do TMDB inválido.');
  if (!resp.ok) throw new HttpErro(502, `O TMDB respondeu com erro (${resp.status}). Tente de novo.`);
  return resp.json();
}

const img = (caminho, tamanho) => (caminho ? `${IMG}/${tamanho}${caminho}` : null);
const ano = (data) => (data && /^\d{4}/.test(data) ? Number(data.slice(0, 4)) : null);
const unicos = (lista, chave = (x) => x.nome) => {
  const vistos = new Set();
  return lista.filter((x) => (vistos.has(chave(x)) ? false : vistos.add(chave(x))));
};

export function detectarTipo(tmdbTipo, generoIds = [], paises = []) {
  const animacao = generoIds.includes(GENERO_ANIMACAO);
  if (tmdbTipo === 'movie') return animacao ? 'animacao' : 'filme';
  if (!animacao && paises.some((p) => PAISES_DORAMA.includes(p))) return 'dorama';
  return 'serie';
}

/** Confere se um token funciona (botão "Testar" do painel). */
export async function testarToken(tokenTeste) {
  const dados = await chamar('/search/movie', { query: 'Duna', page: '1' }, tokenTeste);
  const primeiro = dados.results?.[0];
  return primeiro ? `${primeiro.title} (${ano(primeiro.release_date) ?? '?'})` : 'conexão ok';
}

/** Busca filmes e séries pelo nome. */
export async function buscar(termo) {
  const q = String(termo || '').trim();
  if (q.length < 2) return [];
  const dados = await chamar('/search/multi', { query: q.slice(0, 100), include_adult: 'false', page: '1' });
  return (dados.results || [])
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .slice(0, 12)
    .map((r) => ({
      tmdb_id: r.id,
      tmdb_tipo: r.media_type,
      titulo: r.title || r.name,
      titulo_original: r.original_title || r.original_name || null,
      ano: ano(r.release_date || r.first_air_date),
      poster: img(r.poster_path, 'w342'),
      tipo_sugerido: detectarTipo(r.media_type, r.genre_ids || [], r.origin_country || []),
      popularidade: r.popularity ?? 0,
    }));
}

function plataformasBR(dados) {
  const br = dados?.['watch/providers']?.results?.[REGIAO];
  if (!br) return [];
  const lista = [...(br.flatrate || []), ...(br.free || []), ...(br.ads || [])];
  return unicos(lista.map((p) => ({ nome: nomePlataforma(p.provider_name) }))).map((p) => p.nome).slice(0, 10);
}

function elenco(cast, deSerie) {
  return (cast || [])
    .slice()
    .sort((a, b) => (deSerie ? (b.total_episode_count || 0) - (a.total_episode_count || 0) : (a.order ?? 999) - (b.order ?? 999)))
    .slice(0, 12)
    .map((p) => ({
      nome: p.name,
      personagem: personagem(deSerie ? p.roles?.[0]?.character : p.character),
      foto: img(p.profile_path, 'w185'),
      tmdb_id: p.id,
    }));
}

/** Ficha completa de uma obra, pronta para pré-preencher o cadastro. */
export async function detalhes(tmdbTipo, id) {
  if (!['movie', 'tv'].includes(tmdbTipo)) throw new HttpErro(400, 'tipo precisa ser movie ou tv.');
  if (!/^\d{1,10}$/.test(String(id))) throw new HttpErro(400, 'id inválido.');
  const deSerie = tmdbTipo === 'tv';
  const d = await chamar(`/${tmdbTipo}/${id}`, {
    append_to_response: deSerie ? 'aggregate_credits,watch/providers' : 'credits,watch/providers',
  });

  const generoIds = (d.genres || []).map((g) => g.id);
  const paises = d.origin_country?.length ? d.origin_country : (d.production_countries || []).map((p) => p.iso_3166_1);
  const tipo = detectarTipo(tmdbTipo, generoIds, paises);

  const equipe = deSerie
    ? (d.aggregate_credits?.crew || []).flatMap((p) => (p.jobs || []).map((j) => ({ ...p, job: j.job, episodios: j.episode_count || 0 })))
    : d.credits?.crew || [];

  const livro = unicos(equipe.filter((p) => FUNCOES_LIVRO[p.job]).map((p) => ({ nome: p.name, funcao: FUNCOES_LIVRO[p.job], tmdb_id: p.id })));
  let autor;
  if (livro.length) {
    autor = livro.slice(0, 3);
  } else if (deSerie) {
    autor = (d.created_by || []).map((p) => ({ nome: p.name, funcao: 'Criação', tmdb_id: p.id })).slice(0, 4);
  } else {
    autor = unicos(equipe.filter((p) => FUNCOES_ROTEIRO.includes(p.job)).map((p) => ({ nome: p.name, funcao: 'Roteiro', tmdb_id: p.id }))).slice(0, 4);
  }

  const direcao = deSerie
    ? unicos(equipe.filter((p) => p.job === 'Director').sort((a, b) => b.episodios - a.episodios).map((p) => ({ nome: p.name, tmdb_id: p.id }))).slice(0, 3)
    : unicos(equipe.filter((p) => p.job === 'Director').map((p) => ({ nome: p.name, tmdb_id: p.id }))).slice(0, 3);

  const pessoasElenco = elenco(deSerie ? d.aggregate_credits?.cast : d.credits?.cast, deSerie);
  await romanizarNomes([...autor, ...direcao, ...pessoasElenco.slice(0, 6)]);

  const temporadas = deSerie
    ? (d.seasons || [])
        .filter((s) => s.season_number > 0)
        .map((s) => ({ numero: s.season_number, nome: s.name || null, episodios: s.episode_count ?? null }))
    : [];

  return {
    tipo,
    titulo: d.title || d.name,
    titulo_original: d.original_title || d.original_name || null,
    ano: ano(d.release_date || d.first_air_date),
    tmdb_id: d.id,
    tmdb_tipo: tmdbTipo,
    duracao_min: deSerie ? (d.episode_run_time?.[0] ?? null) : (d.runtime || null),
    temporadas_total: deSerie ? (d.number_of_seasons ?? null) : null,
    episodios_total: deSerie ? (d.number_of_episodes ?? null) : null,
    status_serie: deSerie ? (['Ended', 'Canceled'].includes(d.status) ? 'finalizada' : 'em_andamento') : null,
    pais_origem: paises.slice(0, 10),
    idioma_original: d.original_language || null,
    poster: img(d.poster_path, 'w500'),
    fundo: img(d.backdrop_path, 'w1280'),
    sinopse: d.overview || null,
    tagline: d.tagline || null,
    generos: generosEmPortugues(d.genres || []),
    plataformas_sugeridas: plataformasBR(d),
    creditos: {
      autor,
      baseado_em_livro: livro.length > 0,
      direcao,
      elenco: pessoasElenco,
    },
    temporadas,
  };
}
