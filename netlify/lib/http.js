// Respostas HTTP e tratamento de erros comuns a todas as functions.

export class HttpErro extends Error {
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

export function json(status, corpo, cabecalhos = {}) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...cabecalhos,
    },
  });
}

const LIMITE_CORPO = 200 * 1024; // 200 KB por requisição

export async function lerCorpo(req) {
  const texto = await req.text();
  if (texto.length > LIMITE_CORPO) throw new HttpErro(413, 'Requisição grande demais.');
  if (!texto) return {};
  try {
    const dados = JSON.parse(texto);
    if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) {
      throw new Error('não é objeto');
    }
    return dados;
  } catch {
    throw new HttpErro(400, 'JSON inválido.');
  }
}

export function exigirMetodo(req, ...metodos) {
  if (!metodos.includes(req.method)) {
    throw new HttpErro(405, `Método não permitido. Use: ${metodos.join(', ')}.`);
  }
}

// Envolve uma function: transforma HttpErro em resposta e esconde erros internos.
export function rota(fn) {
  return async (req, context) => {
    try {
      return await fn(req, context);
    } catch (erro) {
      if (erro instanceof HttpErro) {
        return json(erro.status, { erro: erro.message, ...erro.extra });
      }
      console.error('[erro interno]', erro);
      return json(500, { erro: 'Erro interno. Tente de novo em instantes.' });
    }
  };
}

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
