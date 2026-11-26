# Diário de Cinema · Taka & Jess

Diário dos filmes, séries, doramas e animações do casal, com nota da Jess, nota do Take e nota do casal.
Vitrine estilo Netflix, cadastro pelo celular, dashboard com gráficos e painel de admin.

- **Site:** `https://diariodecinematakaejess.netlify.app`
- **Banco:** a pasta `dados/` deste repositório (JSON). Cada nota salva vira um commit, e esses commits **não** refazem o site.
- **Este repositório precisa ser PRIVADO.**

---

## ★ Valores para colar no Netlify

> ⚠️ O `JWT_SECRET` abaixo permite entrar como admin e abrir as chaves do cofre. Se um dia tornar o código público, apague esta seção e gere um segredo novo.

Em *Site configuration → Environment variables*:

| Variável | Valor |
|---|---|
| `GITHUB_REPO_DADOS` | `taka-ichikihara/diariodecinematakaejess` |
| `GITHUB_TOKEN` | token do GitHub (passo 2 abaixo; não fica salvo aqui) |
| `JWT_SECRET` | `2128934185d7c88662194c29ca956cd970408922e3fc6f125f0515b3aad8395daff2a9092b22c4f01ca1f5c7cc0f8e5e` |
| `SITE_URL` | `https://diariodecinematakaejess.netlify.app` |

O token do TMDB, a chave do Resend e o e-mail dos links de nova senha já estão no painel de admin, criptografados em `dados/config.json`. Não precisa colocar no Netlify.

**Contas já criadas:** Take (admin) e Jess. Troquem as senhas depois do primeiro login.

---

## Como colocar no ar

### 1. Subir para o GitHub
Envie todo o conteúdo desta pasta para `taka-ichikihara/diariodecinematakaejess`, incluindo a pasta `dados/`. Pelo site do GitHub: *Add file → Upload files*, arraste tudo e faça o commit.

### 2. Criar o token do GitHub
Clique na sua foto → *Settings* → *Developer settings* → *Personal access tokens* → *Fine-grained tokens* → *Generate new token*:
- **Repository access:** *Only select repositories* → `diariodecinematakaejess`
- **Permissions → Contents:** *Read and write*
- Gere e copie na hora (começa com `github_pat_`; só aparece uma vez). Anote a validade para renovar.

### 3. Netlify
1. *Add new site → Import an existing project → GitHub* → escolha o repositório.
2. Nome do site: `diariodecinematakaejess`.
3. Build command: deixe vazio. Publish directory: `public` (já vem do `netlify.toml`).
4. Cole as 4 variáveis da tabela lá em cima.
5. *Deploys → Trigger deploy*.

### 4. Usar
- Abra o site e entre. No celular, use *Compartilhar → Adicionar à Tela de Início* para virar um "app".
- O admin acessa as configurações em **Conta → Configurações (admin)** ou em `/admin.html`.

> Antes de mexer no código no seu computador, rode `git pull`: o site faz commits sozinho na pasta `dados/`.

---

## Telas

| Tela | Endereço | O que faz |
|---|---|---|
| Início | `#/` | Carrossel com o Top 10 do casal (passa sozinho, fundo colorido) e fileiras: falta nota, favoritos, por tipo, dividiu o casal, para rever |
| Seções | `#/secao/filme`, `serie`, `dorama`, `animacao`, `todos` | Busca (título, diretor, ator), filtros (gênero, plataforma, década, quem escolheu, nota faltando) e ordenação |
| Obra | `#/obra/:id` | Ficha, as 3 notas, **nota rápida com um toque**, temporadas com gráfico, elenco, comentários, editar e lixeira |
| Pessoa | `#/pessoa/:nome` | Tudo o que vocês viram com aquele diretor, autor ou ator, com as médias |
| Adicionar | `#/adicionar` | Busca no TMDB → ficha pronta → nota, estrelas, plataforma, quem escolheu, temporadas, tags |
| Importar | `#/importar` | Cola uma lista de nomes, confere e salva tudo de uma vez |
| Dashboard | `#/dashboard` | Números, rosca de tipos, sunburst de gêneros, radar de gosto, sintonia, plataformas, quem escolhe melhor, diretores, atores, divergências, décadas, séries que melhoraram, conquistas |
| Conta | `#/conta` | Perfil, trocar senha, lixeira, sair |
| Admin | `/admin.html` | Chaves (com botão Testar) e contas (criar, editar, definir senha, gerar link de 24 h, desconectar aparelhos) |

