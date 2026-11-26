// Utilitários de interface: criação segura de elementos, ícones, estrelas, avisos.

export const TIPOS = { filme: 'Filmes', serie: 'Séries', dorama: 'Doramas', animacao: 'Animações' };
export const TIPO_UM = { filme: 'Filme', serie: 'Série', dorama: 'Dorama', animacao: 'Animação' };
export const ORDEM_TIPOS = ['filme', 'serie', 'dorama', 'animacao'];
export const QUEM = { take: 'Take', jess: 'Jess', os_dois: 'Os dois' };
export const PLATAFORMAS = ['Netflix', 'Amazon Prime Video', 'HBO Max', 'Disney Plus', 'Apple TV', 'Globoplay', 'Paramount Plus', 'Viki', 'Crunchyroll', 'Cinema'];
export const TAGS = ['Favorito', 'Rever', 'Chorei', 'Trilha sonora', 'Assustador', 'Conforto', 'Superestimado'];
export const PAISES = { KR: 'Coreia', JP: 'Japão', CN: 'China', TW: 'Taiwan', TH: 'Tailândia', HK: 'Hong Kong', PH: 'Filipinas', US: 'EUA', GB: 'Reino Unido', BR: 'Brasil', FR: 'França', ES: 'Espanha', DE: 'Alemanha', IT: 'Itália', MX: 'México', IN: 'Índia' };

/** Cria elemento sem nunca interpretar texto como HTML. */
export function el(tag, props = {}, ...filhos) {
  const n = document.createElement(tag);
  let valor;
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'value') valor = v; // aplicado depois dos filhos (select precisa das opções)
    else if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k === 'dataset') Object.assign(n.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    n.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  if (valor !== undefined) n.value = valor;
  return n;
}

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...filhos) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v);
  for (const f of filhos.flat(Infinity)) if (f !== null && f !== undefined && f !== false) n.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return n;
}

const CAMINHOS = {
  casa: 'M3 11l9-7 9 7v9H3z',
  grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  mais: 'M12 5v14M5 12h14',
  grafico: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  pessoa: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  busca: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  voltar: 'M15 5l-7 7 7 7',
  frente: 'M9 5l7 7-7 7',
  fechar: 'M5 5l14 14M19 5L5 19',
  lixo: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  lapis: 'M4 20h4L20 8l-4-4L4 16z',
};
export function icone(nome, tam = 24) {
  return svg('svg', { class: 'ico', viewBox: '0 0 24 24', width: tam, height: tam, 'aria-hidden': 'true' }, svg('path', { d: CAMINHOS[nome] }));
}

const PONTA = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z';
/** Estrela cheia, meia ou vazia em SVG (cor = currentColor). */
export function estrela(tipo, id) {
  if (tipo === 'meia') {
    const gid = `m${id ?? Math.random().toString(36).slice(2, 8)}`;
    return svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
      svg('defs', {}, svg('linearGradient', { id: gid }, svg('stop', { offset: '50%', 'stop-color': 'currentColor' }), svg('stop', { offset: '50%', 'stop-color': 'currentColor', 'stop-opacity': '.22' }))),
      svg('path', { d: PONTA, fill: `url(#${gid})` }));
  }
  return svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: PONTA, fill: 'currentColor', 'fill-opacity': tipo === 'cheia' ? '1' : '.22' }));
}

/** Nota do casal em estrelas (0,5 a 5). */
export function estrelas(nota, { mostrarVazias = true } = {}) {
  const box = el('span', { class: 'est', role: 'img', 'aria-label': nota ? `${formatarNum(nota)} de 5 estrelas` : 'sem nota do casal' });
  if (!nota) { box.append('—'); return box; }
  for (let i = 1; i <= 5; i++) {
    if (nota >= i) box.append(estrela('cheia'));
    else if (nota >= i - 0.5) box.append(estrela('meia'));
    else if (mostrarVazias) box.append(estrela('vazia'));
  }
  return box;
}

export const formatarNum = (n, casas = 1) => (n === null || n === undefined || Number.isNaN(n) ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas }));
export const media = (lista) => { const v = lista.filter((x) => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
export const nota = (n) => (n === null || n === undefined ? '—' : String(n));

export function aviso(texto) {
  const a = document.getElementById('aviso');
  a.textContent = texto;
  a.classList.add('on');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => a.classList.remove('on'), 3200);
}

/** Confirmação bonita (sem alert/confirm do navegador). */
export function confirmar({ titulo, texto, sim = 'Confirmar', nao = 'Cancelar' }) {
  return new Promise((ok) => {
    const fechar = (v) => { fundo.remove(); document.removeEventListener('keydown', esc); ok(v); };
    const esc = (e) => { if (e.key === 'Escape') fechar(false); };
    const botaoSim = el('button', { class: 'btn', onclick: () => fechar(true) }, sim);
    const fundo = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, onclick: (e) => { if (e.target === fundo) fechar(false); } },
      el('div', { class: 'caixa' },
        el('h2', { class: 'h3' }, titulo),
        texto ? el('p', { class: 'claro', style: 'margin:0' }, texto) : null,
        el('div', { class: 'linha' }, botaoSim, el('button', { class: 'btn sec', onclick: () => fechar(false) }, nao))));
    document.body.append(fundo);
    document.addEventListener('keydown', esc);
    botaoSim.focus();
  });
}

/** Pôster colorido (ou bloco com o título, se não houver imagem). */
export function poster(obra, { selo } = {}) {
  const box = el('div', { class: 'poster' });
  if (obra.poster) {
    const img = el('img', { src: obra.poster, alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => img.replaceWith(el('div', { class: 'vazio' }, obra.titulo)));
    box.append(img);
  } else {
    box.append(el('div', { class: 'vazio' }, obra.titulo));
  }
  if (selo) box.append(el('span', { class: 'selo' }, selo));
  return box;
}

export function iniciais(nome) {
  return String(nome || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export async function ocupado(botao, fn) {
  const antes = botao.disabled;
  botao.disabled = true;
  try { return await fn(); } catch (e) { aviso(e.message || 'Algo deu errado.'); } finally { botao.disabled = antes; }
}

export const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const decada = (ano) => (ano ? `${Math.floor(ano / 10) * 10}` : null);
export const rotuloDecada = (d) => (d ? `${String(d).slice(2)}s` : '—');
