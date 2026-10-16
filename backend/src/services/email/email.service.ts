import { Resend } from "resend";

const FROM_EMAIL = "ViceDrift <noreply@vicedrift.com>";

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error(
      "Missing required environment variable: RESEND_API_KEY"
    );
  }

  return new Resend(apiKey);
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail(
  input: SendEmailInput
): Promise<void> {
  const resend = getResendClient();

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to: input.to,
    subject: input.subject,
    html: input.html,
    ...(input.text ? { text: input.text } : {}),
  });

  if (error) {
    throw new Error(`Resend email delivery failed: ${error.message}`);
  }

  if (!data?.id) {
    throw new Error("Resend did not return an email ID.");
  }
}
