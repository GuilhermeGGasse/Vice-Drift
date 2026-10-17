
import { createHash, randomBytes } from "node:crypto";

import { env } from "../../src/config/env.js";
import { sendEmail } from "../../src/services/email/email.service.js";
import { findUserByEmail } from "./user.repository.js";
import { hashPassword } from "./password.js";
import {
  consumePasswordResetTokenAndUpdatePassword,
  createPasswordResetToken,
  invalidateUnusedPasswordResetTokens,
} from "./password-reset.repository.js";

const PASSWORD_RESET_TOKEN_BYTES = 32;
const PASSWORD_RESET_TOKEN_EXPIRATION_MINUTES = 30;

export async function requestPasswordReset(
  emailInput: string,
): Promise<void> {
  const email = emailInput.trim().toLowerCase();

  if (!email) {
    return;
  }

  const user = await findUserByEmail(email);

  // Não revela se o e-mail está cadastrado.
  if (!user) {
    return;
  }

  const rawToken = randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString("hex");

  const tokenHash = createHash("sha256")
    .update(rawToken)
    .digest("hex");

  const expiresAt = new Date(
    Date.now() + PASSWORD_RESET_TOKEN_EXPIRATION_MINUTES * 60 * 1000,
  );

  await invalidateUnusedPasswordResetTokens(user.id);

  await createPasswordResetToken({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  const resetUrl = new URL("/reset-password", env.FRONTEND_URL);
  resetUrl.searchParams.set("token", rawToken);

  const safeResetUrl = escapeHtml(resetUrl.toString());

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #202020;">
      <h1 style="font-size: 24px;">Redefinição de senha</h1>
      <p>Recebemos uma solicitação para redefinir a senha da sua conta ViceDrift.</p>
      <p>Para escolher uma nova senha, utilize o botão abaixo:</p>
      <p style="margin: 28px 0;">
        <a
          href="${safeResetUrl}"
          style="background: #6d28d9; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; display: inline-block;"
        >Redefinir minha senha</a>
      </p>
      <p>Este link expira em 30 minutos e só pode ser utilizado uma vez.</p>
      <p>Se você não solicitou a redefinição, ignore esta mensagem. Sua senha atual não será alterada por este e-mail.</p>
      <p>Equipe ViceDrift</p>
    </div>
  `;

  const text = [
    "Redefinição de senha — ViceDrift",
    "",
    "Recebemos uma solicitação para redefinir a senha da sua conta.",
    `Acesse este link para escolher uma nova senha: ${resetUrl.toString()}`,
    "",
    "O link expira em 30 minutos e só pode ser utilizado uma vez.",
    "Se você não solicitou a redefinição, ignore esta mensagem.",
  ].join("\n");

  await sendEmail({
    to: user.email,
    subject: "Redefinição de senha — ViceDrift",
    html,
    text,
  });
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<boolean> {
  if (!token || !newPassword || newPassword.length < 8) {
    return false;
  }

  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const newPasswordHash = await hashPassword(newPassword);

  return consumePasswordResetTokenAndUpdatePassword(
    tokenHash,
    newPasswordHash,
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
