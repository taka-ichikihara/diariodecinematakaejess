// Dashboard: números, gráficos e conquistas, com filtro por tipo e plataforma.

import { carregarObras } from '../estado.js';
import { el, estrelas, media, formatarNum, decada, rotuloDecada, TIPOS, ORDEM_TIPOS, QUEM } from '../util.js';
import { rosca, sunburst, radar, dispersao, barrasH, colunas } from '../graficos.js';
import { calcularConquistas } from '../conquistas.js';

export default async function dashboard(ctx) {
  ctx.titulo = 'Dashboard';
  ctx.layout.aba = 'dashboard';
  ctx.layout.ativo = 'dashboard';
  const todas = await carregarObras();
  const filtro = { tipo: '', plataforma: '' };
  const corpo = el('div', { class: 'pilha g24' });

  const chips = el('div', { class: 'chips rola', role: 'group', 'aria-label': 'Filtrar por tipo' });
  const desenharChips = () => chips.replaceChildren(...[['', 'Tudo'], ...ORDEM_TIPOS.map((t) => [t, TIPOS[t]])].map(([v, t]) =>
    el('button', { type: 'button', class: `chip${filtro.tipo === v ? ' on' : ''}`, 'aria-pressed': String(filtro.tipo === v), onclick: () => { filtro.tipo = v; desenharChips(); desenhar(); } }, t)));
  desenharChips();
  const plataformas = [...new Set(todas.map((o) => o.plataforma).filter(Boolean))].sort();
  const selPlat = el('select', { class: 'entrada', 'aria-label': 'Filtrar por plataforma', style: 'max-width:260px;padding:12px 36px 12px 14px', onchange: (e) => { filtro.plataforma = e.target.value; desenhar(); } },
    el('option', { value: '' }, 'Todas as plataformas'), plataformas.map((p) => el('option', { value: p }, p)));

  function desenhar() {
    const obras = todas.filter((o) => (!filtro.tipo || o.tipo === filtro.tipo) && (!filtro.plataforma || o.plataforma === filtro.plataforma));
    if (!obras.length) {
      corpo.replaceChildren(el('div', { class: 'vazio-box' }, el('p', { class: 'claro' }, todas.length ? 'Nada com esse filtro.' : 'O dashboard aparece quando o diário tiver obras.'), todas.length ? null : el('a', { class: 'btn', href: '#/adicionar' }, '+ Adicionar obra')));
      return;
    }
    corpo.replaceChildren(numeros(obras), el('div', { class: 'paineis' }, ...paineis(obras, !filtro.tipo)));
  }
  desenhar();

  return el('div', { class: 'pagina pilha g24', style: 'padding-top:8px' },
    el('h1', { class: 'h1' }, 'Dashboard'),
    chips, plataformas.length > 1 ? selPlat : null,
    corpo);
}

function numeros(obras) {
  const minutos = obras.reduce((a, o) => {
    if (o.tipo === 'filme' || o.tipo === 'animacao') return a + (o.duracao_min || 0);
    if (o.episodios_total && o.duracao_min) return a + o.episodios_total * o.duracao_min;
    return a;
  }, 0);
  const ambos = obras.filter((o) => o.notas.take && o.notas.jess);
  const sintonia = ambos.length ? Math.round((ambos.filter((o) => Math.abs(o.notas.take - o.notas.jess) <= 1).length / ambos.length) * 100) : null;
  const mC = media(obras.map((o) => o.notas.casal));
  const kpi = (rot, v, s) => el('div', { class: 'painel' }, el('div', { class: 'rot' }, rot), el('div', { class: 'v' }, v), el('div', { class: 'claro', style: 'font-size:13px' }, s));
  return el('section', { class: 'kpis' },
    kpi('Obras', obras.length, ORDEM_TIPOS.map((t) => { const n = obras.filter((o) => o.tipo === t).length; return n ? `${n} ${TIPOS[t].toLowerCase()}` : null; }).filter(Boolean).join(' · ')),
    kpi('Horas', minutos ? `${formatarNum(minutos / 60, 0)}h` : '—', 'assistindo juntos (aprox.)'),
    kpi('Casal', mC ? `${formatarNum(mC)}★` : '—', 'média de estrelas'),
    kpi('Sintonia', sintonia === null ? '—' : `${sintonia}%`, 'notas a até 1 ponto'),
    kpi('Média Take', formatarNum(media(obras.map((o) => o.notas.take))), 'de 10'),
    kpi('Média Jess', formatarNum(media(obras.map((o) => o.notas.jess))), 'de 10'));
}

function painel(titulo, sub, conteudo) {
  return el('section', { class: 'painel' }, el('h3', {}, titulo), sub ? el('p', { class: 'ps' }, sub) : null, conteudo);
}

