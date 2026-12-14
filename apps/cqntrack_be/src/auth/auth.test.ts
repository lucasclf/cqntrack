// Autenticação do cqntrack depois da migração para o cqn-login.
//
// Cadastro, senha, confirmação de e-mail e rate limit de login agora são
// responsabilidade do cqn-login e são testados lá (cqn-login/apps/login_be/
// src/auth/auth.test.ts — testes portados deste arquivo). Aqui fica o que
// continua sendo do cqntrack:
// - requireSession: valida a sessão perguntando ao login (RPC por Service
//   Binding; nos testes, test/fake-cqn-login.js faz esse papel);
// - espelho local de `user` (user-mirror.ts);
// - repasse de /api/auth/* para o login (transição; ver app.ts).
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { buildTestUser, createAuthenticatedUser, fakeSessionFor } from "../../test/auth-helpers";
import { app } from "../app";
import { createDb } from "../db/client";
import { user } from "../db/schema";

async function readMirror(id: string) {
  const [row] = await createDb(env).select().from(user).where(eq(user.id, id));
  return row;
}

describe("requireSession (sessão validada pelo cqn-login)", () => {
  it("sem cookie nem Bearer retorna 401", async () => {
    const res = await app.request("/api/me", undefined, env);

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it("sessão inválida retorna 401", async () => {
    const res = await app.request("/api/me", { headers: { cookie: "cqn_test_session=lixo" } }, env);

    expect(res.status).toBe(401);
  });

  it("cookie válido: /api/me devolve o usuário do login", async () => {
    const testUser = await createAuthenticatedUser(app, env);

    const res = await app.request("/api/me", { headers: { cookie: testUser.cookie } }, env);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      id: testUser.id,
      email: testUser.email,
      name: "Teste",
      username: testUser.username,
      displayUsername: testUser.username,
    });
  });

  it("Bearer (app Android) autentica do mesmo jeito, sem cookie", async () => {
    const testUser = await createAuthenticatedUser(app, env);

    const res = await app.request(
      "/api/me",
      { headers: { Authorization: `Bearer ${testUser.token}` } },
      env,
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({ email: testUser.email });
  });

  it("conta sem acesso ao cqntrack (forbidden no login) retorna 403", async () => {
    const testUser = await createAuthenticatedUser(app, env, { forbidden: true });

    const res = await app.request("/api/me", { headers: { cookie: testUser.cookie } }, env);

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: "forbidden" });
  });

  it("repassa o Set-Cookie de renovação emitido pelo login", async () => {
    const testUser = await createAuthenticatedUser(app, env, { refreshCookie: true });

    const res = await app.request("/api/me", { headers: { cookie: testUser.cookie } }, env);

    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("better-auth.session_data=renovado");
  });
});

describe("espelho local de user", () => {
  it("cria a linha na primeira request de uma conta nova do login", async () => {
    const newUser = buildTestUser({ name: "Conta Nova" });
    const { cookie } = fakeSessionFor(newUser);
    expect(await readMirror(newUser.id)).toBeUndefined();

    const res = await app.request("/api/me", { headers: { cookie } }, env);

    expect(res.status).toBe(200);
    expect(await readMirror(newUser.id)).toMatchObject({
      name: "Conta Nova",
      email: newUser.email,
      username: newUser.username,
      emailVerified: true,
    });
  });

  it("atualiza quando o login traz dados novos (ex.: nome e avatar trocados)", async () => {
    const testUser = await createAuthenticatedUser(app, env);
    const changed = { ...testUser.user, name: "Nome Novo", image: "https://img.example/a.png" };

    await app.request("/api/me", { headers: { cookie: fakeSessionFor(changed).cookie } }, env);

    expect(await readMirror(testUser.id)).toMatchObject({
      name: "Nome Novo",
      image: "https://img.example/a.png",
    });
  });

  it("não escreve nada quando os dados não mudaram (cota de escrita do D1)", async () => {
    const testUser = await createAuthenticatedUser(app, env);
    const old = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await createDb(env).update(user).set({ updatedAt: old }).where(eq(user.id, testUser.id));
    const before = await readMirror(testUser.id);

    await app.request("/api/me", { headers: { cookie: testUser.cookie } }, env);
    await app.request("/api/me", { headers: { cookie: testUser.cookie } }, env);

    // $onUpdate do updatedAt mudaria esse valor em qualquer UPDATE.
    expect((await readMirror(testUser.id))?.updatedAt).toEqual(before?.updatedAt);
  });
});

describe("repasse de /api/auth/* para o cqn-login (transição)", () => {
  it("POST mantém caminho, corpo e headers da resposta (ex.: token do app Android antigo)", async () => {
    const body = JSON.stringify({ email: "a@b.dev", password: "x" });

    const res = await app.request(
      "/api/auth/sign-in/email",
      { method: "POST", headers: { "Content-Type": "application/json" }, body },
      env,
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("set-auth-token")).toBe("token-do-login-falso");
    await expect(res.json()).resolves.toMatchObject({
      forwardedBy: "fake-cqn-login",
      method: "POST",
      path: "/api/auth/sign-in/email",
      body,
    });
  });

  it("GET mantém a query (ex.: link de verificação de e-mail antigo)", async () => {
    const res = await app.request(
      "/api/auth/verify-email?token=abc&callbackURL=%2Fx",
      undefined,
      env,
    );

    await expect(res.json()).resolves.toMatchObject({
      method: "GET",
      path: "/api/auth/verify-email",
      search: "?token=abc&callbackURL=%2Fx",
    });
  });

  it("rotas fora de /api/auth não são repassadas", async () => {
    const res = await app.request("/api/health", undefined, env);

    await expect(res.json()).resolves.toEqual({ status: "ok" });
  });
});
