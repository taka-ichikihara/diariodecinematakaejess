// Peças reutilizadas: cartão de obra, fileira, seletores de nota, placar.

import { el, poster, estrelas, estrela, TIPO_UM, PAISES } from './util.js';
import { estado, outro, nomeDe } from './estado.js';

/** Cartão com pôster + título + estrelas do casal + J/T. */
export function cartao(obra, { selo, linha } = {}) {
  const pais = obra.tipo === 'dorama' ? PAISES[obra.pais_origem?.[0]] : null;
  return el('a', { class: 'card', href: `#/obra/${obra.id}` },
    poster(obra, { selo: selo ?? pais ?? null }),
    el('span', { class: 't' }, obra.titulo),
    el('span', { class: 's' }, linha ?? [estrelas(obra.notas.casal, { mostrarVazias: false }), `  J ${obra.notas.jess ?? '–'} · T ${obra.notas.take ?? '–'}`]));
}

export function fileira(titulo, obras, { sub, verTudo, opcoes } = {}) {
  if (!obras.length) return null;
  return el('section', { class: 'fileira' },
    el('div', { class: 'fileira-topo' },
      el('div', { class: 'linha', style: 'gap:6px 14px' }, el('h2', { class: 'h2' }, titulo), sub ? el('span', { class: 'mudo', style: 'font-size:15px' }, sub) : null),
      verTudo ? el('a', { href: verTudo, class: 'claro', style: 'font-size:15px;text-decoration:none;white-space:nowrap' }, 'Ver tudo') : null),
    el('div', { class: 'trilho' }, obras.map((o) => cartao(o, opcoes?.(o) || {}))));
}

/** Botões de 1 a 10. Tocar de novo na nota marcada limpa. */
export function seletorNota(valor, aoMudar, rotulo = 'Nota de 1 a 10') {
  let atual = valor ?? null;
  const caixa = el('div', { class: 'notas10', role: 'group', 'aria-label': rotulo });
  const desenhar = () => caixa.replaceChildren(...Array.from({ length: 10 }, (_, i) => {
    const n = i + 1;
    return el('button', { type: 'button', class: atual === n ? 'on' : '', 'aria-pressed': String(atual === n), onclick: () => { atual = atual === n ? null : n; desenhar(); aoMudar(atual); } }, String(n));
  }));
  desenhar();
  return caixa;
}

/** Estrelas de 0,5 a 5: tocar numa estrela marca cheia; tocar de novo, meia; de novo, limpa. */
export function seletorEstrelas(valor, aoMudar, { tamanho = 48 } = {}) {
  let atual = valor ?? null;
  const caixa = el('div', { class: 'estrelas-in', role: 'group', 'aria-label': 'Nota do casal, de meia a 5 estrelas' });
  const texto = el('span', { class: 'mudo', style: 'margin-left:8px;font-size:15px;min-width:36px' });
  const desenhar = () => {
    const botoes = Array.from({ length: 5 }, (_, i) => {
      const n = i + 1;
      const tipo = atual >= n ? 'cheia' : atual >= n - 0.5 ? 'meia' : 'vazia';
      const s = estrela(tipo);
      s.style.width = `${tamanho}px`; s.style.height = `${tamanho}px`;
      return el('button', { type: 'button', style: `color:#fff;width:${tamanho + 8}px;height:${tamanho + 12}px`, 'aria-label': `${n} estrela${n > 1 ? 's' : ''}`, onclick: () => {
        if (atual === n) atual = n - 0.5;
        else if (atual === n - 0.5) atual = null;
        else atual = n;
        if (atual === 0) atual = null;
        desenhar(); aoMudar(atual);
      } }, s);
    });
    texto.textContent = atual ? String(atual).replace('.', ',') : '';
    caixa.replaceChildren(...botoes, texto);
  };
  desenhar();
  return caixa;
}

/** Botões de opção única (tipo, quem escolheu…). */
export function segmentado(opcoes, valor, aoMudar, rotulo) {
  let atual = valor;
  const caixa = el('div', { class: 'seg', role: 'group', 'aria-label': rotulo });
  const desenhar = () => caixa.replaceChildren(...opcoes.map(([v, t]) => el('button', { type: 'button', class: atual === v ? 'on' : '', 'aria-pressed': String(atual === v), onclick: () => { atual = atual === v ? null : v; desenhar(); aoMudar(atual); } }, t)));
  desenhar();
  return caixa;
}

/** Placar: Jess, Take e Casal. */
export function placar(obra, notas = obra.notas) {
  const caixa = (id) => el('div', { class: 'caixa' },
    el('div', { class: 'rot' }, nomeDe(id)),
    el('div', { class: 'n' }, notas[id] ?? '–', notas[id] ? el('small', {}, '/10') : null));
  return el('section', { class: 'placar', 'aria-label': 'Notas' },
    caixa('jess'), caixa('take'),
    el('div', { class: 'caixa casal' }, el('div', { class: 'rot' }, 'Nota do casal'), el('div', { style: 'font-size:34px;line-height:1.3' }, estrelas(notas.casal))));
}

/** Linha "Falta a nota de…" para o usuário logado. */
export function faltaNota(obra) {
  const eu = estado.eu?.id;
  if (!eu) return null;
  if (obra.notas[eu] === null || obra.notas[eu] === undefined) return 'Falta a sua nota';
  if (obra.notas[outro(eu)] === null || obra.notas[outro(eu)] === undefined) return `Falta a nota ${outro(eu) === 'jess' ? 'da Jess' : 'do Take'}`;
  return null;
}

export const metaObra = (o) => [
  TIPO_UM[o.tipo],
  o.ano,
  o.tipo === 'filme' || o.tipo === 'animacao'
    ? (o.duracao_min ? `${Math.floor(o.duracao_min / 60)}h${String(o.duracao_min % 60).padStart(2, '0')}` : null)
    : (o.temporadas_total ? `${o.temporadas_total} temporada${o.temporadas_total > 1 ? 's' : ''}` : null),
  o.tipo === 'dorama' ? PAISES[o.pais_origem?.[0]] : null,
].filter(Boolean).join(' · ');
