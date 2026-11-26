// Página da pessoa: tudo que vocês viram com aquele diretor, autor ou ator.

import { carregarObras, porMelhores } from '../estado.js';
import { el, estrelas, media, formatarNum, iniciais, normalizar } from '../util.js';
import { cartao } from '../componentes.js';

export default async function pessoa(ctx) {
  const nome = ctx.params[0];
  ctx.titulo = nome;
  const alvo = normalizar(nome);
  const obras = await carregarObras();

  const papeis = new Set();
  let foto = null;
  const lista = obras.filter((o) => {
    let achou = false;
    for (const a of o.creditos?.autor || []) if (normalizar(a.nome) === alvo) { achou = true; papeis.add(a.funcao || 'Autor'); }
    for (const d of o.creditos?.direcao || []) if (normalizar(d.nome) === alvo) { achou = true; papeis.add('Direção'); }
    for (const e of o.creditos?.elenco || []) if (normalizar(e.nome) === alvo) { achou = true; papeis.add(o.tipo === 'animacao' ? 'Voz' : 'Elenco'); foto ||= e.foto; }
    return achou;
  }).sort(porMelhores);

  const mJ = media(lista.map((o) => o.notas.jess));
  const mT = media(lista.map((o) => o.notas.take));
  const mC = media(lista.map((o) => o.notas.casal));
  const bloco = (rot, conteudo) => el('div', {}, el('div', { class: 'rot' }, rot), el('div', { style: 'font-family:var(--titulo);font-weight:800;font-size:44px;line-height:1.15' }, conteudo));

  return el('div', { class: 'pagina pilha g32', style: 'padding-top:16px' },
    el('a', { href: '#/', class: 'claro', style: 'text-decoration:none', onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, '← Voltar'),
    el('section', { class: 'linha', style: 'gap:28px;align-items:center' },
      foto ? el('img', { src: foto, alt: '', style: 'width:160px;height:160px;border-radius:50%;object-fit:cover;filter:grayscale(1)' })
        : el('span', { 'aria-hidden': 'true', style: 'width:160px;height:160px;border-radius:50%;background:linear-gradient(160deg,#4a4a4a,#1a1a1a);display:flex;align-items:center;justify-content:center;font-family:var(--titulo);font-weight:800;font-size:52px;color:#b3b3b3' }, iniciais(nome)),
      el('div', { class: 'pilha g12', style: 'flex:1 1 320px;min-width:0' },
        el('span', { class: 'rot claro' }, [...papeis].join(' · ') || 'Pessoa'),
        el('h1', { class: 'h1' }, nome),
        el('div', { class: 'linha', style: 'gap:32px;margin-top:12px' },
          bloco('Obras vistas', String(lista.length)),
          bloco('Média Jess', formatarNum(mJ)),
          bloco('Média Take', formatarNum(mT)),
          el('div', { style: 'border-left:1px solid var(--borda);padding-left:32px' }, el('div', { class: 'rot' }, 'Média do casal'), el('div', { style: 'font-size:36px;line-height:1.5' }, estrelas(mC ? Math.round(mC * 2) / 2 : null)))))),
    el('section', { class: 'pilha g16' },
      el('h2', { class: 'h2' }, 'O que vocês viram'),
      lista.length ? el('div', { class: 'grade' }, lista.map((o) => cartao(o))) : el('p', { class: 'mudo' }, 'Nenhuma obra com essa pessoa no diário.')));
}
