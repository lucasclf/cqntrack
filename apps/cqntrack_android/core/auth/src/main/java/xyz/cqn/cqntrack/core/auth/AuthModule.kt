package xyz.cqn.cqntrack.core.auth

import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import retrofit2.Retrofit
import xyz.cqn.cqntrack.core.network.ApiConfig
import xyz.cqn.cqntrack.core.network.TokenProvider
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class AuthBindsModule {
    @Binds
    @Singleton
    abstract fun bindTokenStorage(impl: EncryptedTokenStorage): TokenStorage

    @Binds
    @Singleton
    abstract fun bindTokenProvider(impl: EncryptedTokenStorage): TokenProvider
}

@Module
@InstallIn(SingletonComponent::class)
object AuthProvidesModule {
    /**
     * Mesmo Retrofit/OkHttp do resto do app (mesmo AuthInterceptor com o
     * Bearer, mesmo Json), só trocando o host para o login central: as rotas
     * de autenticação agora são do cqn-login, não do backend do tracker.
     */
    @Provides
    @Singleton
    fun provideAuthApi(retrofit: Retrofit): AuthApi =
        retrofit.newBuilder()
            .baseUrl(ApiConfig.AUTH_BASE_URL)
            .build()
            .create(AuthApi::class.java)
}
