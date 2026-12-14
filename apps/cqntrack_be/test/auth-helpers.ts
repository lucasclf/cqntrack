import type { CqnUser } from "@cqn/auth-sdk";
import type { Hono } from "hono";
import { createDb } from "../src/db/client";
import { user } from "../src/db/schema";

// A autenticação agora é do cqn-login. Nos testes, o binding CQN_LOGIN aponta
// para test/fake-cqn-login.js, que aceita uma "sessão" que é o próprio usuário
// em base64 — no cookie abaixo ou como Bearer. Ver vitest.config.ts.
export const FAKE_SESSION_COOKIE = "cqn_test_session";

export interface FakeSessionOptions {
  // Faz o login falso responder "forbidden" (sem acesso ao app).
  forbidden?: boolean;
  // Faz o login falso devolver um Set-Cookie de renovação.
  refreshCookie?: boolean;
}

function encode(value: unknown): string {
  return encodeURIComponent(btoa(JSON.stringify(value)));
}

// Credenciais (cookie e Bearer) para um usuário qualquer, sem tocar no banco.
export function fakeSessionFor(cqnUser: CqnUser, options: FakeSessionOptions = {}) {
  const token = encode({ user: cqnUser, ...options });
  return { cookie: `${FAKE_SESSION_COOKIE}=${token}`, token };
}

export function buildTestUser(overrides: Partial<CqnUser> = {}): CqnUser {
  const suffix = crypto.randomUUID();
  const username = `teste_${suffix.slice(0, 8)}`;
  return {
    id: `u_${suffix.replaceAll("-", "")}`,
    email: `teste-${suffix}@cqntrack.dev`,
    emailVerified: true,
    name: "Teste",
    username,
    displayUsername: username,
    image: null,
    ...overrides,
  };
}

// Cria um usuário único e devolve o cookie de sessão (e o Bearer) prontos pra
// testar rotas protegidas. Também grava a linha do espelho local de `user`
// direto no banco — o mesmo estado de um usuário migrado do login antigo.
// (A assinatura com `app` é mantida para não mexer em todos os testes.)
export async function createAuthenticatedUser(
  _app: Hono<{ Bindings: Env }>,
  env: Env,
  options: FakeSessionOptions & { mirror?: boolean } = {},
): Promise<{
  cookie: string;
  token: string;
  email: string;
  username: string;
  id: string;
  user: CqnUser;
}> {
  const testUser = buildTestUser();
  if (options.mirror !== false) {
    await createDb(env).insert(user).values({
      id: testUser.id,
      name: testUser.name,
      email: testUser.email,
      emailVerified: testUser.emailVerified,
      image: testUser.image,
      username: testUser.username,
      displayUsername: testUser.displayUsername,
    });
  }
  const { cookie, token } = fakeSessionFor(testUser, options);
  return {
    cookie,
    token,
    email: testUser.email,
    username: testUser.username!,
    id: testUser.id,
    user: testUser,
  };
}
