# Diário de Cinema

Aplicação web para um casal registrar e avaliar filmes, séries, doramas e animações, com vitrine no estilo Netflix e dashboard de gostos.

## Funcionalidades

- Três notas por obra (uma de cada pessoa e uma do casal), também por temporada
- Busca no TMDB com preenchimento automático da ficha
- Filtros por gênero, plataforma, década e quem escolheu
- Dashboard com gráficos (rosca, sunburst, radar de gosto)
- Importação de lista, lixeira com 30 dias e painel de admin
- Pode ser adicionado à tela inicial do celular

## Destaques técnicos

- API em funções serverless na Netlify
- Autenticação por token e redefinição de senha por e-mail
- Chaves de serviços criptografadas
- Dados em arquivos JSON versionados pela API do GitHub
- Testes automatizados (`npm test`)

## Tecnologias

JavaScript, HTML, CSS, Netlify, API do GitHub, TMDB e Resend.

## Como rodar

Crie um arquivo `.env` com `JWT_SECRET` (um valor aleatório seu) e `DADOS_LOCAL_DIR=./dados-local`, depois:

```bash
npm run local
```

Abra http://localhost:8888. Para criar um usuário, use `scripts/criar-usuario.mjs`.
