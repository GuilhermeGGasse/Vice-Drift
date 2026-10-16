import { sendEmail } from "../src/services/email/email.service.js";

async function main() {
  const to = process.argv[2];

  if (!to) {
    throw new Error("Informe o e-mail destinatário.");
  }

  await sendEmail({
    to,
    subject: "Teste de envio — ViceDrift",
    html: `
      <h1>ViceDrift</h1>
      <p>Este é um e-mail de teste do serviço de envio.</p>
      <p>Se você recebeu esta mensagem, o envio foi aceito pelo Resend.</p>
    `,
    text: [
      "ViceDrift",
      "",
      "Este é um e-mail de teste do serviço de envio.",
      "Se você recebeu esta mensagem, o envio foi aceito pelo Resend.",
    ].join("\n"),
  });

  console.log("Solicitação de envio aceita pelo Resend.");
}

main().catch((error) => {
  console.error("Falha no teste de e-mail:", error.message);
  process.exitCode = 1;
});
