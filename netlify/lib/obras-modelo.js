// Formato de uma obra e as regras de validação.
// Notas individuais: inteiros de 1 a 10. Nota do casal: 0,5 a 5 estrelas, de meia em meia.

import crypto from 'node:crypto';
import { HttpErro } from './http.js';

export const ARQ_OBRAS = 'obras.json';
export const OBRAS_PADRAO = { versao: 1, obras: [] };
export const TIPOS = ['filme', 'serie', 'dorama', 'animacao'];
export const QUEM_ESCOLHEU = ['take', 'jess', 'os_dois'];
export const DIAS_LIXEIRA = 30;

const texto = (v, max, campo) => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  if (typeof v !== 'string') throw new HttpErro(400, `Campo "${campo}" precisa ser texto.`);
  const limpo = v.trim();
  if (limpo.length > max) throw new HttpErro(400, `Campo "${campo}" passou de ${max} caracteres.`);
  return limpo || null;
};

const inteiro = (v, min, max, campo) => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpErro(400, `Campo "${campo}" fora do intervalo ${min}–${max}.`);
  return n;
};

const url = (v, campo) => {
  const t = texto(v, 500, campo);
  if (t === undefined || t === null) return t;
  if (!/^https:\/\//i.test(t)) throw new HttpErro(400, `Campo "${campo}" precisa ser um link https.`);
  return t;
};

const listaTextos = (v, maxItens, maxTam, campo) => {
  if (v === undefined) return undefined;
  if (v === null) return [];
  if (!Array.isArray(v)) throw new HttpErro(400, `Campo "${campo}" precisa ser uma lista.`);
  const itens = v.map((x) => texto(x, maxTam, campo)).filter(Boolean);
  return [...new Set(itens)].slice(0, maxItens);
};

export function notaIndividual(v, campo = 'nota') {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 10) throw new HttpErro(400, `A ${campo} vai de 1 a 10.`);
  return n;
}

export function notaCasal(v) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0.5 || n > 5 || Math.round(n * 2) !== n * 2) {
    throw new HttpErro(400, 'A nota do casal vai de 0,5 a 5 estrelas, de meia em meia.');
  }
  return n;
}

function pessoas(v, campo, comFoto) {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new HttpErro(400, `Campo "${campo}" precisa ser uma lista.`);
  return v.slice(0, 40).map((p) => {
    if (!p || typeof p !== 'object') throw new HttpErro(400, `Item inválido em "${campo}".`);
    const item = { nome: texto(p.nome, 120, `${campo}.nome`) };
    if (!item.nome) throw new HttpErro(400, `Nome vazio em "${campo}".`);
    if (p.funcao !== undefined) item.funcao = texto(p.funcao, 60, `${campo}.funcao`);
    if (p.personagem !== undefined) item.personagem = texto(p.personagem, 120, `${campo}.personagem`);
    if (comFoto && p.foto) item.foto = url(p.foto, `${campo}.foto`);
    if (p.tmdb_id !== undefined && p.tmdb_id !== null) item.tmdb_id = inteiro(p.tmdb_id, 1, 1e10, `${campo}.tmdb_id`);
    return item;
  });
}

/** Campos da ficha que qualquer um dos dois pode editar. */
export function limparFicha(e) {
  const f = {
    tipo: e.tipo === undefined ? undefined : (TIPOS.includes(e.tipo) ? e.tipo : (() => { throw new HttpErro(400, `Tipo inválido. Use: ${TIPOS.join(', ')}.`); })()),
    titulo: texto(e.titulo, 200, 'titulo'),
    titulo_original: texto(e.titulo_original, 200, 'titulo_original'),
    ano: inteiro(e.ano, 1870, 2100, 'ano'),
    tmdb_id: inteiro(e.tmdb_id, 1, 1e10, 'tmdb_id'),
    tmdb_tipo: e.tmdb_tipo === undefined ? undefined : (['movie', 'tv', null].includes(e.tmdb_tipo) ? e.tmdb_tipo : (() => { throw new HttpErro(400, 'tmdb_tipo inválido.'); })()),
    duracao_min: inteiro(e.duracao_min, 1, 2000, 'duracao_min'),
    temporadas_total: inteiro(e.temporadas_total, 0, 200, 'temporadas_total'),
    episodios_total: inteiro(e.episodios_total, 0, 20000, 'episodios_total'),
    status_serie: texto(e.status_serie, 40, 'status_serie'),
    pais_origem: listaTextos(e.pais_origem, 10, 4, 'pais_origem'),
    idioma_original: texto(e.idioma_original, 10, 'idioma_original'),
    poster: url(e.poster, 'poster'),
    fundo: url(e.fundo, 'fundo'),
    sinopse: texto(e.sinopse, 3000, 'sinopse'),
    frase_marcante: texto(e.frase_marcante, 600, 'frase_marcante'),
    generos: listaTextos(e.generos, 12, 60, 'generos'),
    subgeneros: listaTextos(e.subgeneros, 12, 60, 'subgeneros'),
    plataforma: texto(e.plataforma, 60, 'plataforma'),
    plataformas_sugeridas: listaTextos(e.plataformas_sugeridas, 15, 60, 'plataformas_sugeridas'),
    quem_escolheu: e.quem_escolheu === undefined ? undefined : (e.quem_escolheu === null || QUEM_ESCOLHEU.includes(e.quem_escolheu) ? e.quem_escolheu : (() => { throw new HttpErro(400, 'quem_escolheu inválido.'); })()),
    tags: listaTextos(e.tags, 15, 40, 'tags'),
  };
  if (e.creditos !== undefined) {
    const c = e.creditos || {};
    f.creditos = {
      autor: pessoas(c.autor ?? [], 'creditos.autor', false),
      baseado_em_livro: Boolean(c.baseado_em_livro),
      direcao: pessoas(c.direcao ?? [], 'creditos.direcao', false),
      elenco: pessoas(c.elenco ?? [], 'creditos.elenco', true),
    };
  }
  for (const k of Object.keys(f)) if (f[k] === undefined) delete f[k];
  return f;
}

