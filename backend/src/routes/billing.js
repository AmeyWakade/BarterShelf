import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { Listing } from '../models/Listing.js';
import { User } from '../models/User.js';

const router = Router();
const vendorEntitlement = 'vendor_access';
const vendorProductId = process.env.REVENUECAT_VENDOR_PRODUCT_ID || 'vendor_annual';
const webhookToken = process.env.REVENUECAT_WEBHOOK_AUTH_TOKEN || '';
const webhookSchema = z.object({
  event: z.object({
    id: z.string().min(1).max(160),
    type: z.string().min(1).max(80),
    app_user_id: z.string().min(1).max(160),
    product_id: z.string().max(160).nullable().optional(),
    store: z.string().max(40).optional(),
    expiration_at_ms: z.number().nullable().optional(),
    event_timestamp_ms: z.number().optional(),
  }),
});

function authorizedWebhook(value = '') {
  const received = Buffer.from(value);
  const expected = Buffer.from(webhookToken);
  return Boolean(webhookToken && received.length === expected.length && timingSafeEqual(received, expected));
}

function isVendorProduct(productId) {
  if (!productId) return false;
  // RevenueCat's Google Play product identifier includes the base plan ID,
  // for example `vendor_annual:annual`. Keep supporting the bare ID for
  // existing subscriptions and non-Play stores.
  return productId === vendorProductId || productId.startsWith(`${vendorProductId}:`);
}

router.get('/status', requireAuth, (req, res) => {
  const subscription = req.user.vendorSubscription;
  const active = Boolean(subscription?.active && subscription.expiresAt && subscription.expiresAt.getTime() > Date.now());
  res.json({ active, expiresAt: active ? subscription.expiresAt : null });
});

router.post('/revenuecat/webhook', async (req, res) => {
  if (!authorizedWebhook(req.get('authorization'))) {
    console.warn('[billing] rejected RevenueCat webhook: invalid authorization');
    return res.status(401).json({ error: 'Invalid webhook authorization.' });
  }
  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid subscription event.' });

  const event = parsed.data.event;
  if (!/^[0-9a-f]{24}$/i.test(event.app_user_id) || !isVendorProduct(event.product_id)) return res.status(202).json({ received: true, ignored: true });

  const eventAt = new Date(event.event_timestamp_ms ?? Date.now());
  const expiresAt = typeof event.expiration_at_ms === 'number' ? new Date(event.expiration_at_ms) : null;
  const active = Boolean(expiresAt && expiresAt.getTime() > Date.now() && event.type !== 'EXPIRATION' && event.type !== 'REFUND');
  const store = event.store === 'APP_STORE' ? 'app_store'
    : event.store === 'PLAY_STORE' ? 'play_store'
      : event.store === 'PROMOTIONAL' ? 'promotional' : 'unknown';

  const user = await User.findOneAndUpdate({
    _id: event.app_user_id,
    $or: [
      { 'vendorSubscription.lastEventAt': null },
      { 'vendorSubscription.lastEventAt': { $lte: eventAt } },
    ],
  }, {
    $set: {
      role: 'vendor',
      accountTier: 'vendor',
      'vendorSubscription.active': active,
      'vendorSubscription.productId': event.product_id,
      'vendorSubscription.store': store,
      'vendorSubscription.expiresAt': expiresAt,
      'vendorSubscription.lastEventAt': eventAt,
      'subscription.plan': 'vendor_yearly',
      'subscription.priceINR': 150,
      'subscription.expiresAt': expiresAt,
      'subscription.status': active ? 'active' : 'expired',
    },
  }, { new: true, projection: { _id: 1 } });

  if (user && !active) await Listing.updateMany({ ownerId: user._id, status: 'active' }, { $set: { status: 'inactive' } });

  const processed = Boolean(user);
  console.info('[billing] RevenueCat webhook handled', { type: event.type, store, processed });
  res.status(200).json({ received: true, processed });
});

export { vendorEntitlement, vendorProductId };
export default router;
