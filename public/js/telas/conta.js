// Minha conta: perfil, senha, lixeira, atalhos e sair.

import { api } from '../api.js';
import { estado, sair, guardarObra } from '../estado.js';
import { el, poster, aviso, ocupado, confirmar } from '../util.js';

export default async function conta(ctx) {
  ctx.titulo = 'Minha conta';
  ctx.layout.aba = 'conta';
  const eu = estado.eu;

  // Perfil
  const nome = el('input', { class: 'entrada', value: eu.nome, autocomplete: 'name' });
  const email = el('input', { class: 'entrada', type: 'email', value: eu.email, autocomplete: 'email' });
  const salvarPerfil = el('button', { class: 'btn', type: 'submit' }, 'Salvar perfil');
  const perfil = el('form', { class: 'painel pilha g16', onsubmit: (e) => { e.preventDefault(); ocupado(salvarPerfil, async () => { estado.eu = await api.atualizarPerfil({ nome: nome.value, email: email.value }); aviso('Perfil salvo.'); }); } },
    el('h2', { class: 'h3' }, 'Perfil'),
    el('label', { class: 'campo' }, el('span', {}, 'Nome'), nome),
    el('label', { class: 'campo' }, el('span', {}, 'E-mail'), email),
    el('div', {}, salvarPerfil));

  // Senha
  const atual = el('input', { class: 'entrada', type: 'password', autocomplete: 'current-password' });
  const nova = el('input', { class: 'entrada', type: 'password', autocomplete: 'new-password', minlength: 8 });
  const conf = el('input', { class: 'entrada', type: 'password', autocomplete: 'new-password', minlength: 8 });
  const trocar = el('button', { class: 'btn', type: 'submit' }, 'Trocar senha');
  const senha = el('form', { class: 'painel pilha g16', onsubmit: (e) => {
    e.preventDefault();
    ocupado(trocar, async () => {
      if (nova.value !== conf.value) throw new Error('A confirmação não bate com a nova senha.');
      await api.trocarSenha(atual.value, nova.value);
      atual.value = nova.value = conf.value = '';
      aviso('Senha trocada. Os outros aparelhos foram desconectados.');
    });
  } },
    el('h2', { class: 'h3' }, 'Trocar senha'),
    el('label', { class: 'campo' }, el('span', {}, 'Senha atual'), atual),
    el('label', { class: 'campo' }, el('span', {}, 'Nova senha (mínimo 8)'), nova),
    el('label', { class: 'campo' }, el('span', {}, 'Confirmar nova senha'), conf),
    el('div', {}, trocar));

  // Lixeira
  const caixaLixo = el('div', { class: 'pilha' });
  async function desenharLixo() {
    const lixo = await api.lixeira();
    caixaLixo.replaceChildren(...(lixo.length ? lixo.map((o) => {
      const dias = Math.max(0, 30 - Math.floor((Date.now() - Date.parse(o.excluido_em)) / 86400000));
      return el('div', { class: 'resultado' },
        poster(o),
        el('span', { class: 'pilha', style: 'flex:1;min-width:0;gap:2px' }, el('b', {}, o.titulo), el('span', { class: 'mudo', style: 'font-size:14px' }, `Some em ${dias} dia${dias === 1 ? '' : 's'}`)),
        el('span', { class: 'pilha g8' },
          el('button', { class: 'btn', type: 'button', style: 'min-height:40px', onclick: (e) => ocupado(e.currentTarget, async () => { guardarObra(await api.restaurar(o.id)); aviso('Restaurado.'); desenharLixo(); }) }, 'Restaurar'),
          el('button', { class: 'btn sec', type: 'button', style: 'min-height:40px', onclick: async (e) => {
            const b = e.currentTarget;
            if (!(await confirmar({ titulo: `Apagar "${o.titulo}" de vez?`, texto: 'Não dá para desfazer pelo site.', sim: 'Apagar de vez' }))) return;
            ocupado(b, async () => { await api.apagarDeVez(o.id); aviso('Apagado.'); desenharLixo(); });
          } }, 'Apagar')));
    }) : [el('p', { class: 'mudo', style: 'margin:0' }, 'A lixeira está vazia.')]));
  }
  desenharLixo().catch((e) => aviso(e.message));

  return el('div', { class: 'estreita pilha g24', style: 'padding-top:8px' },
    el('div', { class: 'linha', style: 'justify-content:space-between' },
      el('h1', { class: 'h1', style: 'font-size:clamp(36px,6vw,56px)' }, 'Minha conta'),
      el('span', { class: 'etq on' }, eu.papel === 'admin' ? 'ADMIN' : 'MEMBRO')),
    el('div', { class: 'linha' },
      el('a', { class: 'btn sec', href: '#/importar' }, 'Importar lista'),
      eu.papel === 'admin' ? el('a', { class: 'btn sec', href: '/admin.html' }, 'Configurações (admin)') : null),
    perfil, senha,
    el('section', { class: 'painel pilha g12' }, el('h2', { class: 'h3' }, 'Lixeira'), el('p', { class: 'mudo', style: 'margin:0;font-size:15px' }, 'Obras excluídas ficam aqui por 30 dias.'), caixaLixo),
    el('button', { class: 'btn sec grande', type: 'button', onclick: () => { sair(); location.hash = '#/login'; } }, 'Sair'));
}
