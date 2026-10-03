import { env } from "../../config/env";

// Sent over Resend's HTTPS API rather than SMTP — cloud providers commonly
// block outbound SMTP ports (25/465/587) by default on new droplets, but
// plain HTTPS on 443 is never restricted.
export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend API error ${res.status}: ${await res.text()}`);
  }
}
