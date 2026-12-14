// Worker auxiliar SÓ DE TESTE que faz o papel do cqn-login (ver vitest.config.ts).
// O cqn-login real tem os próprios testes (cqn-login/apps/login_be); aqui só
// importa o contrato do RPC AuthService.getSession.
//
// A "sessão" falsa é o próprio usuário serializado em base64 (criada por
// test/auth-helpers.ts), aceita tanto no cookie FAKE_SESSION_COOKIE quanto no
// header Authorization: Bearer — sem banco nenhum.
/* global atob, Response -- globais do runtime de Workers (arquivo .js fica fora do bloco de globals do ESLint) */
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

// O tracker só fala com o login pelo RPC acima; o lado HTTP não é usado.
export default {
  async fetch() {
    return new Response("not found", { status: 404 });
  },
};
