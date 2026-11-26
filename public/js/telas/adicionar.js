// Passo 1 do cadastro: buscar no TMDB.

import { api } from '../api.js';
import { carregarObras } from '../estado.js';
import { el, poster, debounce, TIPO_UM, icone } from '../util.js';

export default async function adicionar(ctx) {
  ctx.titulo = 'Adicionar';
  ctx.layout.aba = null;
  const obras = await carregarObras();
  const jaTem = new Map(obras.filter((o) => o.tmdb_id).map((o) => [`${o.tmdb_tipo}:${o.tmdb_id}`, o]));

  const busca = el('input', { class: 'entrada', type: 'search', placeholder: 'Nome do filme, série, dorama…', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Buscar obra', style: 'font-size:20px;padding:16px 18px;border-color:#fff' });
  const lista = el('div', { 'aria-live': 'polite' });
  const estadoBusca = el('p', { class: 'mudo', style: 'margin:0' });
  let ultima = '';

  const buscar = debounce(async () => {
    const q = busca.value.trim();
    if (q === ultima) return;
    ultima = q;
    if (q.length < 2) { lista.replaceChildren(); estadoBusca.textContent = ''; return; }
    estadoBusca.textContent = 'Buscando…';
    try {
      const resultados = await api.buscarTmdb(q);
      if (q !== ultima) return;
      estadoBusca.textContent = resultados.length ? '' : 'Nada encontrado. Tente outro nome ou cadastre manualmente.';
      lista.replaceChildren(...resultados.map((r) => {
        const existente = jaTem.get(`${r.tmdb_tipo}:${r.tmdb_id}`);
        return el('a', { class: 'resultado', href: existente ? `#/obra/${existente.id}` : `#/adicionar/${r.tmdb_tipo}/${r.tmdb_id}` },
          poster({ titulo: r.titulo, poster: r.poster }),
          el('span', { class: 'pilha', style: 'flex:1;min-width:0;gap:4px' },
            el('span', { style: 'font-size:18px;font-weight:600;line-height:1.25' }, r.titulo),
            el('span', { class: 'claro', style: 'font-size:14px' }, [r.ano, r.titulo_original && r.titulo_original !== r.titulo ? r.titulo_original : null].filter(Boolean).join(' · ')),
            existente ? el('span', { style: 'font-size:13px;font-weight:700' }, '✓ Já está no diário') : null),
          el('span', { class: 'tag-tipo' }, TIPO_UM[r.tipo_sugerido].toUpperCase()));
      }));
    } catch (e) {
      estadoBusca.textContent = e.message;
    }
  }, 350);
  busca.addEventListener('input', buscar);
  setTimeout(() => busca.focus(), 50);

  return el('div', { class: 'estreita pilha g24', style: 'padding-top:8px' },
    el('div', { class: 'pilha g8' },
      el('span', { class: 'rot' }, 'Passo 1 de 2'),
      el('h1', { class: 'h1', style: 'font-size:clamp(36px,6vw,56px)' }, 'O que vocês assistiram?')),
    el('label', { style: 'position:relative;display:block' }, busca),
    estadoBusca, lista,
    el('div', { class: 'linha' },
      el('a', { class: 'btn sec', href: '#/adicionar/manual' }, icone('lapis', 18), 'Cadastrar manualmente'),
      el('a', { class: 'btn sec', href: '#/importar' }, 'Importar uma lista')));
}
