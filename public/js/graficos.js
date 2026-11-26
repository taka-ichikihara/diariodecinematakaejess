// Gráficos em SVG, em tons de cinza. Passar o dedo/mouse destaca a fatia e mostra o valor no centro.

import { el, svg, formatarNum } from './util.js';

export const CINZAS = ['#FFFFFF', '#C8C8C8', '#9A9A9A', '#707070', '#4D4D4D', '#2E2E2E'];

function arco(cx, cy, r, ini, fim, cor, largura, extra = {}) {
  const C = 2 * Math.PI * r;
  const tam = Math.max(0, (fim - ini) * C - (fim - ini < 1 ? 2 : 0));
  return svg('circle', { cx, cy, r, fill: 'none', stroke: cor, 'stroke-width': largura, 'stroke-dasharray': `${tam} ${C}`, 'stroke-dashoffset': -ini * C, transform: `rotate(-90 ${cx} ${cy})`, style: 'transition:opacity .2s;cursor:pointer', ...extra });
}

/** Rosca. itens: [{ rotulo, valor }] */
export function rosca(itens, { centro, sub = '' } = {}) {
  const total = itens.reduce((a, b) => a + b.valor, 0) || 1;
  const pedacos = [];
  const tCentro = svg('text', { x: 100, y: 98, 'text-anchor': 'middle', fill: '#fff', 'font-size': 34, 'font-weight': 800, style: 'font-family:var(--titulo)' }, centro ?? total);
  const tSub = svg('text', { x: 100, y: 122, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 13 }, sub);
  let acc = 0;
  itens.forEach((it, i) => {
    const p = arco(100, 100, 70, acc, acc + it.valor / total, CINZAS[i % CINZAS.length], 32, { 'aria-label': `${it.rotulo}: ${it.valor}` });
    p.append(svg('title', {}, `${it.rotulo}: ${it.valor} (${Math.round((it.valor / total) * 100)}%)`));
    acc += it.valor / total;
    pedacos.push(p);
  });
  const legenda = el('div', { class: 'legenda', style: 'flex:1 1 160px' }, itens.map((it, i) => el('div', { class: 'it' }, el('span', { class: 'cor', style: `background:${CINZAS[i % CINZAS.length]}` }), it.rotulo, el('b', {}, `${Math.round((it.valor / total) * 100)}%`))));
  ligarDestaque(pedacos, [...legenda.children], (i) => { tCentro.textContent = itens[i].valor; tSub.textContent = itens[i].rotulo; }, () => { tCentro.textContent = centro ?? total; tSub.textContent = sub; });
  return el('div', { class: 'linha', style: 'gap:24px;align-items:center' },
    svg('svg', { viewBox: '0 0 200 200', width: 170, height: 170, role: 'img', 'aria-label': itens.map((it) => `${it.rotulo} ${Math.round((it.valor / total) * 100)}%`).join(', ') }, pedacos, tCentro, tSub),
    legenda);
}

