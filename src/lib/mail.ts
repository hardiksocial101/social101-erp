import "server-only";

import nodemailer from "nodemailer";

export type MailAttachment = { filename: string; content: Buffer; contentType: string };

/** Email stays off until a sending mailbox is set in the hosting environment variables. */
export function mailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function appLink(path: string) {
  const base = process.env.APP_URL?.replace(/\/+$/, "");
  return base ? `${base}${path}` : null;
}

export async function sendMail(mail: { to: string; subject: string; text: string; attachments?: MailAttachment[] }) {
  if (!mailConfigured()) return false;
  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    ...mail,
    // Line breaks in a subject could add headers.
    subject: mail.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
  });
  return true;
}
