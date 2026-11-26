// Vitrine: carrossel com o Top 10 do casal + fileiras.

import { carregarObras, estado, outro, porMelhores, mediaIndividual } from '../estado.js';
import { el, estrelas, icone, TIPOS, ORDEM_TIPOS, PAISES } from '../util.js';
import { fileira, metaObra } from '../componentes.js';

const TEMPO = 6000;

export default async function inicio(ctx) {
  ctx.layout.topo = 'sobre';
  ctx.layout.aba = 'inicio';
  const obras = await carregarObras();
  const eu = estado.eu?.id || null;

  if (!obras.length) {
    ctx.layout.topo = 'normal';
    if (!eu) return el('div', { class: 'vazio-box', style: 'min-height:70vh;justify-content:center' }, el('h1', { class: 'h1', style: 'font-size:clamp(36px,7vw,64px)' }, 'O diário ainda está vazio'), el('a', { class: 'btn grande', href: '#/login' }, 'Entrar'));
    return el('div', { class: 'vazio-box', style: 'min-height:70vh;justify-content:center' },
      el('h1', { class: 'h1', style: 'font-size:clamp(36px,7vw,64px)' }, 'O diário está vazio'),
      el('p', { class: 'claro', style: 'max-width:440px;margin:0' }, 'Adicionem o primeiro filme, série, dorama ou animação. Ou colem uma lista inteira de uma vez.'),
      el('div', { class: 'linha', style: 'justify-content:center' },
        el('a', { class: 'btn grande', href: '#/adicionar' }, '+ Adicionar obra'),
        el('a', { class: 'btn sec grande', href: '#/importar' }, 'Importar lista')));
  }

  // ---------- Carrossel Top 10 ----------
  const avaliadas = obras.filter((o) => o.notas.casal || mediaIndividual(o));
  const top = (avaliadas.length ? avaliadas : obras).slice().sort(porMelhores).slice(0, 10);
  const carrossel = montarCarrossel(top, ctx);

  // ---------- Fileiras ----------
  const recentes = obras.slice().sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''));
  const faltaMinha = eu ? recentes.filter((o) => o.notas[eu] === null || o.notas[eu] === undefined) : [];
  const faltaOutro = eu ? recentes.filter((o) => o.notas[eu] && (o.notas[outro(eu)] === null || o.notas[outro(eu)] === undefined)) : [];
  const dividiu = obras.filter((o) => o.notas.take && o.notas.jess && Math.abs(o.notas.take - o.notas.jess) >= 3)
    .sort((a, b) => Math.abs(b.notas.take - b.notas.jess) - Math.abs(a.notas.take - a.notas.jess));
  const rever = obras.filter((o) => o.tags?.includes('Rever')).sort(porMelhores);
  const favoritos = obras.filter((o) => o.tags?.includes('Favorito')).sort(porMelhores);

  const chips = el('nav', { class: 'chips rola', 'aria-label': 'Tipos', style: 'padding-top:12px' },
    el('a', { class: 'chip on', href: '#/secao/todos' }, 'Tudo'),
    ORDEM_TIPOS.map((t) => el('a', { class: 'chip', href: `#/secao/${t}` }, TIPOS[t])));

  const fileiras = [
    fileira('Falta a sua nota', faltaMinha, { sub: `${faltaMinha.length} obra${faltaMinha.length > 1 ? 's' : ''}`, opcoes: () => ({ selo: 'Sua nota' }) }),
    fileira(`Falta a nota ${outro(eu) === 'jess' ? 'da Jess' : 'do Take'}`, faltaOutro, { opcoes: () => ({ selo: outro(eu) === 'jess' ? 'Falta Jess' : 'Falta Take' }) }),
    fileira('Favoritos', favoritos),
    ...ORDEM_TIPOS.map((t) => {
      const lista = obras.filter((o) => o.tipo === t).sort(porMelhores);
      return fileira(TIPOS[t], lista.slice(0, 20), { verTudo: `#/secao/${t}`, sub: t === 'dorama' ? 'Coreia, Japão, China, Tailândia…' : null });
    }),
    fileira('Dividiu o casal', dividiu, { sub: 'Maior diferença entre as notas', opcoes: (o) => ({ linha: `Jess ${o.notas.jess} · Take ${o.notas.take}` }) }),
    fileira('Para rever', rever),
    fileira('Adicionados por último', recentes.slice(0, 15)),
  ].filter(Boolean);

  return el('div', {},
    carrossel,
    el('div', { class: 'pagina pilha g40', style: 'padding-top:8px' }, el('div', { class: 'so-cel' }, chips), ...fileiras));
}

