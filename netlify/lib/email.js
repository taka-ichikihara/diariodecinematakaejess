// Envio de e-mails pelo Resend (https://resend.com).
// Chave, remetente e destino vêm do painel de admin (ou, se vazios, do Netlify).
// Se EMAIL_RESET_PARA estiver definido, todos os links de nova senha vão para esse endereço
// (útil com o remetente de teste do Resend, que só entrega para o dono da conta).

import { obterConfig } from './config.js';

const REMETENTE_PADRAO = 'Diário de Cinema <onboarding@resend.dev>';

function moldura(conteudo) {
  return `
  <div style="background:#000;color:#fff;font-family:Arial,sans-serif;padding:32px">
    <p style="font-size:22px;font-weight:900;margin:0">DIÁRIO DE CINEMA</p>
    <p style="font-size:12px;letter-spacing:4px;color:#8c8c8c;margin:6px 0 28px">TAKA &amp; JESS</p>
    ${conteudo}
  </div>`;
}

/** Envia de verdade. Devolve { ok, erro? }. `chaveTeste` serve para o botão "Testar" do painel. */
export async function enviarEmail({ para, assunto, html, chaveTeste }) {
  const chave = chaveTeste || (await obterConfig('RESEND_API_KEY'));
  if (!chave) {
    console.warn('[email] Chave do Resend não configurada; e-mail não enviado.');
    return { ok: false, erro: 'Chave do Resend não configurada.' };
  }
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: (await obterConfig('EMAIL_FROM')) || REMETENTE_PADRAO, to: [para], subject: assunto, html: moldura(html) }),
  });
  if (!resp.ok) {
    const texto = await resp.text();
    console.error('[email] Resend respondeu', resp.status, texto);
    let motivo = `Resend respondeu ${resp.status}`;
    try { motivo = JSON.parse(texto).message || motivo; } catch { /* mantém */ }
    return { ok: false, erro: motivo };
  }
  return { ok: true };
}

export async function enviarEmailReset({ para, nome, link }) {
  const centralizado = await obterConfig('EMAIL_RESET_PARA');
  const abertura = centralizado
    ? `A conta de <b>${escapar(nome)}</b> (${escapar(para)}) pediu uma nova senha. Abra o link no aparelho de quem vai criar a senha.`
    : `Oi, ${escapar(nome)}! Recebemos um pedido para criar uma nova senha.`;
  const r = await enviarEmail({
    para: centralizado || para,
    assunto: centralizado ? `Nova senha para ${nome} · Diário de Cinema` : 'Criar nova senha · Diário de Cinema',
    html: `
      <p style="font-size:17px">${abertura}</p>
      <p style="margin:28px 0"><a href="${link}" style="background:#fff;color:#000;padding:14px 24px;border-radius:6px;text-decoration:none;font-weight:700">Criar nova senha</a></p>
      <p style="font-size:14px;color:#8c8c8c">O link vale por 1 hora. Se não foi você, é só ignorar este e-mail.</p>`,
  });
  return r.ok;
}

export function escapar(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
