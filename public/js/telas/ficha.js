// Passo 2 do cadastro e edição: ficha + notas. Serve para obra nova (TMDB ou manual) e para editar.

import { api } from '../api.js';
import { estado, carregarObras, guardarObra, outro, nomeDe } from '../estado.js';
import { el, poster, aviso, ocupado, PLATAFORMAS, TAGS, QUEM } from '../util.js';
import { seletorNota, seletorEstrelas, segmentado, metaObra } from '../componentes.js';

const lista = (t) => String(t || '').split(',').map((x) => x.trim()).filter(Boolean);

export default async function ficha(ctx) {
  const eu = estado.eu.id;
  const editando = ctx.caminho.startsWith('editar');
  const manual = ctx.caminho === 'adicionar/manual';
  ctx.titulo = editando ? 'Editar' : 'Adicionar';

  // ---------- Carrega a base ----------
  let base;
  if (editando) {
    const obras = await carregarObras();
    base = structuredClone(obras.find((o) => o.id === ctx.params[0]) || await api.obra(ctx.params[0]));
  } else if (manual) {
    base = { tipo: 'filme', titulo: '', generos: [], subgeneros: [], creditos: { autor: [], direcao: [], elenco: [], baseado_em_livro: false }, notas: {}, comentarios: {}, temporadas: [], tags: [], plataformas_sugeridas: [] };
  } else {
    base = await api.fichaTmdb(ctx.params[0], ctx.params[1]);
    base.notas = {}; base.comentarios = {}; base.tags = [];
  }
  if (!ctx.atual()) return el('div');

  const f = {
    ...base,
    nTake: base.notas?.take ?? null,
    nJess: base.notas?.jess ?? null,
    casal: base.notas?.casal ?? null,
    comTake: base.comentarios?.take ?? '',
    comJess: base.comentarios?.jess ?? '',
    tags: [...(base.tags || [])],
    temporadas: (base.temporadas || []).map((t) => ({
      numero: t.numero, nome: t.nome ?? null, episodios: t.episodios ?? null,
      take: t.notas?.take ?? null, jess: t.notas?.jess ?? null, casal: t.notas?.casal ?? null,
    })),
  };

  // ---------- Partes do formulário ----------
  const blocoTemporadas = el('div', { class: 'pilha' });
  const secaoTemporadas = el('section', { class: 'pilha g12' },
    el('h2', { class: 'h3' }, 'Notas por temporada'),
    el('p', { class: 'mudo', style: 'margin:0;font-size:15px' }, 'Opcional. A nota da série inteira fica lá em cima.'),
    blocoTemporadas,
    el('button', { type: 'button', class: 'btn sec', onclick: () => { f.temporadas.push({ numero: (f.temporadas.at(-1)?.numero || 0) + 1, take: null, jess: null, casal: null }); desenharTemporadas(); } }, '+ Temporada'));

  const opcoesNota = [['', '–'], ...Array.from({ length: 10 }, (_, i) => [String(i + 1), String(i + 1)])];
  const opcoesCasal = [['', '–'], ...Array.from({ length: 10 }, (_, i) => { const v = (i + 1) / 2; return [String(v), `${String(v).replace('.', ',')} ★`]; })];
  const select = (opcoes, valor, rotulo, aoMudar) => el('select', { class: 'entrada', 'aria-label': rotulo, style: 'padding:10px 34px 10px 12px;font-size:16px', value: valor === null ? '' : String(valor), onchange: (e) => aoMudar(e.target.value === '' ? null : Number(e.target.value)) },
    opcoes.map(([v, t]) => el('option', { value: v }, t)));

  function desenharTemporadas() {
    const ordem = [eu, outro(eu)];
    blocoTemporadas.replaceChildren(...f.temporadas.map((t) => el('div', { class: 'temporada', style: 'grid-template-columns:44px repeat(3,minmax(0,1fr));gap:8px' },
      el('span', { class: 'tn' }, `T${t.numero}`),
      ordem.map((quem) => el('label', { class: 'campo' }, el('span', { style: 'font-size:13px' }, nomeDe(quem)), select(opcoesNota, t[quem], `Nota ${quem === 'jess' ? 'da Jess' : 'do Take'} na temporada ${t.numero}`, (v) => { t[quem] = v; }))),
      el('label', { class: 'campo' }, el('span', { style: 'font-size:13px' }, 'Casal'), select(opcoesCasal, t.casal, `Nota do casal na temporada ${t.numero}`, (v) => { t.casal = v; })))));
  }
  desenharTemporadas();
  const mostrarTemporadas = () => { secaoTemporadas.hidden = !['serie', 'dorama'].includes(f.tipo); };

  // Plataformas: sugeridas pelo TMDB primeiro
  const opcoesPlat = [...new Set([...(f.plataformas_sugeridas || []), ...(f.plataforma ? [f.plataforma] : []), ...PLATAFORMAS])];
  const outraPlat = el('input', { class: 'entrada', placeholder: 'Outra plataforma', 'aria-label': 'Outra plataforma', style: 'max-width:280px' });
  const chipsPlat = el('div', { class: 'chips' });
  const desenharPlat = () => chipsPlat.replaceChildren(...opcoesPlat.map((p) => el('button', { type: 'button', class: `chip${f.plataforma === p ? ' on' : ''}`, 'aria-pressed': String(f.plataforma === p), onclick: () => { f.plataforma = f.plataforma === p ? null : p; desenharPlat(); } }, p)));
  desenharPlat();
  outraPlat.addEventListener('change', () => { const v = outraPlat.value.trim(); if (v) { if (!opcoesPlat.includes(v)) opcoesPlat.push(v); f.plataforma = v; outraPlat.value = ''; desenharPlat(); } });

  // Tags
  const opcoesTags = [...new Set([...TAGS, ...f.tags])];
  const chipsTags = el('div', { class: 'chips' });
  const desenharTags = () => chipsTags.replaceChildren(...opcoesTags.map((t) => el('button', { type: 'button', class: `chip${f.tags.includes(t) ? ' on' : ''}`, 'aria-pressed': String(f.tags.includes(t)), onclick: () => { f.tags = f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t]; desenharTags(); } }, t)));
  desenharTags();
  const novaTag = el('input', { class: 'entrada', placeholder: 'Nova tag', 'aria-label': 'Nova tag', style: 'max-width:280px' });
  novaTag.addEventListener('change', () => { const v = novaTag.value.trim(); if (v && !opcoesTags.includes(v)) { opcoesTags.push(v); f.tags.push(v); } novaTag.value = ''; desenharTags(); });

  // Campos de texto
  const frase = el('textarea', { class: 'entrada', rows: 3, placeholder: 'A frase que mais marcou vocês…', 'aria-label': 'Frase marcante', style: 'font-size:19px', value: f.frase_marcante || '' });
  const caixaComentario = (quem) => el('textarea', { class: 'entrada', rows: 2, placeholder: quem === eu ? 'Uma frase sobre o que você achou' : `O que ${quem === 'jess' ? 'a Jess' : 'o Take'} achou (opcional)`, 'aria-label': quem === eu ? 'Seu comentário' : `Comentário ${quem === 'jess' ? 'da Jess' : 'do Take'}`, value: (quem === 'take' ? f.comTake : f.comJess) || '' });
  const comentarios = { [eu]: caixaComentario(eu), [outro(eu)]: caixaComentario(outro(eu)) };
  const campoTexto = (rotulo, valor, props = {}) => {
    const i = el(props.rows ? 'textarea' : 'input', { class: 'entrada', value: valor ?? '', ...props });
    return [el('label', { class: 'campo' }, el('span', {}, rotulo), i), i];
  };
  const [lTitulo, iTitulo] = campoTexto('Título', f.titulo, { required: true });
  const [lOriginal, iOriginal] = campoTexto('Título original', f.titulo_original);
  const [lAno, iAno] = campoTexto('Ano', f.ano, { inputmode: 'numeric', maxlength: 4 });
  const [lSinopse, iSinopse] = campoTexto('Sinopse', f.sinopse, { rows: 4 });
  const [lGeneros, iGeneros] = campoTexto('Gêneros (separados por vírgula)', (f.generos || []).join(', '));
  const [lSub, iSub] = campoTexto('Subgêneros (ex.: Espacial, Slasher)', (f.subgeneros || []).join(', '));
  const [lDirecao, iDirecao] = campoTexto('Direção', (f.creditos?.direcao || []).map((p) => p.nome).join(', '));
  const [lAutor, iAutor] = campoTexto('Autor / roteiro / criação', (f.creditos?.autor || []).map((p) => p.nome).join(', '));
  const livro = el('input', { type: 'checkbox', checked: Boolean(f.creditos?.baseado_em_livro), style: 'width:22px;height:22px;accent-color:#fff' });
  const [lPoster, iPoster] = campoTexto('Link do pôster', f.poster, { type: 'url' });
  const [lFundo, iFundo] = campoTexto('Link da imagem de fundo', f.fundo, { type: 'url' });
  if (manual) setTimeout(() => iTitulo.focus(), 50);

  // ---------- Salvar ----------
  const salvar = el('button', { class: 'btn grande cheio', type: 'submit' }, editando ? 'Salvar alterações' : 'Salvar no diário');

  function montar() {
    const autoresAntes = new Map((f.creditos?.autor || []).map((p) => [p.nome, p]));
    const funcaoPadrao = livro.checked ? 'Autor do livro' : (['serie', 'dorama'].includes(f.tipo) ? 'Criação' : 'Roteiro');
    const titulo = iTitulo.value.trim();
    if (!titulo) throw new Error('O título é obrigatório.');
    const ano = iAno.value.trim() ? Number(iAno.value) : null;
    if (ano !== null && (!Number.isInteger(ano) || ano < 1870 || ano > 2100)) throw new Error('Ano inválido.');
    return {
      tipo: f.tipo,
      titulo,
      titulo_original: iOriginal.value.trim() || null,
      ano,
      sinopse: iSinopse.value.trim() || null,
      frase_marcante: frase.value.trim() || null,
      generos: lista(iGeneros.value),
      subgeneros: lista(iSub.value),
      plataforma: f.plataforma || null,
      quem_escolheu: f.quem_escolheu || null,
      tags: f.tags,
      poster: iPoster.value.trim() || null,
      fundo: iFundo.value.trim() || null,
      tmdb_id: f.tmdb_id ?? null,
      tmdb_tipo: f.tmdb_tipo ?? null,
      duracao_min: f.duracao_min ?? null,
      temporadas_total: f.temporadas_total ?? null,
      episodios_total: f.episodios_total ?? null,
      status_serie: f.status_serie ?? null,
      pais_origem: f.pais_origem || [],
      idioma_original: f.idioma_original ?? null,
      plataformas_sugeridas: f.plataformas_sugeridas || [],
      creditos: {
        autor: lista(iAutor.value).map((nome) => {
          const antes = autoresAntes.get(nome);
          return { nome, funcao: livro.checked ? (antes?.funcao?.startsWith('Autor') ? antes.funcao : 'Autor do livro') : (antes && !antes.funcao?.startsWith('Autor') ? antes.funcao : funcaoPadrao), ...(antes?.tmdb_id ? { tmdb_id: antes.tmdb_id } : {}) };
        }),
        baseado_em_livro: livro.checked,
        direcao: lista(iDirecao.value).map((nome) => ({ nome, ...((f.creditos?.direcao || []).find((p) => p.nome === nome)?.tmdb_id ? { tmdb_id: f.creditos.direcao.find((p) => p.nome === nome).tmdb_id } : {}) })),
        elenco: f.creditos?.elenco || [],
      },
      notas: { take: f.nTake, jess: f.nJess, casal: f.casal },
      comentarios: { take: comentarios.take.value.trim() || null, jess: comentarios.jess.value.trim() || null },
      temporadas: ['serie', 'dorama'].includes(f.tipo)
        ? f.temporadas.map((t) => ({ numero: t.numero, nome: t.nome, episodios: t.episodios, notas: { take: t.take, jess: t.jess, casal: t.casal } }))
        : [],
    };
  }

  const form = el('form', { class: 'estreita pilha g32', style: 'padding-top:8px', onsubmit: (e) => {
    e.preventDefault();
    ocupado(salvar, async () => {
      let dados;
      try { dados = montar(); } catch (erro) { aviso(erro.message); return; }
      try {
        const obra = editando ? await api.editarObra(base.id, dados) : await api.criarObra(dados);
        guardarObra(obra);
        aviso(editando ? 'Alterações salvas.' : `"${obra.titulo}" entrou no diário.`);
        location.hash = `#/obra/${obra.id}`;
      } catch (erro) {
        if (erro.status === 409 && erro.dados?.id) { aviso(erro.message); location.hash = `#/obra/${erro.dados.id}`; return; }
        throw erro;
      }
    });
  } },
    // Cabeçalho
    el('div', { class: 'pilha g16' },
      el('div', { class: 'linha', style: 'justify-content:space-between' },
        el('a', { class: 'btn-ico', href: editando ? `#/obra/${base.id}` : '#/adicionar', 'aria-label': 'Voltar' }, '←'),
        el('span', { class: 'rot' }, editando ? 'Editar' : 'Passo 2 de 2')),
      manual ? el('h1', { class: 'h1', style: 'font-size:clamp(34px,6vw,52px)' }, 'Cadastro manual') :
        el('div', { style: 'display:flex;gap:16px;align-items:flex-end' },
          el('div', { style: 'flex:0 0 96px' }, poster(f)),
          el('div', { class: 'pilha g8', style: 'min-width:0' },
            el('span', { class: 'rot' }, metaObra(f)),
            el('h1', { style: 'font-weight:900;font-size:clamp(28px,5vw,44px);line-height:1;letter-spacing:-.03em' }, f.titulo),
            !editando ? el('span', { class: 'mudo', style: 'font-size:14px' }, 'Ficha preenchida pelo TMDB. Dá para ajustar em "Ficha completa".') : null))),

    manual ? el('div', { class: 'pilha g16' }, lTitulo, lAno) : null,

    el('section', { class: 'pilha g12' },
      el('h2', { class: 'h3' }, 'Tipo'),
      segmentado([['filme', 'Filme'], ['serie', 'Série'], ['dorama', 'Dorama'], ['animacao', 'Animação']], f.tipo, (v) => { f.tipo = v || f.tipo; mostrarTemporadas(); }, 'Tipo')),

    [eu, outro(eu)].map((quem) => el('section', { class: 'pilha g12' },
      el('div', { class: 'linha', style: 'justify-content:space-between' },
        el('h2', { class: 'h3' }, quem === eu ? `Sua nota, ${nomeDe(quem)}` : `Nota ${quem === 'jess' ? 'da Jess' : 'do Take'}`),
        quem !== eu ? el('span', { class: 'mudo', style: 'font-size:14px' }, 'Pode deixar em branco') : null),
      seletorNota(quem === 'take' ? f.nTake : f.nJess, (v) => { if (quem === 'take') f.nTake = v; else f.nJess = v; }, `Nota ${quem === 'jess' ? 'da Jess' : 'do Take'}`))),

    el('section', { class: 'pilha g8' },
      el('h2', { class: 'h3' }, 'Nota do casal'),
      el('p', { class: 'mudo', style: 'margin:0;font-size:15px' }, 'Decidam juntos. Toque de novo na mesma estrela para meia; mais uma vez, limpa.'),
      seletorEstrelas(f.casal, (v) => { f.casal = v; })),

    el('label', { class: 'pilha g12' }, el('h2', { class: 'h3' }, 'Frase marcante'), frase),

    el('section', { class: 'pilha g12' }, el('h2', { class: 'h3' }, 'Onde assistiram'), chipsPlat, outraPlat),

    el('section', { class: 'pilha g12' }, el('h2', { class: 'h3' }, 'Quem escolheu'),
      segmentado(Object.entries(QUEM), f.quem_escolheu, (v) => { f.quem_escolheu = v; }, 'Quem escolheu')),

    secaoTemporadas,

    el('section', { class: 'pilha g12' }, el('h2', { class: 'h3' }, 'Tags'), chipsTags, novaTag),

    [eu, outro(eu)].map((quem) => el('label', { class: 'pilha g12' },
      el('h2', { class: 'h3' }, quem === eu ? `Seu comentário, ${nomeDe(quem)}` : `Comentário ${quem === 'jess' ? 'da Jess' : 'do Take'}`),
      comentarios[quem])),

    el('details', { class: 'mais', open: manual },
      el('summary', {}, 'Ficha completa'),
      el('div', { class: 'pilha g16', style: 'padding-bottom:8px' },
        manual ? null : lTitulo, lOriginal, manual ? null : lAno, lSinopse, lGeneros, lSub, lDirecao, lAutor,
        el('label', { class: 'linha', style: 'gap:10px' }, livro, 'Baseado em livro ou HQ'),
        lPoster, lFundo)),

    el('div', { class: 'fixo-baixo' }, salvar));

  mostrarTemporadas();
  return form;
}
