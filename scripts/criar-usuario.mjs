#!/usr/bin/env node
// Cria (ou atualiza a senha de) uma conta em dados/usuarios.json.
// Roda no seu computador, na pasta do projeto (o banco fica em dados/):
//
//   node scripts/criar-usuario.mjs --id take --nome Take --email take@email.com --papel admin
//   node scripts/criar-usuario.mjs --id jess --nome Jess --email jess@email.com
//
// A senha é pedida no terminal (não aparece na tela). Depois: git add, commit e push.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { hashSenha, SENHA_MINIMA } from '../netlify/lib/auth.js';

const IDS_PERMITIDOS = ['take', 'jess']; // as notas do diário são de Take e Jess

function argumentos() {
  const a = process.argv.slice(2);
  const saida = {};
  for (let i = 0; i < a.length; i += 2) saida[a[i].replace(/^--/, '')] = a[i + 1];
  return saida;
}

function perguntarSenha(pergunta) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (texto) => { if (!rl.mudo) rl.output.write(texto); };
    rl.question(pergunta, (resposta) => { rl.close(); process.stdout.write('\n'); resolve(resposta); });
    rl.mudo = true;
  });
}

const args = argumentos();
const id = String(args.id || '').toLowerCase();
const email = String(args.email || '').trim().toLowerCase();
if (!IDS_PERMITIDOS.includes(id) || !email.includes('@')) {
  console.error('Uso: node scripts/criar-usuario.mjs --id take|jess --nome <Nome> --email <e-mail> [--papel admin|membro]');
  process.exit(1);
}

const senha = args.senha || (await perguntarSenha(`Senha para ${id} (mínimo ${SENHA_MINIMA} caracteres): `));
if (senha.length < SENHA_MINIMA) {
  console.error(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  process.exit(1);
}

const arquivo = path.resolve(args.dados || 'dados', 'usuarios.json');
let dados = { versao: 1, usuarios: [] };
try { dados = JSON.parse(await fs.readFile(arquivo, 'utf8')); } catch { /* arquivo novo */ }

if (dados.usuarios.some((u) => u.email === email && u.id !== id)) {
  console.error('Esse e-mail já está em outra conta.');
  process.exit(1);
}

const existente = dados.usuarios.find((u) => u.id === id);
const conta = existente ?? { id, criado_em: new Date().toISOString(), token_v: 0 };
Object.assign(conta, {
  nome: args.nome || conta.nome || id,
  email,
  papel: args.papel || conta.papel || (id === 'take' ? 'admin' : 'membro'),
  senha_hash: hashSenha(senha),
  token_v: (conta.token_v || 0) + 1,
  reset: null,
});
if (!existente) dados.usuarios.push(conta);

await fs.writeFile(arquivo, JSON.stringify(dados, null, 2) + '\n', 'utf8');
console.log(`${existente ? 'Senha atualizada' : 'Conta criada'}: ${conta.nome} <${conta.email}> (${conta.papel})`);
console.log('Agora: git add dados/usuarios.json && git commit -m "Conta" && git push');
