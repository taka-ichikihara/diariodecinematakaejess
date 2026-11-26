// Estado em memória: conta logada e lista de obras (carregada uma vez e atualizada a cada edição).

import { api, sessao } from './api.js';

export const estado = { eu: null, obras: null };

export async function garantirEu() {
  if (!sessao.token) return null;
  if (!estado.eu) estado.eu = await api.eu();
  return estado.eu;
}

export async function carregarObras(forcar = false) {
  if (!estado.obras || forcar) estado.obras = await api.obras();
  return estado.obras;
}

export function guardarObra(obra) {
  if (!estado.obras) return;
  const i = estado.obras.findIndex((o) => o.id === obra.id);
  if (obra.excluido_em) { if (i > -1) estado.obras.splice(i, 1); return; }
  if (i > -1) estado.obras[i] = obra; else estado.obras.push(obra);
}

export function tirarObra(id) {
  if (estado.obras) estado.obras = estado.obras.filter((o) => o.id !== id);
}

export function sair() {
  sessao.sair();
  estado.eu = null;
  estado.obras = null;
}

/** Id da outra pessoa do casal. */
export const outro = (id) => (id === 'take' ? 'jess' : 'take');
export const nomeDe = (id) => ({ take: 'Take', jess: 'Jess' }[id] || id);

/** Média individual (Take e Jess) de uma obra. */
export const mediaIndividual = (o) => {
  const v = [o.notas.take, o.notas.jess].filter((x) => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Ordenação "melhores": nota do casal, depois média individual. */
export const porMelhores = (a, b) => (b.notas.casal ?? -1) - (a.notas.casal ?? -1) || (mediaIndividual(b) ?? -1) - (mediaIndividual(a) ?? -1);
