// Busca no TMDB (exige login, para a chave não ser usada por terceiros).
//
// GET /api/tmdb/buscar?q=duna                → resultados (filmes e séries)
// GET /api/tmdb/detalhes?tipo=movie&id=693134 → ficha completa no formato do diário

import { rota, json, exigirMetodo, HttpErro } from '../lib/http.js';
import { exigirUsuario } from '../lib/auth.js';
import { buscar, detalhes } from '../lib/tmdb.js';

export default rota(async (req) => {
  exigirMetodo(req, 'GET');
  await exigirUsuario(req);
  const url = new URL(req.url);
  const acao = url.pathname.replace(/\/+$/, '').split('/').pop();
  const cacheBrowser = { 'cache-control': 'private, max-age=600' };

  if (acao === 'buscar') {
    const resultados = await buscar(url.searchParams.get('q'));
    return json(200, { resultados }, cacheBrowser);
  }
  if (acao === 'detalhes') {
    const ficha = await detalhes(url.searchParams.get('tipo'), url.searchParams.get('id'));
    return json(200, { ficha }, cacheBrowser);
  }
  throw new HttpErro(404, 'Rota do TMDB desconhecida.');
});

export const config = { path: ['/api/tmdb/buscar', '/api/tmdb/detalhes'] };
