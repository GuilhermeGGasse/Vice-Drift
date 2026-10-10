import type {
  FastifyReply,
  FastifyRequest,
} from "fastify";

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // 1. Verifica se o token veio via query string (?token=...)
    const query = request.query as { token?: string };
    if (query && query.token) {
      // Injeta temporariamente no cabeçalho Authorization para que o jwtVerify aceite
      request.headers.authorization = `Bearer ${query.token}`;
    }

    // 2. Executa a validação padrão do Fastify JWT
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({
      error: "Unauthorized.",
    });
  }
}