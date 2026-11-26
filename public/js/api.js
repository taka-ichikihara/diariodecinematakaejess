// Cliente da API do Diário de Cinema (usado pelas páginas do site).

const CHAVE = 'ddc_token';

export const sessao = {
  get token() { try { return localStorage.getItem(CHAVE); } catch { return null; } },
  set token(v) { try { v ? localStorage.setItem(CHAVE, v) : localStorage.removeItem(CHAVE); } catch { /* sem storage */ } },
  sair() { this.token = null; },
};

async function chamar(metodo, caminho, corpo) {
  const headers = { accept: 'application/json' };
  if (corpo !== undefined) headers['content-type'] = 'application/json';
  if (sessao.token) headers.authorization = `Bearer ${sessao.token}`;
  const resp = await fetch(caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const dados = await resp.json().catch(() => ({}));
  if (resp.status === 401 && caminho !== '/api/login') {
    sessao.sair();
    window.dispatchEvent(new CustomEvent('sessao-expirada'));
  }
  if (!resp.ok) {
    const erro = new Error(dados.erro || `Erro ${resp.status}`);
    erro.status = resp.status;
    erro.dados = dados;
    throw erro;
  }
  return dados;
}

export const api = {
  async login(email, senha) {
    const r = await chamar('POST', '/api/login', { email, senha });
    sessao.token = r.token;
    return r.usuario;
  },
  eu: () => chamar('GET', '/api/me').then((r) => r.usuario),
  atualizarPerfil: (dados) => chamar('PATCH', '/api/me', dados).then((r) => r.usuario),
  esqueciSenha: (email) => chamar('POST', '/api/esqueci-senha', { email }),
  async redefinirSenha(usuario, token, senha) {
    const r = await chamar('POST', '/api/redefinir-senha', { usuario, token, senha });
    sessao.token = r.token;
    return r.usuario;
  },
  async trocarSenha(senha_atual, nova_senha) {
    const r = await chamar('POST', '/api/trocar-senha', { senha_atual, nova_senha });
    sessao.token = r.token;
  },

  obras: () => chamar('GET', '/api/obras').then((r) => r.obras),
  lixeira: () => chamar('GET', '/api/obras?lixeira=1').then((r) => r.obras),
  obra: (id) => chamar('GET', `/api/obras/${id}`).then((r) => r.obra),
  criarObra: (dados) => chamar('POST', '/api/obras', dados).then((r) => r.obra),
  editarObra: (id, dados) => chamar('PATCH', `/api/obras/${id}`, dados).then((r) => r.obra),
  moverParaLixeira: (id) => chamar('DELETE', `/api/obras/${id}`),
  restaurar: (id) => chamar('POST', `/api/obras/${id}/restaurar`).then((r) => r.obra),
  apagarDeVez: (id) => chamar('DELETE', `/api/obras/${id}?definitivo=1`),

  admin: {
    config: () => chamar('GET', '/api/admin/config').then((r) => r.campos),
    salvarConfig: (campos) => chamar('PATCH', '/api/admin/config', campos).then((r) => r.campos),
    testar: (teste, valor) => chamar('POST', '/api/admin/config/testar', { teste, valor }),
    contas: () => chamar('GET', '/api/admin/usuarios'),
    criarConta: (dados) => chamar('POST', '/api/admin/usuarios', dados).then((r) => r.conta),
    editarConta: (id, dados) => chamar('PATCH', `/api/admin/usuarios/${id}`, dados),
    definirSenha: (id, senha) => chamar('POST', `/api/admin/usuarios/${id}/senha`, { senha }),
    linkSenha: (id) => chamar('POST', `/api/admin/usuarios/${id}/link-senha`, {}),
    desconectar: (id) => chamar('POST', `/api/admin/usuarios/${id}/desconectar`, {}),
  },

  buscarTmdb: (q) => chamar('GET', `/api/tmdb/buscar?q=${encodeURIComponent(q)}`).then((r) => r.resultados),
  fichaTmdb: (tipo, id) => chamar('GET', `/api/tmdb/detalhes?tipo=${tipo}&id=${id}`).then((r) => r.ficha),
};
