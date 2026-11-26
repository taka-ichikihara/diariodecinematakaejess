// Importação em massa: cola uma lista de nomes, confere o que o TMDB achou e salva tudo (sem notas).

import { api } from '../api.js';
import { carregarObras, guardarObra } from '../estado.js';
import { el, poster, aviso, ocupado, TIPO_UM } from '../util.js';

export default async function importar(ctx) {
  ctx.titulo = 'Importar lista';
  const obras = await carregarObras();
  const jaTem = new Set(obras.filter((o) => o.tmdb_id).map((o) => `${o.tmdb_tipo}:${o.tmdb_id}`));

  const texto = el('textarea', { class: 'entrada', rows: 8, placeholder: 'Um nome por linha. Ex.:\nInterestelar\nPousando no Amor\nA Viagem de Chihiro', 'aria-label': 'Lista de nomes' });
  const buscar = el('button', { class: 'btn grande', type: 'button' }, 'Buscar todos');
  const progresso = el('div', { class: 'progresso', hidden: true }, el('i', { style: 'width:0' }));
  const status = el('p', { class: 'mudo', style: 'margin:0', role: 'status' });
  const lista = el('div', { class: 'pilha' });
  const salvar = el('button', { class: 'btn grande cheio', type: 'button', hidden: true }, 'Salvar selecionados');
  let itens = [];

  const barra = (feito, total) => { progresso.hidden = false; progresso.firstChild.style.width = `${Math.round((feito / total) * 100)}%`; };

  function desenhar() {
    lista.replaceChildren(...itens.map((it) => {
      if (!it.opcoes.length) return el('div', { class: 'resultado' }, el('span', { style: 'flex:1' }, it.nome), el('span', { class: 'mudo', style: 'font-size:14px' }, 'Não encontrado'));
      const r = it.opcoes[it.escolha];
      const repetido = jaTem.has(`${r.tmdb_tipo}:${r.tmdb_id}`);
      const marcar = el('input', { type: 'checkbox', checked: it.marcado && !repetido, disabled: repetido, 'aria-label': `Importar ${r.titulo}`, style: 'width:24px;height:24px;accent-color:#fff;flex:0 0 auto', onchange: (e) => { it.marcado = e.target.checked; } });
      const trocar = it.opcoes.length > 1 ? el('select', { class: 'entrada', style: 'padding:8px 34px 8px 10px;font-size:14px;margin-top:4px', 'aria-label': `Outras opções para ${it.nome}`, value: String(it.escolha), onchange: (e) => { it.escolha = Number(e.target.value); desenhar(); } },
        it.opcoes.map((o, i) => el('option', { value: String(i) }, `${o.titulo} (${o.ano ?? '?'}) · ${TIPO_UM[o.tipo_sugerido]}`))) : null;
      return el('div', { class: 'resultado', style: 'align-items:flex-start' },
        marcar, poster({ titulo: r.titulo, poster: r.poster }),
        el('div', { class: 'pilha', style: 'flex:1;min-width:0;gap:2px' },
          el('span', { style: 'font-weight:600' }, r.titulo),
          el('span', { class: 'claro', style: 'font-size:14px' }, `${r.ano ?? ''} · ${TIPO_UM[r.tipo_sugerido]}${repetido ? ' · já está no diário' : ''}`),
          el('span', { class: 'mudo', style: 'font-size:13px' }, `Você digitou: ${it.nome}`), trocar));
    }));
    salvar.hidden = !itens.some((it) => it.opcoes.length);
  }

  buscar.addEventListener('click', () => ocupado(buscar, async () => {
    const nomes = [...new Set(texto.value.split('\n').map((x) => x.trim()).filter(Boolean))].slice(0, 100);
    if (!nomes.length) { aviso('Cole pelo menos um nome.'); return; }
    itens = [];
    for (const [i, nome] of nomes.entries()) {
      status.textContent = `Buscando ${i + 1} de ${nomes.length}: ${nome}`;
      barra(i, nomes.length);
      let opcoes = [];
      try { opcoes = (await api.buscarTmdb(nome)).slice(0, 6); } catch { /* fica sem opção */ }
      itens.push({ nome, opcoes, escolha: 0, marcado: true });
      desenhar();
    }
    barra(1, 1);
    status.textContent = `${itens.filter((x) => x.opcoes.length).length} de ${nomes.length} encontrados. Confira e salve.`;
  }));

  salvar.addEventListener('click', () => ocupado(salvar, async () => {
    const fila = itens.filter((it) => it.marcado && it.opcoes.length && !jaTem.has(`${it.opcoes[it.escolha].tmdb_tipo}:${it.opcoes[it.escolha].tmdb_id}`));
    if (!fila.length) { aviso('Nada selecionado.'); return; }
    let ok = 0;
    for (const [i, it] of fila.entries()) {
      const r = it.opcoes[it.escolha];
      status.textContent = `Salvando ${i + 1} de ${fila.length}: ${r.titulo}`;
      barra(i, fila.length);
      try {
        const ficha = await api.fichaTmdb(r.tmdb_tipo, r.tmdb_id);
        const { tagline, ...dados } = ficha;
        const obra = await api.criarObra(dados);
        guardarObra(obra);
        jaTem.add(`${r.tmdb_tipo}:${r.tmdb_id}`);
        ok++;
      } catch (e) {
        if (e.status !== 409) aviso(`${r.titulo}: ${e.message}`);
      }
    }
    barra(1, 1);
    status.textContent = `${ok} obra(s) salvas. Elas aparecem em "Falta nota" no início.`;
    desenhar();
    aviso(`${ok} obra(s) importadas.`);
  }));

  return el('div', { class: 'estreita pilha g24', style: 'padding-top:8px' },
    el('div', { class: 'pilha g8' },
      el('a', { class: 'btn-ico', href: '#/adicionar', 'aria-label': 'Voltar' }, '←'),
      el('h1', { class: 'h1', style: 'font-size:clamp(34px,6vw,52px)' }, 'Importar uma lista'),
      el('p', { class: 'claro', style: 'margin:0' }, 'Cole os nomes, um por linha. O sistema acha cada um no TMDB, você confere e salva tudo de uma vez. As notas vocês dão depois, com calma.')),
    texto, el('div', { class: 'linha' }, buscar), progresso, status, lista,
    el('div', { class: 'fixo-baixo' }, salvar));
}
