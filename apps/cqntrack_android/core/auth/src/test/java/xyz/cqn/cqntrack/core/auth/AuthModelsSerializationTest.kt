package xyz.cqn.cqntrack.core.auth

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import xyz.cqn.cqntrack.core.network.NetworkModule

/**
 * Serializa os bodies de autenticação com o MESMO Json do app (NetworkModule.provideJson),
 * que não envia valores padrão. Garante que campos que o servidor precisa receber não somem
 * em silêncio — foi o que aconteceu com revokeOtherSessions até a v1.6.0.
 */
class AuthModelsSerializationTest {

    private val json = NetworkModule.provideJson()

    private fun encode(value: String): JsonObject = json.parseToJsonElement(value).jsonObject

    @Test
    fun `troca de senha sempre envia revokeOtherSessions`() {
        val body = encode(
            json.encodeToString(
                ChangePasswordRequestDto("novaSenha123", "senhaAtual123", revokeOtherSessions = true),
            ),
        )

        assertTrue("revokeOtherSessions" in body, "revokeOtherSessions precisa ir no JSON")
        assertEquals(true, body["revokeOtherSessions"]?.jsonPrimitive?.boolean)
    }

    @Test
    fun `cadastro sempre envia callbackURL`() {
        val body = encode(
            json.encodeToString(
                SignUpRequest("Nome", "usuario", "a@b.dev", "senha12345", "https://exemplo/cb"),
            ),
        )

        assertEquals("https://exemplo/cb", body["callbackURL"]?.jsonPrimitive?.content)
    }
}
