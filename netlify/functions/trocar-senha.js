// POST /api/trocar-senha  { senha_atual, nova_senha }  →  { token }  (logado)

import { rota, json, lerCorpo, exigirMetodo, HttpErro } from '../lib/http.js';
import {
  exigirUsuario, verificarSenha, hashSenha, validarNovaSenha, assinarToken, ARQ_USUARIOS, USUARIOS_PADRAO,
} from '../lib/auth.js';
import { atualizarJSON } from '../lib/armazenamento.js';

export default rota(async (req) => {
  exigirMetodo(req, 'POST');
  const eu = await exigirUsuario(req);
  const { senha_atual, nova_senha } = await lerCorpo(req);
  if (!verificarSenha(String(senha_atual || ''), eu.senha_hash)) throw new HttpErro(400, 'Senha atual incorreta.');
  validarNovaSenha(nova_senha);
  const novoHash = hashSenha(nova_senha);

  const conta = await atualizarJSON(ARQ_USUARIOS, USUARIOS_PADRAO, (dados) => {
    const u = dados.usuarios.find((x) => x.id === eu.id);
    u.senha_hash = novoHash;
    u.token_v = (u.token_v || 1) + 1;
    return { resultado: structuredClone(u), mensagem: `${u.nome} trocou a senha` };
  });
  return json(200, { token: assinarToken(conta) });
});

export const config = { path: '/api/trocar-senha' };
