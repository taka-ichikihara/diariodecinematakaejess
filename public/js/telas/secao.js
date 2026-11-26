// Seção (Filmes, Séries, Doramas, Animações ou Coleção inteira) com busca, filtros e ordenação.

import { carregarObras, porMelhores, mediaIndividual } from '../estado.js';
import { el, estrelas, media, formatarNum, normalizar, decada, rotuloDecada, TIPOS, ORDEM_TIPOS, QUEM, debounce } from '../util.js';
import { cartao } from '../componentes.js';

const ORDENS = {
  melhores: ['Maior nota do casal', porMelhores],
  media: ['Maior média Take + Jess', (a, b) => (mediaIndividual(b) ?? -1) - (mediaIndividual(a) ?? -1)],
  divergencia: ['Mais divergência', (a, b) => dif(b) - dif(a)],
  titulo: ['Título (A–Z)', (a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR')],
  novos: ['Lançamento mais novo', (a, b) => (b.ano ?? 0) - (a.ano ?? 0)],
  antigos: ['Lançamento mais antigo', (a, b) => (a.ano ?? 9999) - (b.ano ?? 9999)],
  recentes: ['Adicionados por último', (a, b) => (b.criado_em || '').localeCompare(a.criado_em || '')],
};
const dif = (o) => (o.notas.take && o.notas.jess ? Math.abs(o.notas.take - o.notas.jess) : -1);

export default async function secao(ctx) {
  const tipo = ctx.params[0];
  ctx.layout.aba = tipo === 'todos' ? 'colecao' : null;
  ctx.layout.ativo = tipo;
  ctx.titulo = tipo === 'todos' ? 'Coleção' : TIPOS[tipo];
  const todas = await carregarObras();
  const base = tipo === 'todos' ? todas : todas.filter((o) => o.tipo === tipo);

  const filtros = { q: ctx.consulta.get('q') || '', genero: '', plataforma: '', decada: '', quem: '', falta: '', ordem: 'melhores' };
  const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'));
  const generos = uniq(base.flatMap((o) => o.generos || []));
  const plataformas = uniq(base.map((o) => o.plataforma));
  const decadas = uniq(base.map((o) => decada(o.ano)));

  const busca = el('input', { class: 'entrada', type: 'search', placeholder: 'Buscar por título, diretor, ator…', 'aria-label': 'Buscar na seção', value: filtros.q });
  const sel = (rotulo, chave, opcoes) => el('label', { class: 'campo', style: 'flex:1 1 160px' }, el('span', { style: 'font-size:13px' }, rotulo),
    el('select', { class: 'entrada', style: 'padding:12px 36px 12px 14px;font-size:16px', onchange: (e) => { filtros[chave] = e.target.value; desenhar(); } }, opcoes.map(([v, t]) => el('option', { value: v }, t))));

  const grade = el('div', { class: 'grade' });
  const contagem = el('p', { class: 'mudo', style: 'margin:0' });

  function bate(o) {
    if (filtros.q) {
      const alvo = normalizar([o.titulo, o.titulo_original, ...(o.creditos?.direcao || []).map((p) => p.nome), ...(o.creditos?.autor || []).map((p) => p.nome), ...(o.creditos?.elenco || []).map((p) => p.nome), ...(o.tags || [])].join(' '));
      if (!normalizar(filtros.q).split(/\s+/).every((p) => alvo.includes(p))) return false;
    }
    if (filtros.genero && !(o.generos || []).includes(filtros.genero)) return false;
    if (filtros.plataforma && o.plataforma !== filtros.plataforma) return false;
    if (filtros.decada && decada(o.ano) !== filtros.decada) return false;
    if (filtros.quem && o.quem_escolheu !== filtros.quem) return false;
    if (filtros.falta === 'jess' && o.notas.jess) return false;
    if (filtros.falta === 'take' && o.notas.take) return false;
    if (filtros.falta === 'casal' && o.notas.casal) return false;
    return true;
  }

  function desenhar() {
    const lista = base.filter(bate).sort(ORDENS[filtros.ordem][1]);
    contagem.textContent = `${lista.length} de ${base.length}`;
    grade.replaceChildren(...(lista.length ? lista.map((o) => cartao(o)) : [el('p', { class: 'mudo', style: 'grid-column:1/-1' }, base.length ? 'Nada com esses filtros.' : 'Nada por aqui ainda.')]));
  }
  busca.addEventListener('input', debounce(() => { filtros.q = busca.value.trim(); desenhar(); }, 150));

  const mediaCasal = media(base.map((o) => o.notas.casal));
  const chips = el('nav', { class: 'chips rola', 'aria-label': 'Tipos' },
    el('a', { class: `chip${tipo === 'todos' ? ' on' : ''}`, href: '#/secao/todos' }, 'Tudo'),
    ORDEM_TIPOS.map((t) => el('a', { class: `chip${tipo === t ? ' on' : ''}`, href: `#/secao/${t}` }, TIPOS[t])));

  desenhar();
  return el('div', { class: 'pagina pilha g24', style: 'padding-top:8px' },
    el('div', { class: 'linha', style: 'justify-content:space-between;align-items:flex-end' },
      el('div', {},
        el('h1', { class: 'h1' }, tipo === 'todos' ? 'Coleção' : TIPOS[tipo]),
        el('p', { class: 'claro', style: 'margin:10px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, `${base.length} obra${base.length === 1 ? '' : 's'}`, mediaCasal ? ['· média do casal', estrelas(Math.round(mediaCasal * 2) / 2), `(${formatarNum(mediaCasal)})`] : null))),
    chips,
    busca,
    el('div', { class: 'linha', style: 'align-items:flex-end' },
      sel('Gênero', 'genero', [['', 'Todos'], ...generos.map((g) => [g, g])]),
      sel('Plataforma', 'plataforma', [['', 'Todas'], ...plataformas.map((p) => [p, p])]),
      sel('Década', 'decada', [['', 'Todas'], ...decadas.map((d) => [d, rotuloDecada(d)])]),
      sel('Quem escolheu', 'quem', [['', 'Qualquer um'], ...Object.entries(QUEM)]),
      sel('Nota', 'falta', [['', 'Todas'], ['jess', 'Falta a da Jess'], ['take', 'Falta a do Take'], ['casal', 'Falta a do casal']]),
      sel('Ordenar por', 'ordem', Object.entries(ORDENS).map(([k, [t]]) => [k, t]))),
    contagem,
    grade);
}
