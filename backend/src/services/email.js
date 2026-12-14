const BREVO_SEND_URL = 'https://api.brevo.com/v3/smtp/email';

function emailConfig() {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'BarterShelf';
  const replyToEmail = process.env.SUPPORT_EMAIL?.trim();
  if (!apiKey || !senderEmail || !replyToEmail) {
    const error = new Error('Email delivery is not configured.');
    error.code = 'EMAIL_CONFIG_MISSING';
    throw error;
  }
  return { apiKey, senderEmail, senderName, replyToEmail };
}

export async function sendTransactionalEmail({ to, subject, text }) {
  const { apiKey, senderEmail, senderName, replyToEmail } = emailConfig();
  const response = await fetch(BREVO_SEND_URL, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'api-key': apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: to }],
      replyTo: { email: replyToEmail, name: 'BarterShelf Support' },
      subject,
      textContent: text,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const error = new Error(`Brevo email API returned HTTP ${response.status}.`);
    error.code = `BREVO_HTTP_${response.status}`;
    error.responseCode = response.status;
    throw error;
  }

  return response.json();
}
