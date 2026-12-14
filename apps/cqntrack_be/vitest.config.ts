import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrationsPath = path.join(import.meta.dirname, "drizzle");
  const migrations = await readD1Migrations(migrationsPath);

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations },
          // Faz o papel do cqn-login nos testes (bindings CQN_LOGIN e
          // CQN_LOGIN_HTTP do wrangler.toml apontam pro serviço "cqn-login").
          // O login real tem os próprios testes no repositório cqn-login.
          workers: [
            {
              name: "cqn-login",
              modules: true,
              scriptPath: "./test/fake-cqn-login.js",
              compatibilityDate: "2026-08-06",
            },
          ],
        },
      }),
    ],
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
    },
  };
});
