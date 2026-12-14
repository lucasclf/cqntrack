---
name: mobile-api-contract
description: Gera um resumo conciso e atualizado do contrato de API REST do backend cqntrack (endpoints, shapes Zod, fluxo de auth) pensado como referência para o app Android nativo em Kotlin (apps/cqntrack_android). Use sempre que uma seção nova/alterada no backend precisar ser refletida no app nativo e for útil ter o contrato inteiro num lugar só em vez de reler todo o TypeScript.
---

# Contrato de API para o app nativo (Kotlin)

O app Android nativo (`apps/cqntrack_android`, Kotlin/Compose) consome a mesma API REST do web.
Esta skill não builda nada Kotlin — ela prepara o material que evita reler o backend inteiro em
TypeScript toda vez que uma tela nova do app precisa saber "que endpoint chamar e com que shape".

## O que reunir

Backend é Hono + Zod, então o contrato inteiro já está declarado de forma exata em dois lugares:

1. **`packages/shared/src/*.ts`** — todo `z.object`/`z.enum` exportado é o shape exato de
   request/response de algum endpoint. Não precisa reimplementar em Kotlin data classes a mão sem
   conferir aqui primeiro.
2. **`apps/cqntrack_be/src/app.ts`** + `apps/cqntrack_be/src/<área>/*.routes.ts`** — toda rota
   montada, incluindo quais exigem `requireSession` e quais são públicas (perfil público:
   `/api/users/:username/*`, sem sessão, de propósito).

## Como montar o resumo

Ao ser invocada, esta skill deve:

1. Listar todas as rotas registradas em `app.ts` e em cada `<área>/<área>.routes.ts` /
   `<área>/lists.routes.ts` (método + path + se exige sessão).
2. Para cada rota, localizar o schema Zod de request/response correspondente em
   `packages/shared/src/*.ts` e resumir o shape (nome dos campos + tipo — não precisa colar o
   `z.object` inteiro, só a forma).
3. Documentar o fluxo de auth — **login, cadastro, senha e sessão são do cqn-login** (login central
   de `*.cqn.xyz.br`, repositório `../cqn-login`), não do backend do tracker, que não tem mais
   rotas `/api/auth/*`:
   - O app chama `https://login.cqn.xyz.br/api/auth/*` (`ApiConfig.AUTH_BASE_URL`, `core/auth`):
     `POST /sign-in/email` e `/sign-up/email` (cadastro manda `callbackURL`; o login devolve o token
     no header `set-auth-token`), `/sign-out`, `/update-user`, `/change-password`
     (`revokeOtherSessions: true`), `GET /get-session`.
   - Toda chamada à API do tracker (`ApiConfig.BASE_URL`) manda `Authorization: Bearer <token>`;
     o backend valida cada request perguntando ao cqn-login por Service Binding
     (`src/auth/require-session.ts`). Sem cookie, sem `CookieJar`.
   - Token guardado em `EncryptedTokenStorage` (`androidx.security.crypto`).
   - Cliente HTTP nativo não manda `Origin` — e não precisa: o better-auth só valida `Origin` em
     requests que o trazem (navegador). O `trustedOrigins` do cqn-login lista só origens web.
   - **Armadilha**: o Json do app não serializa valores padrão — campo de request que o servidor
     precisa receber não pode ter default (ver `AuthModelsSerializationTest`).
4. Apontar as decisões de UX/domínio já tomadas no web que o app nativo precisa replicar (não
   redescobrir): vocabulário de status por seção (binário/5-estados/4-estados — ver skill
   `new-media-section` passo 0.4), paginação por scroll infinito (`usePaginatedEntries`), regra de
   "perfil público sem sessão", sentinelas de progresso granular (capítulo/volume "none" na
   MangaDex, ver `chapters.service.ts`).
5. Salvar o resultado como um arquivo de referência (ex. `docs/mobile-api-contract.md` ou no
   scratchpad, conforme o usuário preferir) — não é para virar mais um arquivo perdido em memória
   de conversa, é para o próximo trabalho na migração Kotlin (nesta sessão ou numa futura) começar
   lendo esse arquivo em vez de todo `packages/shared/`.

## Quando re-rodar

Sempre que uma seção de mídia nova for adicionada (skill `new-media-section`) ou um contrato
existente mudar — o resumo desatualiza rápido, não é para ficar estático. Se o arquivo de saída já
existir, regenere/atualize em vez de duplicar.
