// Conquistas destravadas conforme o diário cresce.

import { decada } from './util.js';

const contar = (lista, chave) => {
  const m = new Map();
  for (const o of lista) for (const k of [].concat(chave(o) || [])) m.set(k, (m.get(k) || 0) + 1);
  return m;
};
const maior = (m) => Math.max(0, ...m.values());

export function calcularConquistas(obras) {
  const porDiretor = contar(obras, (o) => (o.creditos?.direcao || []).map((d) => d.nome));
  const iguais = obras.filter((o) => o.notas.take && o.notas.jess && o.notas.take === o.notas.jess).length;
  const decadas = new Set(obras.map((o) => decada(o.ano)).filter(Boolean)).size;
  const paises = new Set(obras.flatMap((o) => o.pais_origem || [])).size;
  const terror = obras.filter((o) => (o.generos || []).includes('Terror')).length;
  const doramas = obras.filter((o) => o.tipo === 'dorama').length;
  const animacoes = obras.filter((o) => o.tipo === 'animacao').length;
  const cinco = obras.filter((o) => o.notas.casal === 5).length;
  const ruins = obras.filter((o) => o.notas.casal && o.notas.casal <= 2).length;
  const temporadas = obras.reduce((a, o) => a + (o.temporadas || []).filter((t) => t.notas.casal || t.notas.take || t.notas.jess).length, 0);

  const c = (nome, atual, meta, desc) => ({ nome, ok: atual >= meta, desc: atual >= meta ? desc : `${desc} · faltam ${meta - atual}` });
  return [
    c('Primeira sessão', obras.length, 1, '1ª obra no diário'),
    c('Cinéfilos', obras.length, 50, '50 obras'),
    c('100 obras', obras.length, 100, '100 obras no diário'),
    c('Maratona de diretor', maior(porDiretor), 5, '5 do mesmo diretor'),
    c('Coração K-drama', doramas, 10, '10 doramas'),
    c('Alma de criança', animacoes, 10, '10 animações'),
    c('Sem medo', terror, 20, '20 de terror'),
    c('Sintonia perfeita', iguais, 10, '10 notas iguais'),
    c('Viagem no tempo', decadas, 6, 'Obras de 6 décadas'),
    c('Volta ao mundo', paises, 8, 'Obras de 8 países'),
    c('Obras-primas', cinco, 10, '10 com 5 estrelas'),
    c('Críticos exigentes', ruins, 5, '5 com até 2 estrelas'),
    c('Temporada a temporada', temporadas, 20, '20 temporadas avaliadas'),
  ];
}