/** Sunburst: anel de dentro = grupos; anel de fora = subgrupos de cada grupo. */
export function sunburst(grupos) {
  const total = grupos.reduce((a, g) => a + g.valor, 0) || 1;
  const fatias = [];
  const tCentro = svg('text', { x: 120, y: 116, 'text-anchor': 'middle', fill: '#fff', 'font-size': 26, 'font-weight': 800, style: 'font-family:var(--titulo)' }, '');
  const tSub = svg('text', { x: 120, y: 136, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 11 }, '');
  let acc = 0;
  grupos.forEach((g, i) => {
    const cor = CINZAS[i % CINZAS.length];
    const ini = acc, fim = acc + g.valor / total;
    const grupo = svg('g', { style: 'transition:opacity .2s' });
    const dentro = arco(120, 120, 56, ini, fim, cor, 26);
    dentro.append(svg('title', {}, `${g.rotulo}: ${g.valor}`));
    grupo.append(dentro);
    let a2 = ini;
    (g.filhos || []).forEach((f, j) => {
      const fim2 = a2 + f.valor / total;
      const fora = arco(120, 120, 92, a2, fim2, cor, 28, { opacity: j % 2 ? 0.62 : 1 });
      fora.append(svg('title', {}, `${g.rotulo} › ${f.rotulo}: ${f.valor}`));
      grupo.append(fora);
      a2 = fim2;
    });
    acc = fim;
    fatias.push(grupo);
  });
  const legenda = el('div', { class: 'legenda', style: 'flex:1 1 200px' }, grupos.map((g, i) => el('div', { class: 'it', style: 'align-items:flex-start;border-bottom:1px solid var(--linha);padding-bottom:8px' },
    el('span', { class: 'cor', style: `background:${CINZAS[i % CINZAS.length]};margin-top:5px` }),
    el('span', { class: 'pilha' }, el('span', { style: 'font-weight:600' }, g.rotulo), g.filhos?.length ? el('span', { class: 'mudo', style: 'font-size:13px' }, g.filhos.map((f) => f.rotulo).join(' · ')) : null),
    el('b', {}, `${Math.round((g.valor / total) * 100)}%`))));
  ligarDestaque(fatias, [...legenda.children], (i) => { tCentro.textContent = `${Math.round((grupos[i].valor / total) * 100)}%`; tSub.textContent = grupos[i].rotulo; }, () => { tCentro.textContent = ''; tSub.textContent = ''; });
  return el('div', { class: 'linha', style: 'gap:24px;align-items:center' },
    svg('svg', { viewBox: '0 0 240 240', width: 220, height: 220, role: 'img', 'aria-label': grupos.map((g) => `${g.rotulo} ${Math.round((g.valor / total) * 100)}%`).join(', ') }, fatias, tCentro, tSub),
    legenda);
}

function ligarDestaque(partes, legendas, aoEntrar, aoSair) {
  const marcar = (i) => { partes.forEach((p, j) => { p.style.opacity = j === i ? '' : '.18'; }); legendas.forEach((l, j) => { l.style.opacity = j === i ? '1' : '.4'; }); aoEntrar(i); };
  const limpar = () => { partes.forEach((p) => { p.style.opacity = ''; }); legendas.forEach((l) => { l.style.opacity = ''; }); aoSair(); };
  [partes, legendas].forEach((lista) => lista.forEach((p, i) => {
    p.addEventListener('mouseenter', () => marcar(i));
    p.addEventListener('mouseleave', limpar);
    p.addEventListener('click', (e) => { e.stopPropagation(); marcar(i); });
  }));
}

