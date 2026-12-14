// Worker auxiliar SÓ DE TESTE que faz o papel do cqn-login (ver vitest.config.ts).
// O cqn-login real tem os próprios testes (cqn-login/apps/login_be); aqui só
// importa o contrato do RPC AuthService.getSession e o repasse de /api/auth/*.
//
// A "sessão" falsa é o próprio usuário serializado em base64 (criada por
// test/auth-helpers.ts), aceita tanto no cookie FAKE_SESSION_COOKIE quanto no
// header Authorization: Bearer — sem banco nenhum.
/* global atob, URL, Response -- globais do runtime de Workers (arquivo .js fica fora do bloco de globals do ESLint) */
import { WorkerEntrypoint } from "cloudflare:workers";

const FAKE_SESSION_COOKIE = "cqn_test_session";

function decode(value) {
  try {
    return JSON.parse(atob(decodeURIComponent(value)));
  } catch {
    return null;
  }
}

function readSession(input) {
  const auth = input.authorization ?? "";
  if (auth.startsWith("Bearer ")) return decode(auth.slice("Bearer ".length));
  const match = new RegExp(`(?:^|;\\s*)${FAKE_SESSION_COOKIE}=([^;]+)`).exec(input.cookie ?? "");
  return match ? decode(match[1]) : null;
}

export class AuthService extends WorkerEntrypoint {
  async getSession(input, app) {
    if (app !== "cqntrack") return { status: "unknown_app", setCookies: [] };

    const session = readSession(input);
    if (!session?.user) return { status: "unauthenticated", setCookies: [] };

    const setCookies = session.refreshCookie
      ? ["better-auth.session_data=renovado; Domain=.cqn.xyz.br; Path=/; HttpOnly; Secure"]
      : [];
    if (session.forbidden) return { status: "forbidden", setCookies };

    return {
      status: "ok",
      user: session.user,
      session: { id: `s-${session.user.id}`, expiresAt: "2099-01-01T00:00:00.000Z" },
      role: "member",
      setCookies,
    };
  }
}

// Lado HTTP (binding CQN_LOGIN_HTTP): devolve o que recebeu, para os testes
// conferirem que o repasse de /api/auth/* manteve método, caminho, query e corpo.
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const body = request.method === "GET" ? null : await request.text();
    return Response.json(
      {
        forwardedBy: "fake-cqn-login",
        method: request.method,
        path: url.pathname,
        search: url.search,
        body,
      },
      { headers: { "set-auth-token": "token-do-login-falso" } },
    );
  },
};
