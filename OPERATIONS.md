# BarterShelf Operations Runbook

This runbook covers account deletion requests, database recovery, and service/subscription monitoring for the first India launch.

## Ownership

- **Primary operator:** the person who controls `bartershelfworks@gmail.com` and the production Atlas, Render, Expo, and RevenueCat accounts. This is the contact for deletion requests and incident alerts.
- **Backup operator:** not assigned yet. Before launch, name one trusted backup person, give them individual least-privilege access to the dashboards, and verify that they can receive alerts. Do not share passwords.
- **Support mailbox:** `bartershelfworks@gmail.com`. Check it each business day. Decide and publish a response-time target before launch; do not promise one until it is staffed.

## Account deletion requests

### What the app does

- In-app deletion requires the user to be signed in and deletes the account and associated BarterShelf records. Listing photos are removed from image storage before the database transaction, so a media-storage failure leaves the account intact for retry.
- The public `/delete-account` form stores a `DeletionRequest` record with status `pending` and emails the supplied address to the support mailbox. The public response does not reveal whether an account exists.
- Email notification failure does not discard the database request. The backend logs the request ID, error name, and safe provider status/code; find pending requests in the MongoDB `deletionrequests` collection.
- A web request is not itself authorization to delete an account. Verify ownership before taking action. Never delete a user based only on an email address typed into the public form.

### Daily handling

1. Check the support mailbox for deletion requests and support messages.
2. For each deletion request, verify that the requester controls the account email using a reply to that mailbox or another approved verification method. Do not ask for passwords or one-time codes.
3. If the requester can sign in, direct them to **Profile → Delete account** to complete deletion themselves. Explain that deleting their BarterShelf account does not cancel Google Play billing; they must cancel the vendor subscription separately in Play Store → Payments & subscriptions → Subscriptions.
4. If they cannot sign in, verify control of the account email, then use **Profile → Account deletion requests** as an administrator: mark the request verified, then choose **Delete account**. Reject only invalid or unverified requests. The action removes the account and associated records and marks the request completed.
5. Record only the minimum verification evidence needed to prevent duplicate work, and follow the published retention policy. The deletion-request email remains in the admin queue after resolution until a retention period is configured.
6. Reply to the requester from the support mailbox when the request is completed or cannot be completed, including the reason and next step.

**Outstanding launch gap:** the request queue has an authenticated admin verification and processing path, but the database currently retains the submitted email after resolution. Choose and implement a documented retention period before launch. The public form requests deletion; it does not delete an account automatically.

## MongoDB backups and recovery

1. In Atlas, identify the production cluster tier and open **Backup** for that deployment.
2. Confirm the exact backup schedule, retention window, and last successful snapshot. Backup availability varies by tier; review [Atlas backup options](https://www.mongodb.com/docs/atlas/backup-restore-cluster/). Do not assume an M0/free cluster has automatic backups.
3. Before public launch, select a production tier and backup option that meets the business's data-loss tolerance. Record the chosen recovery point objective (maximum acceptable recent data loss) and recovery time objective (maximum acceptable outage).
4. Schedule a restore drill at least quarterly: restore the latest snapshot to a separate temporary deployment, verify users/listings can be queried, record the result, then remove the temporary deployment after verifying it is not production.
5. Alert the primary and backup operators if snapshots fail or the restore drill fails. Do not run destructive database maintenance against production during a restore drill.

## Backend health and incident monitoring

1. In Render, set the backend web service's HTTP health check path to **`/ready`**. This endpoint returns `503` if MongoDB is disconnected and `200` when the database is ready.
2. In Render **Integrations → Notifications**, choose email notifications for at least failed deploys and unhealthy service events. Send them to the primary operator and add the backup operator when assigned. See [Render notifications](https://render.com/docs/notifications) and [health checks](https://render.com/docs/health-checks).
3. During launch week, check the Render service's **Logs** and **Metrics** daily; after that, set a recurring weekly review. Look for database connection failures, repeated 5xx responses, restarts, and `[operations] deletion request notification failed` messages. See [Render logs](https://render.com/docs/logging).
4. If `/ready` fails, check Render logs and Atlas network access/cluster state first. Restore service, then verify `/ready` returns `200` and `database: connected`.

## Transactional email monitoring

1. Render uses Brevo's HTTPS API for email because Render Free blocks standard SMTP ports. Keep `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME` in Render environment variables only; keep `SUPPORT_EMAIL` set to the staffed support inbox.
2. Confirm OTP and deletion-request messages appear in the Brevo transactional email activity. If delivery fails, check the safe `errorCode` and `responseCode` in Render logs and the matching Brevo event. Never log or share API keys or one-time codes.

## RevenueCat webhook monitoring

1. In RevenueCat, open **Integrations → Webhooks** and verify the production webhook points to `https://YOUR_API_HOST/api/billing/revenuecat/webhook`, sends production events, and uses the authorization token configured as `REVENUECAT_WEBHOOK_AUTH_TOKEN` in Render.
2. Confirm a dashboard test event reaches the backend and succeeds. Before launch, verify a sandbox purchase updates the vendor's subscription status in BarterShelf.
3. Review the RevenueCat webhook event table after testing and during launch week. Investigate failed/retrying events. RevenueCat retries failed deliveries a limited number of times; after fixing the backend or token, retry the event from the dashboard. See [RevenueCat webhooks](https://www.revenuecat.com/docs/integrations/webhooks).
4. Correlate RevenueCat delivery results with Render logs. The backend logs processed event type, store, and success status without logging the authorization token or account email.

## Incident notes

Keep a private log outside the public repository with the time, affected service, user impact, action taken, and recovery verification. Never put access tokens, database URIs, passwords, receipt payloads, or user email addresses in incident notes or public GitHub issues.
