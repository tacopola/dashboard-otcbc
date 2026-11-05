import {
  APP_NAME,
  button,
  emailLayout,
  escapeHtml,
  linkFallback,
  note,
  paragraph,
} from "./email-layout";
import { sendEmail } from "./email.client";

// Account emails: invite, password reset, password changed, account locked.
// Links are built from APP_URL, never from the request

interface AccountEmail {
  subject: string;
  heading: string;
  intro: string[];
  link?: { href: string; label: string };
  // Shown in a grey box under the button
  security: string;
}

const FOOTER_NOTE = `You received this because of activity on your ${APP_NAME} account.`;

function html(e: AccountEmail) {
  return emailLayout({
    preheader: e.intro[0],
    heading: e.heading,
    body: [
      ...e.intro.map((p) => paragraph(escapeHtml(p))),
      ...(e.link ? [button(e.link.href, e.link.label), linkFallback(e.link.href)] : []),
      note(escapeHtml(e.security)),
    ].join(""),
    footerNote: FOOTER_NOTE,
  });
}

function text(e: AccountEmail) {
  return [
    ...e.intro,
    ...(e.link ? [`${e.link.label}: ${e.link.href}`] : []),
    e.security,
    `— ${APP_NAME}`,
  ].join("\n\n");
}

// Errors are logged, not thrown: the account change itself has already worked
async function send(to: string, e: AccountEmail) {
  try {
    await sendEmail({ to, subject: e.subject, text: text(e), html: html(e) });
    return true;
  } catch (err) {
    console.error(`[auth-email] failed to email ${to}:`, (err as Error).message);
    return false;
  }
}

export function sendInvite(to: string, link: string) {
  return send(to, {
    subject: `You're invited to the ${APP_NAME}`,
    heading: "Set up your account",
    intro: [
      `An account has been created for you on the ${APP_NAME}, where Ong Teng Chong tracks certificates, work passes and equipment inspections.`,
      "Choose your password to get started. You'll sign in with this email address.",
    ],
    link: { href: link, label: "Choose your password" },
    security:
      "This link works once and expires in 72 hours. If you weren't expecting this invitation, you can ignore this email.",
  });
}

export function sendPasswordReset(to: string, link: string) {
  return send(to, {
    subject: `Reset your ${APP_NAME} password`,
    heading: "Reset your password",
    intro: ["We received a request to reset the password for this account."],
    link: { href: link, label: "Choose a new password" },
    security:
      "This link works once and expires in 30 minutes. If you didn't ask for it, ignore this email: your password stays the same.",
  });
}

export function sendPasswordChanged(to: string, forgotLink: string) {
  return send(to, {
    subject: `Your ${APP_NAME} password was changed`,
    heading: "Your password was changed",
    intro: [
      "The password for this account was just changed, and every device signed in to it was signed out.",
    ],
    link: { href: forgotLink, label: "This wasn't me: reset my password" },
    security:
      "If you made this change, you don't need to do anything. If not, reset your password now and tell IT.",
  });
}

export function sendAccountLocked(to: string, minutes: number, forgotLink: string) {
  return send(to, {
    subject: `Your ${APP_NAME} account is locked for ${minutes} minutes`,
    heading: `Your account is locked for ${minutes} minutes`,
    intro: [
      `There were several failed sign-in attempts on this account, so it's locked for ${minutes} minutes to protect it.`,
      "You can sign in again once the lock ends, or reset your password now to unlock it straight away.",
    ],
    link: { href: forgotLink, label: "Reset my password" },
    security: "If these attempts weren't you, reset your password and tell IT.",
  });
}
