// Espelho local dos usuários do cqn-login (login central de *.cqn.xyz.br).
//
// Mesmos ids e colunas do cqn-login; é o alvo das FKs de todas as tabelas de
// domínio e a fonte do perfil público. NÃO é a fonte da verdade: é mantida por
// src/auth/user-mirror.ts a cada request autenticada. Sessão, conta (senha) e
// verificação de e-mail não existem mais aqui — moram no cqn-login.
import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  username: text("username").unique(),
  displayUsername: text("display_username"),
});
