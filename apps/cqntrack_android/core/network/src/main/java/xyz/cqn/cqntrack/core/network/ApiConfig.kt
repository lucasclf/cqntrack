package xyz.cqn.cqntrack.core.network

/**
 * Mesmo backend do web/Capacitor (apps/cqntrack_be) — não é um domínio novo.
 * Sem variação por build type por enquanto (o backend só tem produção, ver
 * CLAUDE.md "só produção por enquanto"); quando existir um ambiente de dev
 * do backend, isso vira BuildConfig por variant em vez de constante fixa.
 */
object ApiConfig {
    const val BASE_URL = "https://api.track.cqn.xyz.br"

    /**
     * Login central (cqn-login): cadastro, login, senha e sessão saíram do
     * backend do tracker e moram aqui. O token Bearer emitido por ele é aceito
     * pelo BASE_URL acima (o backend valida a sessão perguntando ao login).
     */
    const val AUTH_BASE_URL = "https://login.cqn.xyz.br"

    /**
     * Para onde o link de confirmação de e-mail leva depois do clique (abre no
     * navegador do celular, não no app). Mesmo destino do cadastro pelo site.
     */
    const val SIGNUP_CALLBACK_URL = "https://tracker.cqn.xyz.br/login?verified=1"
}
