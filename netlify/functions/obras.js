// CRUD de obras (filmes, séries, doramas e animações).
// Ver a lista e uma obra é público (vitrine aberta). Lixeira e qualquer alteração exigem login.
//
// GET    /api/obras                    → lista (sem as da lixeira)
// GET    /api/obras?lixeira=1          → só as da lixeira
// GET    /api/obras/:id                → uma obra
// POST   /api/obras                    → cria
// PATCH  /api/obras/:id                → edita (ficha, notas, comentários, temporadas)
// DELETE /api/obras/:id                → move para a lixeira
// POST   /api/obras/:id/restaurar      → tira da lixeira
// DELETE /api/obras/:id?definitivo=1   → apaga de vez (só se já estiver na lixeira)

import { rota, json, lerCorpo, HttpErro } from '../lib/http.js';
import { exigirUsuario } from '../lib/auth.js';
import { lerJSON, atualizarJSON } from '../lib/armazenamento.js';
import {
  ARQ_OBRAS, OBRAS_PADRAO, limparFicha, obraVazia, aplicarNotas, esvaziarLixeiraAntiga,
} from '../lib/obras-modelo.js';

const ID = /^[0-9a-f-]{36}$/i;

function rotaDe(req) {
  const partes = new URL(req.url).pathname.replace(/\/+$/, '').split('/').slice(3); // depois de /api/obras
  const [id, acao] = partes;
  if (id && !ID.test(id)) throw new HttpErro(404, 'Obra não encontrada.');
  return { id, acao };
}

function acharObra(dados, id) {
  const obra = dados.obras.find((o) => o.id === id);
  if (!obra) throw new HttpErro(404, 'Obra não encontrada.');
  return obra;
}

function carimbar(obra, eu) {
  obra.atualizado_em = new Date().toISOString();
  obra.atualizado_por = eu.id;
}

function descreverEdicao(entrada) {
  const partes = [];
  if (entrada.notas || entrada.temporadas) partes.push('nota');
  if (entrada.comentarios) partes.push('comentário');
  if (Object.keys(limparFicha(entrada)).length) partes.push('ficha');
  return partes.join(' e ') || 'obra';
}

export default rota(async (req) => {
  const { id, acao } = rotaDe(req);
  const url = new URL(req.url);

  // ----- Leitura (pública, exceto a lixeira) -----
  if (req.method === 'GET') {
    const lixeira = url.searchParams.get('lixeira') === '1';
    if (lixeira) await exigirUsuario(req);
    const { dados } = await lerJSON(ARQ_OBRAS, { cacheMs: 5_000 });
    const obras = (dados ?? OBRAS_PADRAO).obras;
    if (id) {
      const obra = acharObra({ obras }, id);
      if (obra.excluido_em) await exigirUsuario(req);
      return json(200, { obra });
    }
    const lista = obras.filter((o) => (lixeira ? o.excluido_em : !o.excluido_em));
    return json(200, { obras: lista, total: lista.length });
  }

  const eu = await exigirUsuario(req);

  // ----- Criar -----
  if (req.method === 'POST' && !id) {
    const entrada = await lerCorpo(req);
    const ficha = limparFicha(entrada);
    if (!ficha.titulo) throw new HttpErro(400, 'O título é obrigatório.');

    const obra = await atualizarJSON(ARQ_OBRAS, OBRAS_PADRAO, (dados) => {
      if (ficha.tmdb_id) {
        const repetida = dados.obras.find(
          (o) => !o.excluido_em && o.tmdb_id === ficha.tmdb_id && o.tmdb_tipo === (ficha.tmdb_tipo ?? null),
        );
        if (repetida) throw new HttpErro(409, `"${repetida.titulo}" já está no diário.`, { id: repetida.id });
      }
      const nova = Object.assign(obraVazia(eu), ficha);
      aplicarNotas(nova, entrada, eu);
      esvaziarLixeiraAntiga(dados);
      dados.obras.push(nova);
      return { resultado: nova, mensagem: `${eu.nome} adicionou: ${nova.titulo}` };
    });
    return json(201, { obra });
  }

  // ----- Restaurar da lixeira -----
  if (req.method === 'POST' && id && acao === 'restaurar') {
    const obra = await atualizarJSON(ARQ_OBRAS, OBRAS_PADRAO, (dados) => {
      const o = acharObra(dados, id);
      if (!o.excluido_em) throw new HttpErro(400, 'Essa obra não está na lixeira.');
      o.excluido_em = null;
      o.excluido_por = null;
      carimbar(o, eu);
      return { resultado: o, mensagem: `${eu.nome} restaurou: ${o.titulo}` };
    });
    return json(200, { obra });
  }

  // ----- Editar -----
  if (req.method === 'PATCH' && id && !acao) {
    const entrada = await lerCorpo(req);
    const ficha = limparFicha(entrada);
    if ('titulo' in ficha && !ficha.titulo) throw new HttpErro(400, 'O título não pode ficar vazio.');

    const obra = await atualizarJSON(ARQ_OBRAS, OBRAS_PADRAO, (dados) => {
      const o = acharObra(dados, id);
      if (o.excluido_em) throw new HttpErro(400, 'Essa obra está na lixeira. Restaure antes de editar.');
      Object.assign(o, ficha);
      if (ficha.creditos) o.creditos = ficha.creditos;
      aplicarNotas(o, entrada, eu);
      carimbar(o, eu);
      return { resultado: o, mensagem: `${eu.nome} editou ${descreverEdicao(entrada)}: ${o.titulo}` };
    });
    return json(200, { obra });
  }

  // ----- Lixeira / apagar de vez -----
  if (req.method === 'DELETE' && id && !acao) {
    const definitivo = url.searchParams.get('definitivo') === '1';
    const resultado = await atualizarJSON(ARQ_OBRAS, OBRAS_PADRAO, (dados) => {
      const o = acharObra(dados, id);
      if (definitivo) {
        if (!o.excluido_em) throw new HttpErro(400, 'Mova para a lixeira antes de apagar de vez.');
        dados.obras = dados.obras.filter((x) => x.id !== id);
        return { resultado: { apagada: true }, mensagem: `${eu.nome} apagou de vez: ${o.titulo}` };
      }
      if (o.excluido_em) throw new HttpErro(400, 'Essa obra já está na lixeira.');
      o.excluido_em = new Date().toISOString();
      o.excluido_por = eu.id;
      return { resultado: { lixeira: true, obra: o }, mensagem: `${eu.nome} moveu para a lixeira: ${o.titulo}` };
    });
    return json(200, resultado);
  }

  throw new HttpErro(405, 'Operação não suportada.');
});

export const config = { path: ['/api/obras', '/api/obras/:id', '/api/obras/:id/:acao'] };
