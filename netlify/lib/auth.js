// Senhas (scrypt), tokens de login (JWT HS256) e leitura das contas.
// Usa só o módulo crypto do Node, sem dependências externas.

import crypto from 'node:crypto';
import { HttpErro } from './http.js';
import { lerJSON } from './armazenamento.js';

export const ARQ_USUARIOS = 'usuarios.json';
export const USUARIOS_PADRAO = { versao: 1, usuarios: [] };
export const SENHA_MINIMA = 8;
const DIAS_TOKEN = 30;

// ---------- Senhas ----------

const SCRYPT = { N: 16384, r: 8, p: 1, tamanho: 64 };

export function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const derivada = crypto.scryptSync(senha, sal, SCRYPT.tamanho, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, sal.toString('base64'), derivada.toString('base64')].join('$');
}

export function verificarSenha(senha, armazenado) {
  if (typeof senha !== 'string' || typeof armazenado !== 'string') return false;
  const partes = armazenado.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, N, r, p, salB64, hashB64] = partes;
  const esperado = Buffer.from(hashB64, 'base64');
  const derivada = crypto.scryptSync(senha, Buffer.from(salB64, 'base64'), esperado.length, {
    N: Number(N), r: Number(r), p: Number(p),
  });
  return crypto.timingSafeEqual(derivada, esperado);
}

export function validarNovaSenha(senha) {
  if (typeof senha !== 'string' || senha.length < SENHA_MINIMA) {
    throw new HttpErro(400, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  }
  if (senha.length > 200) throw new HttpErro(400, 'Senha longa demais.');
}

// ---------- Tokens ----------

function segredo() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new HttpErro(500, 'Servidor sem JWT_SECRET (mínimo 32 caracteres).');
  return s;
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function assinarToken(usuario) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const corpo = b64url(JSON.stringify({ sub: usuario.id, v: usuario.token_v || 1, iat: agora, exp: agora + DIAS_TOKEN * 86400 }));
  const assinatura = crypto.createHmac('sha256', segredo()).update(`${cabecalho}.${corpo}`).digest('base64url');
  return `${cabecalho}.${corpo}.${assinatura}`;
}

export function lerToken(token) {
  if (typeof token !== 'string') return null;
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  const [cabecalho, corpo, assinatura] = partes;
  const esperada = crypto.createHmac('sha256', segredo()).update(`${cabecalho}.${corpo}`).digest();
  const recebida = Buffer.from(assinatura, 'base64url');
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (!dados.exp || dados.exp < Math.floor(Date.now() / 1000)) return null;
    return dados;
  } catch {
    return null;
  }
}

// ---------- Contas ----------

export function usuarioPublico(u) {
  return { id: u.id, nome: u.nome, email: u.email, papel: u.papel, foto: u.foto || null };
}

export function normalizarEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export async function carregarUsuarios({ cacheMs = 0 } = {}) {
  const { dados } = await lerJSON(ARQ_USUARIOS, { cacheMs });
  return (dados ?? USUARIOS_PADRAO).usuarios;
}

/** Confere o token do cabeçalho Authorization e devolve a conta. */
export async function exigirUsuario(req) {
  const cab = req.headers.get('authorization') || '';
  const token = cab.startsWith('Bearer ') ? cab.slice(7) : null;
  const dados = lerToken(token);
  if (!dados) throw new HttpErro(401, 'Faça login de novo.');
  const usuarios = await carregarUsuarios({ cacheMs: 30_000 });
  const usuario = usuarios.find((u) => u.id === dados.sub);
  if (!usuario || (usuario.token_v || 1) !== dados.v) throw new HttpErro(401, 'Faça login de novo.');
  return usuario;
}

/** Exige conta de admin (o Take). */
export async function exigirAdmin(req) {
  const u = await exigirUsuario(req);
  if (u.papel !== 'admin') throw new HttpErro(403, 'Só o admin pode fazer isso.');
  return u;
}

/** Grava um pedido de nova senha na conta e devolve o token (que vai no link). */
export function prepararReset(conta, validadeMs) {
  const { token, hash } = gerarTokenReset();
  conta.reset = { hash, expira: new Date(Date.now() + validadeMs).toISOString() };
  return token;
}

export function linkReset(req, idConta, token) {
  const base = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, '');
  return `${base}/redefinir-senha.html?u=${encodeURIComponent(idConta)}&t=${token}`;
}

export function gerarTokenReset() {
  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, hash };
}

export function conferirTokenReset(token, hashGuardado) {
  if (typeof token !== 'string' || typeof hashGuardado !== 'string') return false;
  const hash = crypto.createHash('sha256').update(token).digest();
  const guardado = Buffer.from(hashGuardado, 'hex');
  return hash.length === guardado.length && crypto.timingSafeEqual(hash, guardado);
}
