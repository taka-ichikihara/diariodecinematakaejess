// Configurações do painel (só admin).
//
// GET   /api/admin/config          → campos com origem (painel/netlify/vazio) e valor mascarado
// PATCH /api/admin/config          → { TMDB_TOKEN: "…", EMAIL_RESET_PARA: null, … }  (null apaga do painel)
// POST  /api/admin/config/testar   → { teste: "tmdb" | "email", valor?: "chave para testar antes de salvar" }

import { rota, json, lerCorpo, HttpErro } from '../lib/http.js';
import { exigirAdmin } from '../lib/auth.js';
import { resumoConfig, salvarConfig, obterConfig, validarCampo } from '../lib/config.js';
import { testarToken } from '../lib/tmdb.js';
import { enviarEmail } from '../lib/email.js';

export default rota(async (req) => {
  const eu = await exigirAdmin(req);
  const testar = new URL(req.url).pathname.replace(/\/+$/, '').endsWith('/testar');

  if (req.method === 'GET' && !testar) return json(200, { campos: await resumoConfig() });

  if (req.method === 'PATCH' && !testar) {
    await salvarConfig(await lerCorpo(req), eu);
    return json(200, { campos: await resumoConfig() });
  }

  if (req.method === 'POST' && testar) {
    const { teste, valor } = await lerCorpo(req);
    if (teste === 'tmdb') {
      const token = valor ? validarCampo('TMDB_TOKEN', valor) : null;
      try {
        const achado = await testarToken(token);
        return json(200, { ok: true, mensagem: `TMDB funcionando. Busca de teste encontrou: ${achado}.` });
      } catch (e) {
        return json(200, { ok: false, mensagem: `TMDB não respondeu: ${e.message}` });
      }
    }
    if (teste === 'email') {
      const chave = valor ? validarCampo('RESEND_API_KEY', valor) : null;
      const para = (await obterConfig('EMAIL_RESET_PARA')) || eu.email;
      const r = await enviarEmail({
        para,
        assunto: 'Teste · Diário de Cinema',
        html: '<p style="font-size:17px">Se você recebeu isto, o e-mail de "esqueci a senha" está funcionando.</p>',
        chaveTeste: chave,
      });
      return json(200, r.ok
        ? { ok: true, mensagem: `E-mail de teste enviado para ${para}.` }
        : { ok: false, mensagem: `Não enviou: ${r.erro}` });
    }
    throw new HttpErro(400, 'Teste desconhecido. Use "tmdb" ou "email".');
  }

  throw new HttpErro(405, 'Operação não suportada.');
});

export const config = { path: ['/api/admin/config', '/api/admin/config/testar'] };
