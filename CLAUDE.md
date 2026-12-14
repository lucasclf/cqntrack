# cqntrack — Instruções para o Agent

## Visão geral do projeto

cqntrack é um sistema pessoal para registrar jogos, séries, filmes e livros consumidos. Cada seção (mídia) consome uma API externa diferente para buscar catálogo. A primeira seção a ser implementada é a de **jogos**, usando a **IGDB API**. Roda inteiramente no ambiente Cloudflare (Workers, D1, Pages/Assets).

## Stack técnica

- **Frontend:** React
- **Backend:** Hono, rodando em Cloudflare Workers
- **Banco:** Cloudflare D1 + Drizzle ORM
- **Autenticação:** login central [cqn-login](../cqn-login) (better-auth lá); aqui o backend só valida a sessão por Service Binding e o FE usa o client do better-auth apontando pro login
- **Package manager:** pnpm (workspaces nativo, sem Turborepo por enquanto)
- **Testes:** Vitest
- **Lint/Format:** ESLint + Prettier
- **Deploy:** Wrangler, apenas ambiente de produção por enquanto (sem dev/staging separados)

## Estrutura do repositório (monorepo)

```
cqntrack/
  apps/
    cqntrack_be/          # Worker (Hono) + Drizzle + D1; sessão validada no cqn-login
      src/
        integrations/     # 1 client isolado por API externa (ex: igdb/)
    cqntrack_fe/           # React app
    cqntrack_android/       # App Android nativo (Kotlin/Compose), consome a mesma API REST
  packages/
    shared/                # Schemas Zod e tipos compartilhados entre BE e FE
  pnpm-workspace.yaml
  package.json
  CLAUDE.md
```

## Convenções de código

- Identificadores (variáveis, funções, classes, arquivos) em **inglês**
- Comentários e documentação em **português (PT-BR)**
- TypeScript em todo o projeto; evitar `any` sem justificativa comentada
- Contratos de API (request/response) definidos como **schemas Zod** em `packages/shared`, com os tipos TS inferidos a partir deles (`z.infer`)
- **Nunca** compartilhar entities do Drizzle (modelos de banco) diretamente com o frontend — sempre mapear para DTO antes de expor

## Autenticação

- **Login, cadastro, senha, confirmação de e-mail e sessão são do [cqn-login](../cqn-login)** (login central de `*.cqn.xyz.br`, em `G:\projetos\cqn-login`). O tracker **não guarda senha nem sessão**.
- O backend valida cada request com `requireSession` (`src/auth/require-session.ts`), que pergunta ao cqn-login por **Service Binding** (`CQN_LOGIN`, RPC `AuthService.getSession`) — cookie do navegador ou Bearer do Android. Contrato e tipos em `@cqn/auth-sdk` (dependência `link:` para `../cqn-login/packages/auth-sdk`).
- A tabela `user` local é um **espelho** do cqn-login (mesmos ids; alvo das FKs de domínio e fonte do perfil público), atualizado por `src/auth/user-mirror.ts` — **só escreve quando algo mudou** (cota de escrita do D1 no plano Free). Nunca escrever nome/username/avatar direto nessa tabela: a fonte é o login.
- O FE web mantém as próprias telas de login/cadastro/senha, mas o `authClient` fala com `https://login.cqn.xyz.br` (cookie em `Domain=.cqn.xyz.br`). O Android chama o login direto (`ApiConfig.AUTH_BASE_URL`).
- Testes: `test/fake-cqn-login.js` faz o papel do login (Worker auxiliar no vitest); `createAuthenticatedUser` não chama mais rota de cadastro. O fluxo de auth em si é testado no repositório cqn-login.
- Dev local: rodar `pnpm dev` também no cqn-login (porta 8788) — o `wrangler dev` do tracker conecta o service binding nele automaticamente, e o `authClient` do FE aponta pra `http://localhost:8788` no modo de desenvolvimento.
- Não existem mais rotas `/api/auth/*`, `better-auth` no backend, tabelas `session`/`account`/`verification`, nem e-mails transacionais (Resend) neste repositório — tudo isso é do cqn-login. Mudança em cadastro/login/senha/e-mail se faz lá.
- Rotas que alteram dado do usuário (marcar item como consumido, criar/editar lista, favoritar, etc.) exigem sessão válida
- **Exceção deliberada:** o perfil público (`/@:username` e as rotas `/api/users/:username/*`) expõe marcações, favoritos, listas, review e nota pessoal **sem exigir sessão** — é a proposta do perfil público (no espírito de Letterboxd/Trakt: qualquer um pode ver o que o dono do perfil consumiu, avaliou e escreveu). Não é uma lacuna a corrigir; é o comportamento esperado dessas rotas especificamente.

