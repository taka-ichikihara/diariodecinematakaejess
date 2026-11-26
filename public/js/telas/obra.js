// Detalhe da obra: ficha, notas (com nota rápida), temporadas, elenco e ações.

import { api } from '../api.js';
import { estado, carregarObras, guardarObra, tirarObra, outro, nomeDe } from '../estado.js';
import { el, svg, poster, estrelas, aviso, confirmar, ocupado, debounce, iniciais, icone, QUEM, PAISES } from '../util.js';
import { placar, seletorNota, seletorEstrelas, metaObra } from '../componentes.js';

const linkPessoa = (nome) => el('a', { href: `#/pessoa/${encodeURIComponent(nome)}` }, nome);

export default async function obraTela(ctx) {
  const id = ctx.params[0];
  const obras = await carregarObras();
  let o = obras.find((x) => x.id === id);
  if (!o) { o = await api.obra(id); guardarObra(o); }
  const eu = estado.eu?.id || null;
  const logado = Boolean(eu);
  ctx.titulo = o.titulo;
  ctx.layout.ativo = o.tipo;

  const raiz = el('div');
  const serie = ['serie', 'dorama'].includes(o.tipo);

  // ---------- Salvamento rápido ----------
  let pendente = {};
  const enviar = debounce(async () => {
    const corpo = pendente;
    pendente = {};
    try {
      o = await api.editarObra(o.id, corpo);
      guardarObra(o);
      placarBox.replaceChildren(placar(o));
      aviso('Salvo.');
    } catch (e) { aviso(e.message); }
  }, 900);
  const mudar = (parcial) => {
    const notasAntes = pendente.notas;
    pendente = { ...pendente, ...parcial };
    if (parcial.notas) pendente.notas = { ...(notasAntes || {}), ...parcial.notas };
    enviar();
  };

  const placarBox = el('div', {}, placar(o));

  // ---------- Temporadas ----------
  function blocoTemporadas() {
    const ts = (o.temporadas || []).filter((t) => t.notas.take || t.notas.jess || t.notas.casal);
    const todas = o.temporadas || [];
    if (!serie || !todas.length) return null;
    const grafico = ts.length >= 2 ? graficoTemporadas(todas) : null;
    return el('section', { class: 'pilha g12' },
      el('div', { class: 'linha', style: 'justify-content:space-between' },
        el('h2', { class: 'h3' }, 'Temporada a temporada'),
        logado ? el('a', { class: 'claro', href: `#/editar/${o.id}`, style: 'font-size:15px' }, 'Dar notas') : null),
      grafico,
      el('div', {}, todas.map((t) => el('div', { class: 'temporada' },
        el('span', { class: 'tn' }, `T${t.numero}`),
        el('span', { class: 'pilha g8' },
          barraMini('Jess', t.notas.jess, '#9a9a9a'),
          barraMini('Take', t.notas.take, '#fff'),
          t.episodios ? el('span', { class: 'mudo', style: 'font-size:12px' }, `${t.episodios} episódios`) : null),
        el('span', { style: 'font-size:18px' }, estrelas(t.notas.casal, { mostrarVazias: false }))))));
  }

  // ---------- Elenco ----------
  const elenco = o.creditos?.elenco || [];
  const caixaElenco = el('div', { class: 'elenco' });
  let tudo = false;
  const desenharElenco = () => caixaElenco.replaceChildren(...(tudo ? elenco : elenco.slice(0, 6)).map((p) => el('a', { class: 'pessoa-mini', href: `#/pessoa/${encodeURIComponent(p.nome)}` },
    p.foto ? el('img', { class: 'foto', src: p.foto, alt: '', loading: 'lazy' }) : el('span', { class: 'foto' }, iniciais(p.nome)),
    el('b', {}, p.nome),
    p.personagem ? el('span', { class: 'mudo', style: 'font-size:12px' }, p.personagem) : null)));
  desenharElenco();
  const verTodos = elenco.length > 6 ? el('button', { class: 'btn sec', type: 'button', onclick: (e) => { tudo = !tudo; desenharElenco(); e.target.textContent = tudo ? 'Ver menos' : `Ver todos (${elenco.length})`; } }, `Ver todos (${elenco.length})`) : null;

  // ---------- Comentários ----------
  const ordemPessoas = logado ? [eu, outro(eu)] : ['take', 'jess'];
  const caixas = Object.fromEntries(ordemPessoas.map((quem) => [quem, el('textarea', { class: 'entrada', rows: 2, placeholder: quem === eu ? 'Escreva o que achou…' : `O que ${quem === 'jess' ? 'a Jess' : 'o Take'} achou…`, 'aria-label': quem === eu ? 'Seu comentário' : `Comentário ${quem === 'jess' ? 'da Jess' : 'do Take'}`, value: o.comentarios?.[quem] || '' })]));
  const salvarComentario = el('button', { class: 'btn sec', type: 'button', onclick: (e) => ocupado(e.currentTarget, async () => {
    o = await api.editarObra(o.id, { comentarios: { take: caixas.take.value.trim() || null, jess: caixas.jess.value.trim() || null } });
    guardarObra(o);
    aviso('Comentários salvos.');
  }) }, 'Salvar comentários');

  // ---------- Créditos ----------
  const creditos = [];
  const autores = o.creditos?.autor || [];
  if (autores.length) {
    const funcoes = [...new Set(autores.map((a) => a.funcao).filter(Boolean))];
    creditos.push([funcoes.length === 1 ? funcoes[0] : 'Autor', autores.map((a, i) => [i ? ', ' : '', linkPessoa(a.nome)])]);
  }
  if (o.creditos?.direcao?.length) creditos.push([serie ? 'Direção (principais)' : 'Direção', o.creditos.direcao.map((a, i) => [i ? ', ' : '', linkPessoa(a.nome)])]);
  if (o.plataforma) creditos.push(['Onde assistiram', o.plataforma]);
  if (o.quem_escolheu) creditos.push(['Quem escolheu', QUEM[o.quem_escolheu]]);
  if (o.pais_origem?.length) creditos.push(['País', o.pais_origem.map((p) => PAISES[p] || p).join(', ')]);
  if (serie && o.status_serie) creditos.push(['Situação', o.status_serie === 'finalizada' ? 'Finalizada' : 'Em andamento']);

  const excluir = el('button', { class: 'btn sec', type: 'button', onclick: async (e) => {
    const b = e.currentTarget;
    if (!(await confirmar({ titulo: `Mover "${o.titulo}" para a lixeira?`, texto: 'Fica lá por 30 dias. Dá para restaurar em Conta → Lixeira.', sim: 'Mover para a lixeira' }))) return;
    ocupado(b, async () => { await api.moverParaLixeira(o.id); tirarObra(o.id); aviso('Movido para a lixeira.'); location.hash = '#/'; });
  } }, icone('lixo', 18), 'Mover para a lixeira');

  const fundo = o.fundo || o.poster;
  raiz.append(
    el('div', { class: 'capa-obra', style: fundo ? `background-image:url("${encodeURI(fundo)}")` : 'background:#111' }),
    el('div', { class: 'pagina pilha g32' },
      el('div', { class: 'cab-obra' },
        poster(o),
        el('div', { class: 'pilha g12', style: 'min-width:0' },
          el('span', { class: 'rot claro' }, metaObra(o)),
          el('h1', { style: 'font-weight:900;font-size:clamp(32px,6vw,80px);line-height:.95;letter-spacing:-.03em' }, o.titulo),
          o.titulo_original && o.titulo_original !== o.titulo ? el('span', { class: 'mudo' }, o.titulo_original) : null)),
      el('div', { class: 'chips' },
        o.plataforma ? el('span', { class: 'etq on' }, o.plataforma) : null,
        (o.generos || []).map((g) => el('span', { class: 'etq' }, g)),
        (o.subgeneros || []).map((g) => el('span', { class: 'etq' }, g)),
        (o.tags || []).map((t) => el('span', { class: 'etq', style: 'border-style:dashed' }, t))),

      placarBox,

      // Nota rápida (só para quem está logado)
      !logado ? null : el('details', { class: 'mais', open: !o.notas.take || !o.notas.jess },
        el('summary', {}, o.notas.take && o.notas.jess ? 'Mudar as notas' : 'Dar as notas'),
        el('div', { class: 'pilha g16', style: 'padding-bottom:8px' },
          [eu, outro(eu)].map((quem) => [
            el('span', { class: 'rot' }, quem === eu ? `Sua nota, ${nomeDe(quem)}` : `Nota ${quem === 'jess' ? 'da Jess' : 'do Take'}`),
            seletorNota(o.notas[quem], (v) => mudar({ notas: { [quem]: v } }), `Nota ${quem === 'jess' ? 'da Jess' : 'do Take'}`),
          ]),
          el('span', { class: 'rot' }, 'Nota do casal'),
          seletorEstrelas(o.notas.casal, (v) => mudar({ notas: { casal: v } }), { tamanho: 40 }))),

      o.frase_marcante ? el('section', { class: 'pilha g8' }, el('h2', { class: 'rot' }, 'Frase marcante'), el('p', { class: 'frase', style: 'margin:0' }, `“${o.frase_marcante}”`)) : null,
      o.sinopse ? el('section', { class: 'pilha g8' }, el('h2', { class: 'rot' }, 'Sinopse'), el('p', { style: 'margin:0;font-size:18px;line-height:1.6;color:#e6e6e6;max-width:820px' }, o.sinopse)) : null,

      blocoTemporadas(),

      creditos.length ? el('dl', { class: 'lista-dl' }, creditos.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v)))) : null,

      elenco.length ? el('section', { class: 'pilha g16' },
        el('div', { class: 'linha', style: 'justify-content:space-between' }, el('h2', { class: 'h3' }, o.tipo === 'animacao' ? 'Vozes' : 'Elenco'), verTodos),
        caixaElenco) : null,

      logado
        ? el('section', { class: 'pilha g12' },
          el('h2', { class: 'h3' }, 'Comentários'),
          ordemPessoas.map((quem) => el('label', { class: 'campo' }, el('span', {}, quem === eu ? `Seu comentário, ${nomeDe(quem)}` : `Comentário ${quem === 'jess' ? 'da Jess' : 'do Take'}`), caixas[quem])),
          el('div', {}, salvarComentario))
        : (o.comentarios?.take || o.comentarios?.jess)
          ? el('section', { class: 'pilha g12' },
            el('h2', { class: 'h3' }, 'Comentários'),
            ordemPessoas.filter((q) => o.comentarios?.[q]).map((q) => el('div', { class: 'painel' }, el('div', { class: 'rot' }, `${nomeDe(q)} comentou`), el('p', { style: 'margin:8px 0 0' }, o.comentarios[q]))))
          : null,

      logado ? el('div', { class: 'linha', style: 'border-top:1px solid var(--linha);padding:24px 0 8px' },
        el('a', { class: 'btn', href: `#/editar/${o.id}` }, icone('lapis', 18), 'Editar ficha e notas'),
        excluir) : null));

  // Botão voltar sobre a capa
  raiz.prepend(el('a', { class: 'btn-ico so-cel', href: '#/', 'aria-label': 'Voltar', style: 'position:absolute;top:12px;left:16px;z-index:6;background:#000', onclick: (e) => { if (history.length > 1) { e.preventDefault(); history.back(); } } }, icone('voltar', 20)));
  raiz.style.position = 'relative';
  return raiz;
}

