// POST /api/login  { email, senha }  →  { token, usuario }

import { rota, json, lerCorpo, exigirMetodo, HttpErro, esperar } from '../lib/http.js';
import { carregarUsuarios, verificarSenha, assinarToken, usuarioPublico, normalizarEmail } from '../lib/auth.js';

export default rota(async (req) => {
  exigirMetodo(req, 'POST');
  const { email, senha } = await lerCorpo(req);
  const usuarios = await carregarUsuarios();
  const usuario = usuarios.find((u) => u.email === normalizarEmail(email));

  if (!usuario || !verificarSenha(String(senha || ''), usuario.senha_hash)) {
    await esperar(600); // atrasa tentativas de adivinhar senha
    throw new HttpErro(401, 'E-mail ou senha incorretos.');
  }
  return json(200, { token: assinarToken(usuario), usuario: usuarioPublico(usuario) });
});

export const config = { path: '/api/login' };
