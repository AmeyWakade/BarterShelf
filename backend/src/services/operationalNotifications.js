import nodemailer from 'nodemailer';

function getTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.MAIL_FROM;

  if (!host || !user || !pass || !from || !process.env.SUPPORT_EMAIL) {
    throw new Error('Support email notifications are not configured.');
  }

  return {
    from,
    transport: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    }),
  };
}

export async function notifyDeletionRequest(request) {
  const { from, transport } = getTransport();
  try {
    await transport.sendMail({
      from,
      to: process.env.SUPPORT_EMAIL,
      subject: 'BarterShelf account deletion request',
      text: [
        'A web account deletion request is waiting for identity verification.',
        '',
        `Request ID: ${request.id}`,
        `Account email supplied: ${request.email}`,
        `Submitted: ${request.createdAt.toISOString()}`,
        '',
        'Do not delete an account based only on the submitted email address. Verify ownership first, then follow the BarterShelf operations runbook.',
      ].join('\n'),
    });
  } finally {
    transport.close();
  }
}
