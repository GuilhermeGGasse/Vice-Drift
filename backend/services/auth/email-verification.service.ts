
import { createHash, randomBytes } from "node:crypto";

import { env } from "../../src/config/env.js";
import { sendEmail } from "../../src/services/email/email.service.js";
import { findUserByEmail } from "./user.repository.js";
import {
  consumeEmailVerificationToken,
  createEmailVerificationToken,
  invalidateUnusedEmailVerificationTokens,
} from "./email-verification.repository.js";

const EMAIL_VERIFICATION_TOKEN_BYTES = 32;
const EMAIL_VERIFICATION_TOKEN_EXPIRATION_HOURS = 24;

export async function sendEmailVerification(
  user: { id: string; email: string; name: string | null },
  plan?: "starter" | "pro",
): Promise<void> {
  const rawToken = randomBytes(EMAIL_VERIFICATION_TOKEN_BYTES).toString("hex");

  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  const expiresAt = new Date(
    Date.now() + EMAIL_VERIFICATION_TOKEN_EXPIRATION_HOURS * 60 * 60 * 1000,
  );

  await invalidateUnusedEmailVerificationTokens(user.id);

  await createEmailVerificationToken({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  const verificationUrl = new URL("/verify-email", env.FRONTEND_URL);
  verificationUrl.searchParams.set("token", rawToken);

  if (plan === "starter" || plan === "pro") {
    verificationUrl.searchParams.set("plan", plan);
  }

  const safeVerificationUrl = escapeHtml(verificationUrl.toString());
  const greeting = user.name
    ? `Olá, ${escapeHtml(user.name)}!`
    : "Olá!";

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #202020;">
      <h1 style="font-size: 24px;">Confirme seu e-mail</h1>
      <p>${greeting}</p>
      <p>Obrigado por criar sua conta ViceDrift.</p>
      <p>Para confirmar seu endereço de e-mail e ativar sua conta, clique no botão abaixo:</p>
      <p style="margin: 28px 0;">
        <a
          href="${safeVerificationUrl}"
          style="background: #6d28d9; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; display: inline-block;"
        >Confirmar meu e-mail</a>
      </p>
      <p>Este link expira em 24 horas e só pode ser utilizado uma vez.</p>
      
<p>Se você não criou uma conta ViceDrift, ignore esta mensagem.</p>
<p>Se precisar de ajuda ou tiver algum problema com seu cadastro, entre em contato conosco pelo e-mail <a href="mailto:support@vicedrift.com">support@vicedrift.com</a>. Teremos prazer em ajudar.</p>
<p>Equipe ViceDrift</p>

    </div>
  `;

  const text = [
    "Confirme seu e-mail — ViceDrift",
    "",
    user.name ? `Olá, ${user.name}!` : "Olá!",
    "Obrigado por criar sua conta ViceDrift.",
    "",
    `Confirme seu endereço de e-mail acessando: ${verificationUrl.toString()}`,
    "",
    "Este link expira em 24 horas e só pode ser utilizado uma vez.",
    "Se você não criou uma conta ViceDrift, ignore esta mensagem.",
    "Se precisar de ajuda ou tiver algum problema com seu cadastro, entre em contato conosco pelo e-mail support@vicedrift.com. Teremos prazer em ajudar.",
  ].join("\n");

  await sendEmail({
    to: user.email,
    subject: "Confirme seu e-mail — ViceDrift",
    html,
    text,
  });
}

export async function verifyEmail(token: string): Promise<boolean> {
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    return false;
  }

  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  return consumeEmailVerificationToken(tokenHash);
}

export async function resendEmailVerification(
  emailInput: string,
): Promise<void> {
  const email = emailInput.trim().toLowerCase();

  if (!email) {
    return;
  }

  const user = await findUserByEmail(email);

  if (!user || user.emailVerifiedAt) {
    return;
  }

  await sendEmailVerification({
    id: user.id,
    email: user.email,
    name: user.name,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
