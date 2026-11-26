import { api, sessao } from '../api.js';
import { estado, garantirEu } from '../estado.js';
import { el, ocupado, aviso } from '../util.js';

export default async function login(ctx) {
  ctx.layout.topo = 'nenhum';
  ctx.titulo = 'Entrar';
  // Já está logado (ex.: atalho salvo em #/login)? Vai direto para o Início.
  if (sessao.token) {
    try { await garantirEu(); location.replace('#/'); return el('div'); } catch { /* sessão inválida: mostra o login */ }
  }

  const email = el('input', { class: 'entrada', type: 'email', id: 'l-email', autocomplete: 'username', required: true, inputmode: 'email' });
  const senha = el('input', { class: 'entrada', type: 'password', id: 'l-senha', autocomplete: 'current-password', required: true });
  const entrar = el('button', { class: 'btn grande cheio', type: 'submit' }, 'Entrar');
  const msg = el('p', { class: 'claro', role: 'status', style: 'margin:0;min-height:24px' });

  const form = el('form', { class: 'pilha g16', onsubmit: (e) => {
    e.preventDefault();
    ocupado(entrar, async () => {
      msg.textContent = '';
      try {
        estado.eu = await api.login(email.value, senha.value);
        estado.obras = null;
        location.replace('#/');
      } catch (erro) { msg.textContent = erro.message; }
    });
  } },
    el('h1', { class: 'h2' }, 'Entrar'),
    el('label', { class: 'campo', for: 'l-email' }, el('span', {}, 'E-mail'), email),
    el('label', { class: 'campo', for: 'l-senha' }, el('span', {}, 'Senha'), senha),
    entrar, msg);

  // Esqueci a senha
  const emailReset = el('input', { class: 'entrada', type: 'email', autocomplete: 'email', 'aria-label': 'Seu e-mail', placeholder: 'Seu e-mail' });
  const enviar = el('button', { class: 'btn sec cheio', type: 'submit' }, 'Enviar link');
  const esqueci = el('form', { class: 'pilha g12', hidden: true, onsubmit: (e) => {
    e.preventDefault();
    ocupado(enviar, async () => { const r = await api.esqueciSenha(emailReset.value || email.value); aviso(r.mensagem); esqueci.hidden = true; });
  } },
    el('p', { class: 'claro', style: 'margin:0' }, 'Vamos mandar um link para criar uma nova senha.'),
    emailReset, enviar);
  const linkEsqueci = el('button', { class: 'btn sec', type: 'button', onclick: () => { esqueci.hidden = !esqueci.hidden; emailReset.value = email.value; } }, 'Esqueci a senha');

  // Mosaico de pôsteres ao fundo (blocos neutros: antes do login não dá para ler o banco)
  const mosaico = el('div', { 'aria-hidden': 'true', style: 'position:absolute;inset:-40px -40px auto;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;transform:rotate(-6deg);opacity:.5' },
    Array.from({ length: 30 }, (_, i) => el('span', { style: `aspect-ratio:2/3;border-radius:6px;background:hsl(0 0% ${10 + ((i * 37) % 22)}%)` })));

  return el('div', { style: 'position:relative;min-height:100vh;overflow:hidden;display:flex;align-items:flex-end' },
    mosaico,
    el('div', { style: 'position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.2) 0%,rgba(0,0,0,.9) 38%,#000 55%)' }),
    el('div', { class: 'estreita pilha g24', style: 'position:relative;width:100%;max-width:460px;padding-bottom:40px' },
      el('div', { style: 'line-height:1' },
        el('div', { style: 'font-family:var(--titulo);font-weight:900;font-size:clamp(36px,9vw,52px);letter-spacing:-.03em' }, 'DIÁRIO DE CINEMA'),
        el('div', { class: 'claro', style: 'letter-spacing:.3em;font-size:14px;margin-top:10px' }, 'TAKA & JESS')),
      form, linkEsqueci, esqueci,
      el('a', { href: '#/', class: 'claro', style: 'text-align:center;padding:8px' }, '← Ver o diário sem entrar')));
}
