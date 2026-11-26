// POST /api/esqueci-senha  { email }
// Sempre responde "ok" (não revela se o e-mail existe). Se existir, manda o link por e-mail.

import { rota, json, lerCorpo, exigirMetodo } from '../lib/http.js';
import { prepararReset, linkReset, normalizarEmail, ARQ_USUARIOS, USUARIOS_PADRAO } from '../lib/auth.js';
import { atualizarJSON } from '../lib/armazenamento.js';
import { enviarEmailReset } from '../lib/email.js';

const VALIDADE_MS = 60 * 60 * 1000; // 1 hora

export default rota(async (req) => {
  exigirMetodo(req, 'POST');
  const { email } = await lerCorpo(req);
  const alvo = normalizarEmail(email);

  const pedido = await atualizarJSON(ARQ_USUARIOS, USUARIOS_PADRAO, (dados) => {
    const u = dados.usuarios.find((x) => x.email === alvo);
    if (!u) return null;
    const token = prepararReset(u, VALIDADE_MS);
    return { resultado: { id: u.id, nome: u.nome, email: u.email, token }, mensagem: `Pedido de nova senha (${u.nome})` };
  });

  const resposta = { ok: true, mensagem: 'Se o e-mail estiver cadastrado, o link chega em instantes.' };
  if (pedido) {
    const link = linkReset(req, pedido.id, pedido.token);
    const enviado = await enviarEmailReset({ para: pedido.email, nome: pedido.nome, link });
    // Só nos testes no computador (sem GitHub) o link volta na resposta.
    if (!enviado && process.env.DADOS_LOCAL_DIR) resposta.link_dev = link;
  }
  return json(200, resposta);
});

export const config = { path: '/api/esqueci-senha' };
