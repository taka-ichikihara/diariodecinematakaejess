// Rotas (#/…), topo e abas. Cada tela fica em js/telas/*.js e devolve um elemento.

import { sessao } from './api.js';
import { garantirEu, estado } from './estado.js';
import { el, icone, iniciais } from './util.js';

const ROTAS = [
  [/^$/, 'inicio'],
  [/^secao\/(todos|filme|serie|dorama|animacao)$/, 'secao'],
  [/^obra\/([0-9a-f-]{36})$/, 'obra'],
  [/^pessoa\/(.+)$/, 'pessoa'],
  [/^adicionar$/, 'adicionar'],
  [/^adicionar\/manual$/, 'ficha'],
  [/^adicionar\/(movie|tv)\/(\d+)$/, 'ficha'],
  [/^editar\/([0-9a-f-]{36})$/, 'ficha'],
  [/^importar$/, 'importar'],
  [/^dashboard$/, 'dashboard'],
  [/^conta$/, 'conta'],
  [/^login$/, 'login'],
];

// Telas que visitantes (sem login) podem ver
const PUBLICAS = new Set(['inicio', 'secao', 'obra', 'pessoa', 'dashboard', 'login']);

const MENU = [
  ['Filmes', '#/secao/filme', 'filme'],
  ['Séries', '#/secao/serie', 'serie'],
  ['Doramas', '#/secao/dorama', 'dorama'],
  ['Animações', '#/secao/animacao', 'animacao'],
  ['Dashboard', '#/dashboard', 'dashboard'],
];

const app = document.getElementById('app');
let limpezas = [];
let geracao = 0;

function topo({ sobre, ativo }) {
  const eu = estado.eu;
  return el('header', { class: `topo${sobre ? ' sobre' : ''}` },
    el('a', { class: 'logo', href: '#/' }, el('b', {}, 'DIÁRIO DE CINEMA'), el('small', {}, 'TAKA & JESS')),
    el('nav', { class: 'menu', 'aria-label': 'Seções' }, MENU.map(([t, h, id]) => el('a', { href: h, class: ativo === id ? 'ativo' : '' }, t))),
    el('div', { class: 'acoes-topo' },
      el('a', { class: 'btn-ico', href: '#/secao/todos', 'aria-label': 'Buscar no diário' }, icone('busca', 20)),
      eu ? el('a', { class: 'btn so-pc', href: '#/adicionar' }, '+ Adicionar') : el('a', { class: 'btn', href: '#/login' }, 'Entrar'),
      eu ? el('a', { class: 'btn-ico so-pc', href: '#/conta', 'aria-label': 'Minha conta', style: 'background:#fff;color:#000;font-family:var(--titulo);font-weight:800;border-color:#fff' }, iniciais(eu.nome)) : null));
}

function abas(ativo) {
  const a = (id, href, rotulo, ico) => el('a', { href, class: ativo === id ? 'ativo' : '' }, icone(ico), rotulo);
  const logado = Boolean(estado.eu);
  return el('nav', { class: 'abas', 'aria-label': 'Navegação principal' },
    a('inicio', '#/', 'Início', 'casa'),
    a('colecao', '#/secao/todos', 'Coleção', 'grade'),
    el('a', { class: 'mais', href: logado ? '#/adicionar' : '#/login', 'aria-label': logado ? 'Adicionar obra' : 'Entrar para adicionar' }, icone('mais', 26)),
    a('dashboard', '#/dashboard', 'Dashboard', 'grafico'),
    logado ? a('conta', '#/conta', 'Conta', 'pessoa') : a('login', '#/login', 'Entrar', 'pessoa'));
}

async function render() {
  const minha = ++geracao;
  for (const f of limpezas) { try { f(); } catch { /* ignora */ } }
  limpezas = [];

  const caminho = decodeURIComponent(location.hash.replace(/^#\/?/, '').split('?')[0]);
  let nome = null;
  let params = [];
  for (const [re, tela] of ROTAS) {
    const m = caminho.match(re);
    if (m) { nome = tela; params = m.slice(1); break; }
  }
  if (!nome) { location.replace('#/'); return; }

  // Logado: carrega a conta. Visitante: só pode ver as telas públicas.
  if (sessao.token && !estado.eu) {
    try { await garantirEu(); } catch { /* sessão inválida: segue como visitante */ }
  }
  if (!estado.eu && !PUBLICAS.has(nome)) { location.replace('#/login'); return; }

  const ctx = {
    params,
    caminho,
    consulta: new URLSearchParams(location.hash.split('?')[1] || ''),
    layout: { topo: 'normal', aba: null, ativo: null },
    aoSair: (fn) => limpezas.push(fn),
    atual: () => minha === geracao,
  };

  try {
    const modulo = await import(`./telas/${nome}.js`);
    const conteudo = await modulo.default(ctx);
    if (minha !== geracao) return;
    const partes = [];
    if (ctx.layout.topo !== 'nenhum') partes.push(topo({ sobre: ctx.layout.topo === 'sobre', ativo: ctx.layout.ativo }));
    partes.push(el('main', { id: 'conteudo' }, conteudo));
    if (nome !== 'login') partes.push(abas(ctx.layout.aba));
    app.replaceChildren(...partes);
    if (!ctx.manterRolagem) window.scrollTo(0, 0);
    const titulo = ctx.titulo ? `${ctx.titulo} · Diário de Cinema` : 'Diário de Cinema · Taka & Jess';
    document.title = titulo;
  } catch (e) {
    console.error(e);
    if (e.status === 401) { location.replace('#/login'); return; }
    app.replaceChildren(topo({}), el('main', {}, el('div', { class: 'vazio-box' },
      el('h1', { class: 'h2' }, 'Algo deu errado'),
      el('p', { class: 'claro' }, e.message || 'Tente de novo.'),
      el('a', { class: 'btn', href: '#/' }, 'Voltar ao início'))), abas(null));
  }
}

window.addEventListener('hashchange', render);
window.addEventListener('sessao-expirada', () => { estado.eu = null; });
render();
