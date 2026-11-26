// Cofre de configurações editáveis pelo painel de admin.
// As chaves ficam em config.json (repositório de dados), criptografadas com AES-256-GCM.
// A "chave do cofre" vem do Netlify: CONFIG_SECRET (ou, se não houver, o JWT_SECRET).
// Regra: valor salvo no painel vale mais que o do Netlify; apagando no painel, volta a valer o do Netlify.

import crypto from 'node:crypto';
import { HttpErro } from './http.js';
import { lerJSON, atualizarJSON } from './armazenamento.js';

export const ARQ_CONFIG = 'config.json';
const CONFIG_PADRAO = { versao: 1, campos: {} };

// Campos que o painel pode editar
export const CAMPOS = {
  TMDB_TOKEN: { rotulo: 'Token do TMDB', secreto: true, max: 2000 },
  RESEND_API_KEY: { rotulo: 'Chave do Resend', secreto: true, max: 300 },
  EMAIL_FROM: { rotulo: 'Remetente dos e-mails', secreto: false, max: 200 },
  EMAIL_RESET_PARA: { rotulo: 'E-mail que recebe os links de nova senha', secreto: false, max: 200 },
};

function chaveCofre() {
  const base = process.env.CONFIG_SECRET || process.env.JWT_SECRET;
  if (!base || base.length < 32) throw new HttpErro(500, 'Servidor sem CONFIG_SECRET/JWT_SECRET (mínimo 32 caracteres).');
  return crypto.createHash('sha256').update(`diario-de-cinema:config:${base}`).digest();
}

export function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chaveCofre(), iv);
  const dado = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), dado: dado.toString('base64') };
}

export function decifrar(caixa) {
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', chaveCofre(), Buffer.from(caixa.iv, 'base64'));
    d.setAuthTag(Buffer.from(caixa.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(caixa.dado, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null; // chave do cofre mudou ou arquivo corrompido: ignora e usa o Netlify
  }
}

export function mascarar(valor, secreto) {
  if (!valor) return null;
  if (!secreto) return valor;
  if (valor.length <= 10) return '••••••';
  return `${valor.slice(0, 4)}••••••${valor.slice(-4)}`;
}

async function lerCampos({ cacheMs = 0 } = {}) {
  const { dados } = await lerJSON(ARQ_CONFIG, { cacheMs });
  const campos = (dados ?? CONFIG_PADRAO).campos || {};
  const saida = {};
  for (const [nome, guardado] of Object.entries(campos)) {
    if (!CAMPOS[nome] || !guardado) continue;
    const valor = guardado.cifrado ? decifrar(guardado.cifrado) : guardado.valor;
    if (valor) saida[nome] = { valor, atualizado_em: guardado.atualizado_em, atualizado_por: guardado.atualizado_por };
  }
  return saida;
}

/** Valor efetivo de um campo: painel primeiro, depois Netlify. */
export async function obterConfig(nome) {
  if (!CAMPOS[nome]) throw new Error(`Campo de config desconhecido: ${nome}`);
  let painel;
  try {
    painel = (await lerCampos({ cacheMs: 30_000 }))[nome]?.valor;
  } catch (e) {
    console.error('[config] não deu para ler config.json; usando o Netlify.', e.message);
  }
  return painel || process.env[nome] || null;
}

/** Resumo para a tela de admin: nunca devolve segredos em texto aberto. */
export async function resumoConfig() {
  const painel = await lerCampos();
  return Object.entries(CAMPOS).map(([nome, info]) => {
    const doPainel = painel[nome]?.valor || null;
    const doNetlify = process.env[nome] || null;
    const efetivo = doPainel || doNetlify;
    return {
      campo: nome,
      rotulo: info.rotulo,
      secreto: info.secreto,
      origem: doPainel ? 'painel' : doNetlify ? 'netlify' : 'vazio',
      valor: mascarar(efetivo, info.secreto),
      tem_no_netlify: Boolean(doNetlify),
      atualizado_em: painel[nome]?.atualizado_em || null,
      atualizado_por: painel[nome]?.atualizado_por || null,
    };
  });
}

export function validarCampo(nome, valor) {
  const info = CAMPOS[nome];
  if (!info) throw new HttpErro(400, `Campo desconhecido: ${nome}.`);
  if (valor === null || valor === '') return null;
  if (typeof valor !== 'string') throw new HttpErro(400, `${info.rotulo}: precisa ser texto.`);
  const v = valor.trim();
  if (v.length > info.max) throw new HttpErro(400, `${info.rotulo}: longo demais.`);
  if (nome === 'RESEND_API_KEY' && !v.startsWith('re_')) throw new HttpErro(400, 'A chave do Resend começa com "re_".');
  if (nome === 'EMAIL_RESET_PARA' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) throw new HttpErro(400, 'E-mail inválido.');
  if (nome === 'EMAIL_FROM' && !/@/.test(v)) throw new HttpErro(400, 'O remetente precisa ter um e-mail, ex.: Diário <onboarding@resend.dev>.');
  return v;
}

/** Salva (ou apaga, com null) campos do painel. */
export async function salvarConfig(alteracoes, usuario) {
  const nomes = Object.keys(alteracoes);
  if (!nomes.length) throw new HttpErro(400, 'Nada para salvar.');
  const limpos = Object.fromEntries(nomes.map((n) => [n, validarCampo(n, alteracoes[n])]));
  await atualizarJSON(ARQ_CONFIG, CONFIG_PADRAO, (dados) => {
    dados.campos ||= {};
    for (const [nome, valor] of Object.entries(limpos)) {
      if (valor === null) {
        delete dados.campos[nome];
        continue;
      }
      const agora = new Date().toISOString();
      dados.campos[nome] = CAMPOS[nome].secreto
        ? { cifrado: cifrar(valor), atualizado_em: agora, atualizado_por: usuario.id }
        : { valor, atualizado_em: agora, atualizado_por: usuario.id };
    }
    return { resultado: true, mensagem: `${usuario.nome} atualizou as configurações (${nomes.map((n) => CAMPOS[n].rotulo).join(', ')})` };
  });
}
