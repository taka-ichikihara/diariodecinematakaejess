// GET   /api/me                 → conta logada
// PATCH /api/me  { nome, email } → atualiza o próprio perfil

import { rota, json, lerCorpo, exigirMetodo, HttpErro } from '../lib/http.js';
import { exigirUsuario, usuarioPublico, normalizarEmail, ARQ_USUARIOS, USUARIOS_PADRAO } from '../lib/auth.js';
import { atualizarJSON } from '../lib/armazenamento.js';

export default rota(async (req) => {
  exigirMetodo(req, 'GET', 'PATCH');
  const eu = await exigirUsuario(req);
  if (req.method === 'GET') return json(200, { usuario: usuarioPublico(eu) });

  const corpo = await lerCorpo(req);
  const atualizado = await atualizarJSON(ARQ_USUARIOS, USUARIOS_PADRAO, (dados) => {
    const u = dados.usuarios.find((x) => x.id === eu.id);
    if (!u) throw new HttpErro(404, 'Conta não encontrada.');
    if (corpo.nome !== undefined) {
      const nome = String(corpo.nome || '').trim();
      if (!nome || nome.length > 60) throw new HttpErro(400, 'Nome precisa ter de 1 a 60 caracteres.');
      u.nome = nome;
    }
    if (corpo.email !== undefined) {
      const email = normalizarEmail(corpo.email);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpErro(400, 'E-mail inválido.');
      if (dados.usuarios.some((x) => x.id !== u.id && x.email === email)) throw new HttpErro(409, 'Esse e-mail já está em uso.');
      u.email = email;
    }
    return { resultado: usuarioPublico(u), mensagem: `${u.nome} atualizou o perfil` };
  });
  return json(200, { usuario: atualizado });
});

export const config = { path: '/api/me' };
