import type { CqnUser } from "@cqn/auth-sdk";
import { eq } from "drizzle-orm";
import { createDb } from "../db/client";
import { user } from "../db/schema";

// Espelho local do usuário do cqn-login.
//
// O D1 não tem FK entre bancos, e as tabelas de domínio do cqntrack (jogos,
// séries, filmes, livros, mangá, atividade, social…) apontam para `user.id`.
// A tabela `user` daqui continua existindo com os MESMOS ids do cqn-login, mas
// deixou de ser a fonte da verdade: nome, username, avatar e e-mail vêm do
// login a cada request autenticada e são copiados para cá.
//
// Premissa do plano gratuito: a cota de linhas escritas no D1 (100k/dia) é da
// conta toda. Por isso a regra é ler (1 linha, pela PK) e só escrever quando
// algo de fato mudou — o caso normal é zero escrita.
const MIRRORED_FIELDS = [
  "name",
  "email",
  "emailVerified",
  "image",
  "username",
  "displayUsername",
] as const;

type MirroredFields = Pick<typeof user.$inferInsert, (typeof MIRRORED_FIELDS)[number]>;

function toMirror(cqnUser: CqnUser): MirroredFields {
  return {
    name: cqnUser.name,
    email: cqnUser.email,
    emailVerified: cqnUser.emailVerified,
    image: cqnUser.image,
    username: cqnUser.username,
    displayUsername: cqnUser.displayUsername,
  };
}

export async function syncUserMirror(env: Env, cqnUser: CqnUser): Promise<void> {
  const db = createDb(env);
  const next = toMirror(cqnUser);

  const [current] = await db
    .select({
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      username: user.username,
      displayUsername: user.displayUsername,
    })
    .from(user)
    .where(eq(user.id, cqnUser.id));

  if (!current) {
    // Conta criada no cqn-login depois da migração: primeira vez aqui.
    await db
      .insert(user)
      .values({ id: cqnUser.id, ...next })
      .onConflictDoNothing();
    return;
  }

  const changed = MIRRORED_FIELDS.some(
    (field) => (current[field] ?? null) !== (next[field] ?? null),
  );
  if (changed) {
    await db.update(user).set(next).where(eq(user.id, cqnUser.id));
  }
}
