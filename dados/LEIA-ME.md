# dados/

Banco do **Diário de Cinema Taka & Jess**. O repositório precisa ser **privado**.

- `obras.json`: filmes, séries, doramas e animações, com as notas.
- `usuarios.json`: as contas (senhas guardadas só como hash criptografado).
- `config.json`: chaves do painel de admin, criptografadas com o `JWT_SECRET`.

O próprio site faz commits aqui a cada nota salva. Antes de mexer no código no seu computador, rode `git pull`.
Commits que só mudam esta pasta não refazem o deploy no Netlify.