export function obraVazia(usuario) {
  const agora = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    tipo: 'filme',
    titulo: '',
    titulo_original: null,
    ano: null,
    tmdb_id: null,
    tmdb_tipo: null,
    duracao_min: null,
    temporadas_total: null,
    episodios_total: null,
    status_serie: null,
    pais_origem: [],
    idioma_original: null,
    poster: null,
    fundo: null,
    sinopse: null,
    frase_marcante: null,
    generos: [],
    subgeneros: [],
    plataforma: null,
    plataformas_sugeridas: [],
    quem_escolheu: null,
    creditos: { autor: [], baseado_em_livro: false, direcao: [], elenco: [] },
    notas: { take: null, jess: null, casal: null },
    comentarios: { take: null, jess: null },
    temporadas: [],
    tags: [],
    criado_em: agora,
    criado_por: usuario.id,
    atualizado_em: agora,
    atualizado_por: usuario.id,
    excluido_em: null,
    excluido_por: null,
  };
}

/**
 * Aplica notas, comentários e temporadas respeitando a regra:
 * cada um muda só a própria nota/comentário; a nota do casal é dos dois.
 */
export function aplicarNotas(obra, entrada, usuario) {
  const eu = usuario.id;
  const proibido = (dono) => dono !== eu && dono !== 'casal';

  if (entrada.notas !== undefined) {
    if (!entrada.notas || typeof entrada.notas !== 'object') throw new HttpErro(400, 'Campo "notas" inválido.');
    for (const [dono, valor] of Object.entries(entrada.notas)) {
      if (!(dono in obra.notas)) throw new HttpErro(400, `Nota desconhecida: ${dono}.`);
      if (proibido(dono)) throw new HttpErro(403, 'Cada um edita só a própria nota.');
      obra.notas[dono] = dono === 'casal' ? notaCasal(valor) : notaIndividual(valor, `nota de ${dono}`);
    }
  }

  if (entrada.comentarios !== undefined) {
    if (!entrada.comentarios || typeof entrada.comentarios !== 'object') throw new HttpErro(400, 'Campo "comentarios" inválido.');
    for (const [dono, valor] of Object.entries(entrada.comentarios)) {
      if (!(dono in obra.comentarios)) throw new HttpErro(400, `Comentário desconhecido: ${dono}.`);
      if (dono !== eu) throw new HttpErro(403, 'Cada um edita só o próprio comentário.');
      obra.comentarios[dono] = texto(valor, 1000, 'comentario');
    }
  }

  if (entrada.temporadas !== undefined) {
    if (!Array.isArray(entrada.temporadas)) throw new HttpErro(400, 'Campo "temporadas" precisa ser uma lista.');
    for (const t of entrada.temporadas) {
      const numero = inteiro(t?.numero, 1, 200, 'temporadas.numero');
      if (!numero) throw new HttpErro(400, 'Temporada sem número.');
      let alvo = obra.temporadas.find((x) => x.numero === numero);
      if (!alvo) {
        alvo = { numero, nome: null, episodios: null, notas: { take: null, jess: null, casal: null } };
        obra.temporadas.push(alvo);
      }
      if (t.nome !== undefined) alvo.nome = texto(t.nome, 120, 'temporadas.nome');
      if (t.episodios !== undefined) alvo.episodios = inteiro(t.episodios, 0, 2000, 'temporadas.episodios');
      if (t.notas) {
        for (const [dono, valor] of Object.entries(t.notas)) {
          if (!(dono in alvo.notas)) throw new HttpErro(400, `Nota desconhecida: ${dono}.`);
          if (proibido(dono)) throw new HttpErro(403, 'Cada um edita só a própria nota.');
          alvo.notas[dono] = dono === 'casal' ? notaCasal(valor) : notaIndividual(valor, `nota de ${dono}`);
        }
      }
    }
    obra.temporadas.sort((a, b) => a.numero - b.numero);
  }
}

/** Remove de vez o que está na lixeira há mais de 30 dias. */
export function esvaziarLixeiraAntiga(dados) {
  const limite = Date.now() - DIAS_LIXEIRA * 86400_000;
  const antes = dados.obras.length;
  dados.obras = dados.obras.filter((o) => !o.excluido_em || Date.parse(o.excluido_em) > limite);
  return antes - dados.obras.length;
}