**Design:** preto e branco, fontes Inter Tight e Inter, letras grandes. Só os pôsteres e o fundo do carrossel são coloridos; o fundo da página da obra e as fotos do elenco ficam em preto e branco.

---

## Regras

- **Tipos:** `filme`, `serie`, `dorama`, `animacao`. O TMDB sugere sozinho:
  - filme em desenho (2D ou 3D) → animação
  - série asiática → dorama
  - série animada e anime → série
- **Notas:** Take e Jess de 1 a 10. Casal de 0,5 a 5 estrelas: tocar na estrela marca cheia, tocar de novo marca meia, mais uma vez limpa.
- **Notas e comentários:** quem estiver com o celular preenche os dos dois (Take, Jess e casal). Na tela, o de quem está logado vem em cima.
- **Vitrine aberta:** sem entrar, qualquer pessoa com o link vê o Início, as seções, as obras, as pessoas e o dashboard. Cadastrar, editar, dar nota, comentar, ver a lixeira, a conta e o painel exige login.
- **Séries e doramas:** as mesmas 3 notas, para a série inteira e por temporada.
- **Autor:** se a obra é baseada em livro ou HQ, aparece o autor; senão, o roteiro (filmes) ou a criação (séries).
- **Data de cadastro:** é salva, mas não aparece. Só serve para a fileira "Adicionados por último".
- **Lixeira:** 30 dias, depois some sozinha.
- **Mesma obra duas vezes:** o sistema recusa e abre a que já existe.

---

## Manutenção

```bash
node scripts/zerar-banco.mjs          # apaga todas as obras (mantém contas e chaves). Rode git pull antes.
node scripts/criar-usuario.mjs --id jess --nome Jess --email EMAIL   # recria conta/senha pelo terminal
npm test                              # 37 testes automáticos
cp .env.exemplo .env && npm run local # roda no seu computador em http://localhost:8888
```

Para testar no computador sem mexer no GitHub, use `DADOS_LOCAL_DIR=./dados-local` no `.env`.

---

## API (para referência)

Tudo exige `Authorization: Bearer <token>`, menos login e senha.

| Método | Rota | O que faz |
|---|---|---|
| POST | `/api/login` | `{email, senha}` → `{token, usuario}` (vale 30 dias) |
| GET / PATCH | `/api/me` | Ver e editar o próprio perfil |
| POST | `/api/esqueci-senha` · `/api/redefinir-senha` · `/api/trocar-senha` | Senhas |
| GET / POST | `/api/obras` | Listar (`?lixeira=1`) e criar |
| GET / PATCH / DELETE | `/api/obras/:id` | Ver, editar, mover para a lixeira (`?definitivo=1` apaga de vez) |
| POST | `/api/obras/:id/restaurar` | Tirar da lixeira |
| GET | `/api/tmdb/buscar?q=` · `/api/tmdb/detalhes?tipo=&id=` | TMDB |
| GET / PATCH | `/api/admin/config` · POST `/api/admin/config/testar` | Chaves (só admin) |
| GET / POST / PATCH | `/api/admin/usuarios[/:id[/senha\|link-senha\|desconectar]]` | Contas (só admin) |

### Variáveis opcionais

`GITHUB_BRANCH` (padrão `main`), `GITHUB_PASTA_DADOS` (padrão `dados`), `CONFIG_SECRET` (chave do cofre separada do `JWT_SECRET`), e `TMDB_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_RESET_PARA` (usadas quando o painel estiver vazio).
