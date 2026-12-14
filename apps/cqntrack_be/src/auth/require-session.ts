import { type CqnLoginBinding, lookupCqnSession, sessionErrorResponse } from "@cqn/auth-sdk";
import { createMiddleware } from "hono/factory";
import { syncUserMirror } from "./user-mirror";

// Slug deste serviço no registro do cqn-login (cqn-login/apps/login_be/src/apps.ts).
export const CQN_APP = "cqntrack";

// Shape de Bindings/Variables de qualquer router que use requireSession —
// `new Hono<AuthedEnv>()` em vez de repetir esse tipo em cada arquivo de rotas.
// (`.use()` não propaga o tipo de Variables do middleware pro router; só
// passar o middleware como argumento por rota faz isso, o que não escala bem
// quando toda rota do domínio precisa de sessão.)
export type AuthedEnv = {
  Bindings: Env;
  Variables: {
    userId: string;
    userEmail: string;
    userName: string;
    username: string;
    displayUsername: string;
  };
};

// A sessão agora é do cqn-login (login central de *.cqn.xyz.br). Este
// middleware pergunta a ele, por Service Binding (RPC interno — sem request
// extra na cota do Free, sem passar pela internet), de quem é o cookie ou o
// Bearer deste request. As Variables expostas às rotas continuam as mesmas de
// antes, então nenhum router precisou mudar.
export const requireSession = createMiddleware<AuthedEnv>(async (c, next) => {
  // O tipo gerado pelo `wrangler types` para um service binding é genérico
  // (não enxerga o código do outro Worker); o contrato real vem do auth-sdk.
  const login = c.env.CQN_LOGIN as unknown as CqnLoginBinding;
  const result = await lookupCqnSession(login, c.req.raw.headers, CQN_APP);

  // Renovação do cookie de sessão/cache (Domain=.cqn.xyz.br) emitida pelo
  // login — sem repassar, o cache venceria e toda validação iria ao D1 dele.
  for (const setCookie of result.setCookies) {
    c.header("Set-Cookie", setCookie, { append: true });
  }

  if (result.status !== "ok") {
    if (result.status === "unknown_app") {
      console.error(`cqn-login não conhece o app "${CQN_APP}" — conferir apps.ts do cqn-login`);
    }
    const { status, body } = sessionErrorResponse(result.status);
    return c.json(body, status);
  }

  const { user } = result;

  // Backstop pra rotas que fazem chamada a API externa por request (busca/
  // descobrir de TMDB, Google Books) — sem isso, um bug de loop no front ou
  // uma conta comprometida martela a cota compartilhada dessas APIs sem nada
  // barrando. Por userId, não por IP (já autenticado aqui).
  const { success } = await c.env.API_RATE_LIMITER.limit({ key: user.id });
  if (!success) {
    return c.json({ error: "rate_limited" }, 429);
  }

  // Mantém a linha local de `user` (alvo das FKs de todas as tabelas de
  // domínio e fonte do perfil público) igual ao cqn-login. Só escreve quando
  // algo mudou — ver user-mirror.ts.
  await syncUserMirror(c.env, user);

  c.set("userId", user.id);
  c.set("userEmail", user.email);
  c.set("userName", user.name);
  c.set("username", user.username ?? "");
  c.set("displayUsername", user.displayUsername ?? "");
  await next();
});
