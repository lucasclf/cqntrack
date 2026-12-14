import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";

// Login central (cqn-login): login.cqn.xyz.br em produção, localhost:8788 no
// dev (ver vite.config.ts). O fallback para a URL da API só vale nos testes.
const AUTH_BASE_URL = import.meta.env.VITE_AUTH_BASE_URL || import.meta.env.VITE_API_BASE_URL || "";

export const authClient = createAuthClient({
  baseURL: AUTH_BASE_URL,
  plugins: [usernameClient()],
});
