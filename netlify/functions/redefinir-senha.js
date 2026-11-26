// POST /api/redefinir-senha  { usuario, token, senha }  →  { token, usuario }  (já entra logado)

import { rota, json, lerCorpo, exigirMetodo, HttpErro } from '../lib/http.js';
import {
  conferirTokenReset, hashSenha, validarNovaSenha, assinarToken, usuarioPublico, ARQ_USUARIOS, USUARIOS_PADRAO,
} from '../lib/auth.js';
import { atualizarJSON } from '../lib/armazenamento.js';

export default rota(async (req) => {
  exigirMetodo(req, 'POST');
  const { usuario, token, senha } = await lerCorpo(req);
  validarNovaSenha(senha);
  const novoHash = hashSenha(senha);

  const conta = await atualizarJSON(ARQ_USUARIOS, USUARIOS_PADRAO, (dados) => {
    const u = dados.usuarios.find((x) => x.id === usuario);
    const valido = u?.reset && Date.parse(u.reset.expira) > Date.now() && conferirTokenReset(token, u.reset.hash);
    if (!valido) throw new HttpErro(400, 'Link inválido ou vencido. Peça um novo.');
    u.senha_hash = novoHash;
    u.reset = null;
    u.token_v = (u.token_v || 1) + 1; // desconecta os outros aparelhos
    return { resultado: structuredClone(u), mensagem: `${u.nome} criou uma nova senha` };
  });

  return json(200, { token: assinarToken(conta), usuario: usuarioPublico(conta) });
});

export const config = { path: '/api/redefinir-senha' };