/** Radar com duas séries. eixos: [nome]; series: [{ nome, valores, cor, tracejado }] */
export function radar(eixos, series) {
  const cx = 150, cy = 150, R = 105, n = eixos.length;
  const ponto = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R * (v / 10), cy + Math.sin(a) * R * (v / 10)]; };
  const poli = (v) => eixos.map((_, i) => ponto(i, v).join(',')).join(' ');
  return el('figure', { style: 'margin:0' },
    svg('svg', { viewBox: '-95 -10 490 320', style: 'width:100%;max-width:480px;height:auto', role: 'img', 'aria-label': series.map((s) => `${s.nome}: ${eixos.map((e, i) => `${e} ${formatarNum(s.valores[i])}`).join(', ')}`).join('. ') },
      [2.5, 5, 7.5, 10].map((v) => svg('polygon', { points: poli(v), fill: 'none', stroke: '#2a2a2a' })),
      eixos.map((_, i) => { const [x, y] = ponto(i, 10); return svg('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: '#2a2a2a' }); }),
      series.map((s) => svg('polygon', { points: s.valores.map((v, i) => ponto(i, v || 0).join(',')).join(' '), fill: s.tracejado ? 'none' : 'rgba(255,255,255,.14)', stroke: s.cor, 'stroke-width': 2.5, 'stroke-dasharray': s.tracejado ? '7 5' : null })),
      eixos.map((e, i) => { const [x, y] = ponto(i, 12.4); return svg('text', { x, y: y + 4, 'text-anchor': Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end', fill: '#b3b3b3', 'font-size': 13 }, e); })),
    el('figcaption', { class: 'linha', style: 'gap:24px;font-size:14px;color:#b3b3b3' },
      series.map((s) => el('span', { class: 'linha', style: 'gap:8px' }, el('span', { style: s.tracejado ? `width:24px;border-top:3px dashed ${s.cor}` : `width:24px;height:3px;background:${s.cor}` }), s.nome))));
}

/** Dispersão Take × Jess. pontos: [{ x, y, titulo, destaque, href }] */
export function dispersao(pontos) {
  const p = (v) => 40 + (v - 1) * 28.9; // 1..10 → 40..300
  const contagem = new Map();
  for (const pt of pontos) { const k = `${pt.x},${pt.y}`; contagem.set(k, (contagem.get(k) || 0) + 1); }
  const vistos = new Set();
  return svg('svg', { viewBox: '0 0 340 340', style: 'width:100%;max-width:420px;height:auto', role: 'img', 'aria-label': `Notas do Take e da Jess por obra. ${pontos.filter((x) => x.destaque).map((x) => `${x.titulo}: Take ${x.x}, Jess ${x.y}`).join('; ')}` },
    svg('line', { x1: 40, y1: 300, x2: 300, y2: 300, stroke: '#2a2a2a' }),
    svg('line', { x1: 40, y1: 40, x2: 40, y2: 300, stroke: '#2a2a2a' }),
    svg('line', { x1: p(1), y1: 340 - p(1), x2: p(10), y2: 340 - p(10), stroke: '#3a3a3a', 'stroke-dasharray': '6 6' }),
    [1, 5, 10].map((v) => [svg('text', { x: p(v), y: 318, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 12 }, v), svg('text', { x: 26, y: 340 - p(v) + 4, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 12 }, v)]),
    pontos.map((pt) => {
      const k = `${pt.x},${pt.y}`;
      const n = contagem.get(k);
      const raio = 5 + Math.min(6, n - 1) * 1.5;
      const c = svg('circle', { cx: p(pt.x), cy: 340 - p(pt.y), r: pt.destaque ? raio + 3 : raio, fill: pt.destaque ? '#fff' : '#6e6e6e', 'fill-opacity': pt.destaque ? 1 : 0.85 });
      c.append(svg('title', {}, `${pt.titulo}: Take ${pt.x} · Jess ${pt.y}`));
      if (pt.destaque && !vistos.has(k)) {
        vistos.add(k);
        const rotulo = svg('text', { x: p(pt.x) + (pt.x > 6 ? -12 : 12), y: 340 - p(pt.y) - 12, 'text-anchor': pt.x > 6 ? 'end' : 'start', fill: '#fff', 'font-size': 12, 'font-weight': 600 }, pt.titulo.length > 22 ? `${pt.titulo.slice(0, 21)}…` : pt.titulo);
        return pt.href ? svg('a', { href: pt.href }, c, rotulo) : [c, rotulo];
      }
      return pt.href ? svg('a', { href: pt.href }, c) : c;
    }),
    svg('text', { x: 170, y: 336, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 12 }, 'Nota do Take →'),
    svg('text', { x: 12, y: 170, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 12, transform: 'rotate(-90 12 170)' }, 'Nota da Jess →'));
}

/** Barras horizontais. itens: [{ rotulo, valor, texto }] */
export function barrasH(itens) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return el('div', { class: 'pilha g12' }, itens.map((it, i) => el('div', { class: 'barra-h' },
    el('span', { style: 'font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, it.rotulo),
    el('span', { class: 'trilha' }, el('i', { style: `width:${(it.valor / max) * 100}%;background:${CINZAS[Math.min(i, CINZAS.length - 1)]}` })),
    el('b', { style: 'text-align:right' }, it.texto ?? it.valor))));
}

/** Colunas verticais. itens: [{ rotulo, valor }] */
export function colunas(itens) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return el('div', { style: 'display:flex;align-items:flex-end;gap:10px;height:200px' }, itens.map((it) => el('div', { style: 'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;height:100%' },
    el('b', { style: 'font-size:14px' }, it.valor),
    el('span', { style: `width:100%;height:${Math.max(2, (it.valor / max) * 100)}%;background:${it.valor === max ? '#fff' : '#6e6e6e'};border-radius:4px 4px 0 0` }),
    el('span', { class: 'mudo', style: 'font-size:13px' }, it.rotulo))));
}
