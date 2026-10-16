import "dotenv/config";

function requireEnv(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}`
    );
  }

  return value;
}

export const env = {
  OPENAI_API_KEY: requireEnv("OPENAI_API_KEY"),
  DATABASE_URL: requireEnv("DATABASE_URL"),
  JWT_SECRET: requireEnv("JWT_SECRET"),
  STRIPE_SECRET_KEY: requireEnv("STRIPE_SECRET_KEY"),
  STRIPE_WEBHOOK_SECRET: requireEnv("STRIPE_WEBHOOK_SECRET"),

  FIRECRAWL_API_KEY:
    process.env.FIRECRAWL_API_KEY?.trim(),

  FRONTEND_URL: requireEnv("FRONTEND_URL"),

  PORT: Number(process.env.PORT ?? 3333),
};