function montarCarrossel(top, ctx) {
  let atual = 0;
  let timer = null;
  const raiz = el('section', { class: 'carrossel', 'aria-roledescription': 'carrossel', 'aria-label': 'Top 10 do casal' });

  const slides = top.map((o, i) => {
    const fundo = el('div', { class: 'fundo', style: o.fundo || o.poster ? `background-image:url("${encodeURI(o.fundo || o.poster)}")` : 'background:radial-gradient(120% 90% at 70% 30%,#333,#0a0a0a)' });
    return el('article', { class: `slide${i === 0 ? ' on' : ''}`, 'aria-roledescription': 'slide', 'aria-label': `${i + 1} de ${top.length}: ${o.titulo}`, 'aria-hidden': i === 0 ? 'false' : 'true' },
      fundo,
      el('div', { class: 'veu' }),
      el('div', { class: 'info' },
        el('div', { class: 'linha', style: 'gap:12px;flex-wrap:nowrap' },
          el('span', { class: 'num' }, String(i + 1).padStart(2, '0')),
          el('span', { style: 'font-size:11px;font-weight:700;letter-spacing:.18em;line-height:1.5' }, 'TOP 10 DO CASAL', el('br'),
            el('span', { class: 'claro', style: 'font-weight:600' }, [metaObra(o), o.plataforma].filter(Boolean).join(' · ').toUpperCase()))),
        el('h2', {}, o.titulo),
        o.sinopse ? el('p', { class: 'sin' }, o.sinopse) : null,
        el('div', { class: 'notas-linha mt16' },
          el('span', {}, el('span', { class: 'rot', style: 'display:block;color:#b3b3b3' }, 'Jess'), el('span', { class: 'n' }, o.notas.jess ?? '–')),
          el('span', {}, el('span', { class: 'rot', style: 'display:block;color:#b3b3b3' }, 'Take'), el('span', { class: 'n' }, o.notas.take ?? '–')),
          el('span', { style: 'border-left:1px solid rgba(255,255,255,.3);padding-left:22px' }, el('span', { class: 'rot', style: 'display:block;color:#b3b3b3' }, 'Casal'), el('span', { style: 'font-size:28px' }, estrelas(o.notas.casal))),
          el('a', { class: 'btn so-pc', href: `#/obra/${o.id}` }, 'Ver detalhes')),
        el('a', { class: 'btn cheio so-cel mt16', href: `#/obra/${o.id}` }, 'Ver detalhes')));
  });

  const botoes = top.map((o, i) => el('button', { type: 'button', 'aria-label': `Ir para ${i + 1}: ${o.titulo}`, onclick: () => ir(i) }, el('span', {}, el('i'))));
  const lista = el('div', { class: 'lista' }, botoes);

  function marcar() {
    slides.forEach((s, i) => { s.classList.toggle('on', i === atual); s.setAttribute('aria-hidden', String(i !== atual)); });
    botoes.forEach((b, i) => {
      b.className = i < atual ? 'feito' : '';
      b.setAttribute('aria-current', String(i === atual));
    });
    // reinicia a animação da barra atual
    const atualB = botoes[atual];
    atualB.className = '';
    void atualB.offsetWidth;
    atualB.className = 'atual';
  }
  function ir(i) {
    atual = (i + top.length) % top.length;
    marcar();
    reiniciar();
  }
  function reiniciar() {
    clearInterval(timer);
    if (top.length > 1) timer = setInterval(() => { atual = (atual + 1) % top.length; marcar(); }, TEMPO);
  }

  // Deslizar com o dedo
  let x0 = null;
  raiz.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  raiz.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) ir(atual + (dx < 0 ? 1 : -1));
  });
  // Pausa com a aba escondida ou mouse em cima
  const visivel = () => (document.hidden ? (clearInterval(timer), raiz.classList.add('pausado')) : (raiz.classList.remove('pausado'), reiniciar()));
  document.addEventListener('visibilitychange', visivel);
  raiz.addEventListener('mouseenter', () => { clearInterval(timer); raiz.classList.add('pausado'); });
  raiz.addEventListener('mouseleave', () => { raiz.classList.remove('pausado'); reiniciar(); });
  ctx.aoSair(() => { clearInterval(timer); document.removeEventListener('visibilitychange', visivel); });

  raiz.append(...slides, el('div', { class: 'barras' },
    el('button', { class: 'btn-ico so-pc', type: 'button', 'aria-label': 'Anterior', onclick: () => ir(atual - 1) }, icone('voltar', 20)),
    lista,
    el('button', { class: 'btn-ico so-pc', type: 'button', 'aria-label': 'Próximo', onclick: () => ir(atual + 1) }, icone('frente', 20))));
  marcar();
  reiniciar();
  return raiz;
}