## Integração com APIs externas

- Seção de jogos consome a **IGDB API** (requer client id/secret da Twitch)
- Credenciais de API **nunca** vão em arquivo versionado — usar `wrangler secret put`
- Cada nova seção (séries, filmes, livros) deve ter seu client de API isolado em `apps/cqntrack_be/src/integrations/<nome>/`, seguindo o mesmo padrão da integração com a IGDB

## App mobile (Android)

- `apps/cqntrack_android` é um app Android nativo (Kotlin/Compose/Hilt/Retrofit), **não** um wrapper do `cqntrack_fe` — código-fonte separado, consumindo a mesma API REST do backend. Substituiu o antigo wrapper Capacitor (`apps/cqntrack_mobile`, removido em 2026-08-26).
- **Ordem expressa: toda alteração feita no frontend web deve ser avaliada quanto à paridade com o app Android.** Como são duas bases de código independentes (React vs Kotlin/Compose), nada chega automaticamente — ao terminar uma tarefa no FE, replicar manualmente a mudança em `apps/cqntrack_android` (mesmo padrão de pacote por seção: `<seção>/data/` + `<seção>/ui/`, ver skill `android-kotlin-dev`) antes de considerar a tarefa concluída. Não deixar o Android ficar defasado silenciosamente.
- **Exceção deliberada:** funcionalidades de importação de dados de outras redes sociais/apps (hoje: Filmow, tvtime via CSV, Cinopsys via JSON) ficam de fora do Android nativo de propósito — mesma exceção que já existia pro build mobile antigo (`import.meta.env.VITE_TARGET !== "mobile"` no FE, ver `Account.tsx`). Não é uma lacuna a corrigir.

## Testes

- Vitest para testes unitários e de integração em `cqntrack_be` e `cqntrack_fe`
- Rodar `pnpm test` antes de considerar qualquer tarefa concluída

## Lint e formatação

- ESLint + Prettier configurados na raiz do monorepo, aplicados a todos os workspaces
- Rodar `pnpm lint` e `pnpm format` antes de commit

## Git / Commits

- **Conventional Commits**: `feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`
- Mensagens claras e objetivas
- **Sempre avisar** proativamente quando identificar um bom momento para commit (ex.: mudança coesa, testada e completa) — o aviso não substitui a confirmação explícita exigida antes de efetivamente commitar

## Deploy

- Só produção por enquanto — um Worker, um D1, um Pages/Assets
- Deploy via Wrangler (`wrangler deploy` no BE; Pages ou Workers Assets no FE)
- Segredos (IGDB client id/secret, TMDB, Google Books, Cloudinary) via `wrangler secret put` — os de login (`BETTER_AUTH_SECRET`, Resend) são do cqn-login

## Autonomia do agent

- **Pode rodar livremente:** build, lint, format, testes
- **Deve pedir confirmação antes de:** instalar novas dependências, criar ou alterar migrations do banco, dar commit ou push, fazer deploy
- Ao alterar um contrato de API (schemas em `packages/shared`), avisar explicitamente quais consumidores (BE e/ou FE) foram impactados pela mudança

## Notas gerais

- Projeto pessoal e solo — priorizar simplicidade sobre generalização prematura
- Novas seções de mídia (séries, filmes, livros) devem replicar o padrão da seção de jogos: schema compartilhado em `packages/shared` + client de integração isolado no BE + rotas dedicadas
- Todas as respostas de prompts devem ser escritas em português do brasil, apesar do código inglês.
