-- Fase 3 da migração para o cqn-login (login central de *.cqn.xyz.br):
-- sessão, conta (hash de senha) e verificação de e-mail moram no cqn-login-db
-- desde a Fase 2. A tabela `user` continua aqui como espelho (alvo das FKs).
-- Rollback: D1 Time Travel (restauração a um ponto no tempo, 7 dias no Free).
DROP TABLE `account`;--> statement-breakpoint
DROP TABLE `session`;--> statement-breakpoint
DROP TABLE `verification`;