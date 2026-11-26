// Gestão de contas (só admin). As contas do diário são "take" e "jess".
//
// GET   /api/admin/usuarios                      → contas
// POST  /api/admin/usuarios                      → { id: "jess", nome, email, senha }  cria a conta que falta
// PATCH /api/admin/usuarios/:id                  → { nome, email }
// POST  /api/admin/usuarios/:id/senha            → { senha }  define uma senha nova (desconecta os aparelhos dela)
// POST  /api/admin/usuarios/:id/link-senha       → link para a pessoa criar a própria senha (vale 24 h)
// POST  /api/admin/usuarios/:id/desconectar      → sai de todos os aparelhos

import { rota, json, lerCorpo, HttpErro } from '../lib/http.js';
import {
  exigirAdmin, hashSenha, validarNovaSenha, normalizarEmail, prepararReset, linkReset, ARQ_USUARIOS, USUARIOS_PADRAO,
} from '../lib/auth.js';
import { atualizarJSON, lerJSON } from '../lib/armazenamento.js';

const IDS = { take: 'admin', jess: 'membro' };
const VALIDADE_LINK_MS = 24 * 60 * 60 * 1000;

function contaPublica(u, eu) {
  return {
    id: u.id, nome: u.nome, email: u.email, papel: u.papel, eu: u.id === eu.id,
    criado_em: u.criado_em || null,
    reset_pendente: Boolean(u.reset && Date.parse(u.reset.expira) > Date.now()),
  };
}

function validarEmail(email, usuarios, idDono) {
  const e = normalizarEmail(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new HttpErro(400, 'E-mail inválido.');
  if (usuarios.some((x) => x.id !== idDono && x.email === e)) throw new HttpErro(409, 'Esse e-mail já está em outra conta.');
  return e;
}

function validarNome(nome) {
  const n = String(nome || '').trim();
  if (!n || n.length > 60) throw new HttpErro(400, 'Nome precisa ter de 1 a 60 caracteres.');
  return n;
}

export default rota(async (req) => {
  const eu = await exigirAdmin(req);
  const [id, acao] = new URL(req.url).pathname.replace(/\/+$/, '').split('/').slice(4); // depois de /api/admin/usuarios
  if (id && !(id in IDS)) throw new HttpErro(404, 'Conta não encontrada.');

  if (req.method === 'GET' && !id) {
    const { dados } = await lerJSON(ARQ_USUARIOS);
    const usuarios = (dados ?? USUARIOS_PADRAO).usuarios;
    return json(200, {
      contas: usuarios.map((u) => contaPublica(u, eu)),
      faltando: Object.keys(IDS).filter((x) => !usuarios.some((u) => u.id === x)),
    });
  }

  if (req.method === 'POST' && !id) {
    const corpo = await lerCorpo(req);
    const novoId = String(corpo.id || '').toLowerCase();
    if (!(novoId in IDS)) throw new HttpErro(400, 'Só dá para criar as contas "take" e "jess".');
    validarNovaSenha(corpo.senha);
    const hash = hashSenha(corpo.senha);
    const conta = await atualizarJSON(ARQ_USUARIOS, USUARIOS_PADRAO, (dados) => {
      if (dados.usuarios.some((u) => u.id === novoId)) throw new HttpErro(409, 'Essa conta já existe.');
      const u = {
        id: novoId, nome: validarNome(corpo.nome), email: validarEmail(corpo.email, dados.usuarios, novoId),
        papel: IDS[novoId], senha_hash: hash, token_v: 1, reset: null, criado_em: new Date().toISOString(),
      };
      dados.usuarios.push(u);
      return { resultado: contaPublica(u, eu), mensagem: `${eu.nome} criou a conta de ${u.nome}` };
    });
    return json(201, { conta });
  }

  if (!id) throw new HttpErro(405, 'Operação não suportada.');

  // As demais operações mexem numa conta existente
  const corpo = req.method === 'PATCH' || req.method === 'POST' ? await lerCorpo(req) : {};
  let hashNovo = null;
  if (acao === 'senha') {
    validarNovaSenha(corpo.senha);
    hashNovo = hashSenha(corpo.senha);
  }

  const resultado = await atualizarJSON(ARQ_USUARIOS, USUARIOS_PADRAO, (dados) => {
    const u = dados.usuarios.find((x) => x.id === id);
    if (!u) throw new HttpErro(404, 'Conta não encontrada.');

    if (req.method === 'PATCH' && !acao) {
      if (corpo.nome !== undefined) u.nome = validarNome(corpo.nome);
      if (corpo.email !== undefined) u.email = validarEmail(corpo.email, dados.usuarios, u.id);
      return { resultado: { conta: contaPublica(u, eu) }, mensagem: `${eu.nome} editou a conta de ${u.nome}` };
    }
    if (req.method === 'POST' && acao === 'senha') {
      u.senha_hash = hashNovo;
      u.reset = null;
      u.token_v = (u.token_v || 1) + 1;
      return { resultado: { conta: contaPublica(u, eu), mensagem: `Senha de ${u.nome} trocada. Os aparelhos dela foram desconectados.` }, mensagem: `${eu.nome} definiu nova senha para ${u.nome}` };
    }
    if (req.method === 'POST' && acao === 'link-senha') {
      const token = prepararReset(u, VALIDADE_LINK_MS);
      return { resultado: { conta: contaPublica(u, eu), link: linkReset(req, u.id, token), validade_horas: 24 }, mensagem: `${eu.nome} gerou link de nova senha para ${u.nome}` };
    }
    if (req.method === 'POST' && acao === 'desconectar') {
      u.token_v = (u.token_v || 1) + 1;
      return { resultado: { conta: contaPublica(u, eu), mensagem: `${u.nome} saiu de todos os aparelhos.` }, mensagem: `${eu.nome} desconectou os aparelhos de ${u.nome}` };
    }
    throw new HttpErro(405, 'Operação não suportada.');
  });
  return json(200, resultado);
});

export const config = { path: ['/api/admin/usuarios', '/api/admin/usuarios/:id', '/api/admin/usuarios/:id/:acao'] };
