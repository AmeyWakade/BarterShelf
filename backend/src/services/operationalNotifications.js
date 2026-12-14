import { sendTransactionalEmail } from './email.js';

export async function notifyDeletionRequest(request) {
  await sendTransactionalEmail({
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
}