function contar(lista, chave) {
  const m = new Map();
  for (const o of lista) for (const k of [].concat(chave(o) ?? [])) if (k) m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function paineis(obras, mostrarTipos) {
  const saida = [];

  if (mostrarTipos) {
    saida.push(painel('O que vocês assistem', `${obras.length} obras no total`,
      rosca(ORDEM_TIPOS.map((t) => ({ rotulo: TIPOS[t], valor: obras.filter((o) => o.tipo === t).length })).filter((x) => x.valor), { centro: obras.length, sub: 'obras' })));
  }

  // Gêneros: anel de dentro = gênero principal; de fora = segundo gênero (ou subgênero)
  const principal = contar(obras, (o) => o.generos?.[0] || 'Sem gênero');
  const topo = principal.slice(0, 5);
  const resto = principal.slice(5).reduce((a, [, n]) => a + n, 0);
  const grupos = topo.map(([g, n]) => {
    const dele = obras.filter((o) => (o.generos?.[0] || 'Sem gênero') === g);
    const filhos = contar(dele, (o) => o.subgeneros?.[0] || o.generos?.[1] || null);
    const somados = filhos.slice(0, 3).map(([r, v]) => ({ rotulo: r, valor: v }));
    const usado = somados.reduce((a, f) => a + f.valor, 0);
    if (n - usado > 0) somados.push({ rotulo: 'só ' + g.toLowerCase(), valor: n - usado });
    return { rotulo: g, valor: n, filhos: somados };
  });
  if (resto) grupos.push({ rotulo: 'Outros', valor: resto, filhos: [{ rotulo: 'outros', valor: resto }] });
  saida.push(painel('Gêneros e subgêneros', 'Dentro: gênero principal · fora: o que vem junto', sunburst(grupos)));

  // Radar de gosto por gênero
  const generosRadar = contar(obras.filter((o) => o.notas.take || o.notas.jess), (o) => o.generos || []).slice(0, 6).map(([g]) => g);
  if (generosRadar.length >= 3) {
    const mediaPor = (quem) => generosRadar.map((g) => media(obras.filter((o) => (o.generos || []).includes(g)).map((o) => o.notas[quem])) || 0);
    saida.push(painel('Gosto de cada um', 'Média por gênero, de 0 a 10',
      radar(generosRadar, [{ nome: 'Take', valores: mediaPor('take'), cor: '#fff' }, { nome: 'Jess', valores: mediaPor('jess'), cor: '#9a9a9a', tracejado: true }])));
  }

  // Sintonia
  const ambos = obras.filter((o) => o.notas.take && o.notas.jess);
  if (ambos.length) {
    const limite = ambos.map((o) => Math.abs(o.notas.take - o.notas.jess)).sort((a, b) => b - a)[Math.min(2, ambos.length - 1)];
    saida.push(painel('Sintonia do casal', 'Cada ponto é uma obra. Na diagonal, vocês concordaram',
      dispersao(ambos.map((o) => ({ x: o.notas.take, y: o.notas.jess, titulo: o.titulo, href: `#/obra/${o.id}`, destaque: Math.abs(o.notas.take - o.notas.jess) >= Math.max(3, limite) })))));
  }

  // Plataformas
  const plats = contar(obras, (o) => o.plataforma);
  if (plats.length) saida.push(painel('Onde vocês assistem', 'Plataformas e cinema', barrasH(plats.slice(0, 8).map(([p, n]) => ({ rotulo: p, valor: n, texto: `${Math.round((n / obras.length) * 100)}%` })))));

  // Quem escolhe melhor
  const quem = Object.keys(QUEM).map((k) => ({ k, lista: obras.filter((o) => o.quem_escolheu === k) })).filter((x) => x.lista.length);
  if (quem.length) {
    const total = quem.reduce((a, x) => a + x.lista.length, 0);
    const cores = { take: '#fff', jess: '#8c8c8c', os_dois: '#2e2e2e' };
    saida.push(painel('Quem escolhe melhor', 'Quem escolheu e a média do casal',
      el('div', { class: 'pilha g24' },
        el('div', { style: 'display:flex;height:52px;border-radius:6px;overflow:hidden;font-weight:700;font-size:15px' },
          quem.map((x) => el('span', { style: `flex:${x.lista.length};background:${cores[x.k]};color:${x.k === 'os_dois' ? '#fff' : '#000'};display:flex;align-items:center;padding-left:12px;white-space:nowrap;overflow:hidden` }, `${QUEM[x.k]} ${Math.round((x.lista.length / total) * 100)}%`))),
        el('div', { style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px' },
          quem.map((x) => { const m = media(x.lista.map((o) => o.notas.casal)); return el('div', {}, el('div', { class: 'rot' }, `${QUEM[x.k]} escolhe`), el('div', { style: 'font-size:22px;margin-top:6px' }, estrelas(m ? Math.round(m * 2) / 2 : null)), el('div', { class: 'mudo', style: 'font-size:13px' }, `${x.lista.length} obra${x.lista.length > 1 ? 's' : ''}`)); })))));
  }

  // Diretores favoritos
  const diretores = contar(obras, (o) => (o.creditos?.direcao || []).map((d) => d.nome)).filter(([, n]) => n >= 2)
    .map(([nome, n]) => ({ nome, n, m: media(obras.filter((o) => (o.creditos?.direcao || []).some((d) => d.nome === nome)).map((o) => o.notas.casal)) }))
    .sort((a, b) => (b.m ?? 0) - (a.m ?? 0) || b.n - a.n).slice(0, 5);
  if (diretores.length) saida.push(painel('Diretores favoritos', 'Mínimo de 2 obras · média do casal',
    el('div', {}, diretores.map((d, i) => el('a', { class: 'rank', href: `#/pessoa/${encodeURIComponent(d.nome)}` },
      el('span', { class: 'p' }, i + 1), el('span', { class: 'pilha' }, el('b', {}, d.nome), el('span', { class: 'mudo', style: 'font-size:13px' }, `${d.n} obras`)), el('span', { style: 'font-size:18px' }, estrelas(d.m ? Math.round(d.m * 2) / 2 : null, { mostrarVazias: false })))))));

  // Atores que mais aparecem
  const atores = contar(obras, (o) => (o.creditos?.elenco || []).slice(0, 8).map((p) => p.nome)).filter(([, n]) => n >= 2).slice(0, 6);
  if (atores.length) saida.push(painel('Rostos de sempre', 'Quem mais aparece no que vocês veem',
    el('div', {}, atores.map(([nome, n], i) => el('a', { class: 'rank', href: `#/pessoa/${encodeURIComponent(nome)}` }, el('span', { class: 'p' }, i + 1), el('b', {}, nome), el('span', { class: 'claro' }, `${n} obras`))))));

  // Maiores divergências
  const div = ambos.filter((o) => o.notas.take !== o.notas.jess).sort((a, b) => Math.abs(b.notas.take - b.notas.jess) - Math.abs(a.notas.take - a.notas.jess)).slice(0, 5);
  if (div.length) saida.push(painel('Maiores divergências', 'Onde as notas ficaram mais longe',
    el('div', {}, div.map((o) => el('a', { class: 'rank', href: `#/obra/${o.id}`, style: 'grid-template-columns:1fr auto auto' },
      el('b', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, o.titulo),
      el('span', { class: 'claro', style: 'font-size:14px' }, `J ${o.notas.jess} · T ${o.notas.take}`),
      el('span', { style: 'font-family:var(--titulo);font-weight:800;font-size:22px' }, `Δ${Math.abs(o.notas.take - o.notas.jess)}`))))));

  // Décadas
  const decadas = contar(obras, (o) => decada(o.ano)).sort((a, b) => a[0] - b[0]);
  if (decadas.length) saida.push(painel('Por década de lançamento', 'Clássicos ou novidades?', colunas(decadas.map(([d, n]) => ({ rotulo: rotuloDecada(d), valor: n })))));

  // Melhores séries por temporada (evolução)
  const series = obras.filter((o) => ['serie', 'dorama'].includes(o.tipo) && (o.temporadas || []).filter((t) => t.notas.casal).length >= 2);
  if (series.length) {
    const linhas = series.map((o) => {
      const ts = o.temporadas.filter((t) => t.notas.casal);
      return { o, delta: ts.at(-1).notas.casal - ts[0].notas.casal, melhor: ts.slice().sort((a, b) => b.notas.casal - a.notas.casal)[0] };
    }).sort((a, b) => b.delta - a.delta).slice(0, 5);
    saida.push(painel('Séries que melhoraram', 'Primeira × última temporada avaliada',
      el('div', {}, linhas.map(({ o, delta, melhor }) => el('a', { class: 'rank', href: `#/obra/${o.id}`, style: 'grid-template-columns:1fr auto' },
        el('span', { class: 'pilha' }, el('b', {}, o.titulo), el('span', { class: 'mudo', style: 'font-size:13px' }, `Melhor: T${melhor.numero}`)),
        el('span', { style: 'font-family:var(--titulo);font-weight:800;font-size:20px' }, `${delta > 0 ? '+' : ''}${formatarNum(delta)}★`))))));
  }

  // Conquistas
  const conquistas = calcularConquistas(obras);
  saida.push(painel('Conquistas', `${conquistas.filter((c) => c.ok).length} de ${conquistas.length} destravadas`,
    el('div', { class: 'conquistas' }, conquistas.sort((a, b) => b.ok - a.ok).map((c) => el('div', { class: `conquista${c.ok ? ' ok' : ''}` }, el('b', {}, c.nome), el('small', {}, c.desc))))));

  return saida;
}