function barraMini(nome, n, cor) {
  return el('span', { class: 'mini-barra' },
    el('span', { style: 'width:34px' }, nome),
    el('span', { class: 'tr' }, el('i', { style: `width:${(n || 0) * 10}%;background:${cor}` })),
    el('b', { style: 'color:#fff;width:22px;text-align:right' }, n ?? '–'));
}

function graficoTemporadas(temporadas) {
  const L = 600, A = 240, x0 = 40, x1 = 580, y0 = 20, y1 = 200;
  const valores = temporadas.flatMap((t) => [t.notas.take, t.notas.jess]).filter(Boolean);
  const min = Math.max(1, Math.min(...valores) - 1);
  const max = 10;
  const px = (i) => (temporadas.length === 1 ? (x0 + x1) / 2 : x0 + (i * (x1 - x0)) / (temporadas.length - 1));
  const py = (v) => y1 - ((v - min) / (max - min)) * (y1 - y0);
  const linha = (chave) => temporadas.map((t, i) => (t.notas[chave] ? `${px(i)},${py(t.notas[chave])}` : null)).filter(Boolean).join(' ');
  const grades = [];
  for (let v = Math.ceil(min); v <= max; v++) {
    grades.push(svg('line', { x1: x0, x2: x1, y1: py(v), y2: py(v), stroke: '#1f1f1f' }));
    grades.push(svg('text', { x: 8, y: py(v) + 4, fill: '#8c8c8c', 'font-size': 12 }, v));
  }
  const pontos = (chave, cor, vazado) => temporadas.map((t, i) => (t.notas[chave] ? svg('circle', { cx: px(i), cy: py(t.notas[chave]), r: 6, fill: vazado ? '#000' : cor, stroke: cor, 'stroke-width': 3 }) : null));
  return el('figure', { style: 'margin:0' },
    svg('svg', { viewBox: `0 0 ${L} ${A + 10}`, style: 'width:100%;height:auto;max-width:720px', role: 'img', 'aria-label': `Notas por temporada: ${temporadas.map((t) => `T${t.numero} Jess ${t.notas.jess ?? '–'} Take ${t.notas.take ?? '–'}`).join('; ')}` },
      grades,
      temporadas.map((t, i) => svg('text', { x: px(i), y: A, 'text-anchor': 'middle', fill: '#8c8c8c', 'font-size': 13 }, `T${t.numero}`)),
      svg('polyline', { points: linha('jess'), fill: 'none', stroke: '#9a9a9a', 'stroke-width': 3, 'stroke-dasharray': '8 6' }),
      svg('polyline', { points: linha('take'), fill: 'none', stroke: '#fff', 'stroke-width': 3 }),
      pontos('jess', '#9a9a9a', true), pontos('take', '#fff')),
    el('figcaption', { class: 'linha', style: 'gap:24px;font-size:14px;color:#b3b3b3' },
      el('span', { class: 'linha', style: 'gap:8px' }, el('span', { style: 'width:24px;height:3px;background:#fff' }), 'Take'),
      el('span', { class: 'linha', style: 'gap:8px' }, el('span', { style: 'width:24px;border-top:3px dashed #9a9a9a' }), 'Jess')));
}
