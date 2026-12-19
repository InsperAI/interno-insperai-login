# interno-insperai-login

Página de login e consentimento do conector **interno InsperAI**, publicada no GitHub Pages em
https://insperai.github.io/interno-insperai-login/ .

O servidor de autorização é o OAuth 2.1 Server do Supabase. Quando alguém conecta o interno InsperAI no
Claude, o Supabase manda a pessoa para `/consent?authorization_id=...`. Lá ela entra com o Google e escolhe
**Permitir** ou **Recusar**.

Site estático, sem etapa de build: HTML, CSS e JS puros. A única biblioteca é a `@supabase/supabase-js`
(versão fixa, carregada do jsDelivr).

## Arquivos

- `index.html`: passo a passo para entrar no interno InsperAI pelo Claude (conector, Claude Code, planilha, problemas comuns).
- `consent/index.html` e `assets/consent.js`: login com Google e tela de consentimento.
- `assets/style.css`: estilo compartilhado pelas duas páginas (cores da marca, Poppins e Inter).
- `assets/marca/`: logo e ícones. Vêm do logo oficial da Insper AI (Comunicação/Logos/logo-com-margem.png), recortado e com fundo transparente.
- `.nojekyll`: o GitHub Pages publica os arquivos como estão, sem Jekyll.

## Sem segredos

Este repositório não guarda nenhum segredo. A chave que aparece em `assets/consent.js` é a chave
**publicável** do Supabase (`sb_publishable_...`), feita para ficar no navegador. O acesso aos dados é
controlado pelo login e pelas regras do banco, não por essa chave.

## Configuração do Supabase da qual a página depende

Projeto `nsxlbbgqugaliagdqzvt`.

1. **Authentication > URL Configuration**
   - Site URL: `https://insperai.github.io/interno-insperai-login`
   - Redirect URLs: incluir `https://insperai.github.io/interno-insperai-login/**`
2. **Authentication > OAuth Server**
   - OAuth Server ativado
   - Authorization Path: `/consent`
3. **Authentication > Sign In / Providers**
   - Google ativado.

Se a Site URL, o Authorization Path ou o endereço do GitHub Pages mudarem, a página para de funcionar.

## Testar localmente

```sh
mkdir -p /tmp/pages && ln -sfn "$PWD" /tmp/pages/interno-insperai-login
python3 -m http.server 8000 --directory /tmp/pages
```

Abra http://localhost:8000/interno-insperai-login/ . O login com Google só funciona no endereço publicado
(ou se `http://localhost:8000/**` for adicionado às Redirect URLs).
