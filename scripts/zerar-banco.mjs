#!/usr/bin/env node
// Zera o banco de obras (mantém as contas). Use antes de começar a alimentar de verdade.
//
//   node scripts/zerar-banco.mjs        (o banco fica em dados/)
//
// Pede confirmação. O histórico continua no GitHub, então dá para voltar se precisar.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';

const i = process.argv.indexOf('--dados');
const pasta = i > -1 ? process.argv[i + 1] : 'dados';

const arquivo = path.resolve(pasta, 'obras.json');
let total = 0;
try { total = JSON.parse(await fs.readFile(arquivo, 'utf8')).obras?.length ?? 0; } catch { /* vazio */ }

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const resposta = await rl.question(`Isso apaga ${total} obra(s) de ${arquivo}. Digite ZERAR para confirmar: `);
rl.close();
if (resposta.trim() !== 'ZERAR') {
  console.log('Nada foi apagado.');
  process.exit(0);
}

await fs.writeFile(arquivo, JSON.stringify({ versao: 1, obras: [] }, null, 2) + '\n', 'utf8');
console.log('Banco de obras zerado. Agora: git pull && git add dados/obras.json && git commit -m "Zera o banco" && git push');
