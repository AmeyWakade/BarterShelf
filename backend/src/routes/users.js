import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { DeletionRequest } from '../models/DeletionRequest.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyDeletionRequest } from '../services/operationalNotifications.js';
import { deleteUserAccount } from '../services/deleteUserAccount.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-f]{24}$/i);
const deletionRequestLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false });

async function saveDeletionRequest(email) {
  const request = await DeletionRequest.create({ email: email.toLowerCase() });
  try {
    await notifyDeletionRequest(request);
  } catch (error) {
    // Keep the request durable even if email delivery is temporarily unavailable; the
    // support operator can find it in the DeletionRequest collection.
    const diagnosticCode = typeof error?.code === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(error.code) ? error.code : undefined;
    console.error('[operations] deletion request notification failed', {
      requestId: String(request._id),
      errorName: error?.name || 'Error',
      ...(diagnosticCode ? { errorCode: diagnosticCode } : {}),
      ...(Number.isInteger(error?.responseCode) ? { responseCode: error.responseCode } : {}),
    });
  }
  return request;
}

router.delete('/account', requireAuth, async (req, res) => {
  await deleteUserAccount(req.user.id);
  res.json({ message: 'Your account and associated BarterShelf data have been deleted.' });
});

router.patch('/vendor-profile', requireAuth, async (req, res) => {
  if (req.user.role !== 'vendor' && req.user.accountTier !== 'vendor') return res.status(403).json({ error: 'An active vendor account is required to update a storefront.' });
  const parsed = z.object({
    shopName: z.string().trim().min(2).max(100).optional(),
    businessHours: z.string().trim().max(500).optional(),
    category: z.string().trim().max(60).optional(),
    isOpenNow: z.boolean().optional(),
    addressLabel: z.string().trim().max(160).optional(),
  }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter valid storefront details.' });
  const updates = Object.fromEntries(Object.entries(parsed.data).map(([key, value]) => [`vendorProfile.${key}`, value]));
  if (!Object.keys(updates).length) return res.status(400).json({ error: 'Add at least one storefront detail.' });
  const user = await User.findByIdAndUpdate(req.user.id, { $set: updates }, { new: true, runValidators: true }).select('vendorProfile');
  res.json({ vendorProfile: user.vendorProfile });
});

router.post('/block', requireAuth, async (req, res) => {
  const { userId } = z.object({ userId: objectId }).parse(req.body);
  if (userId.toLowerCase() === req.user.id.toLowerCase()) return res.status(400).json({ error: 'You cannot block your own account.' });
  const target = await User.findById(userId).select('_id');
  if (!target) return res.status(404).json({ error: 'User not found.' });
  await User.updateOne({ _id: req.user.id }, { $addToSet: { blockedUsers: target._id } });
  res.json({ blockedUserId: String(target._id) });
});

router.get('/blocked', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id).select('blockedUsers').populate('blockedUsers', 'username role vendorVerified').lean();
  res.json({ users: (user?.blockedUsers ?? []).filter(Boolean).map(person => ({ id: String(person._id), username: person.username, role: person.role, vendorVerified: person.vendorVerified })) });
});

router.delete('/block/:userId', requireAuth, async (req, res) => {
  const { userId } = z.object({ userId: objectId }).parse(req.params);
  await User.updateOne({ _id: req.user.id }, { $pull: { blockedUsers: userId } });
  res.status(204).end();
});

router.get('/search', requireAuth, async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  if (query.length < 2) return res.json({ users: [] });
  const usersBlockingMe = await User.distinct('_id', { blockedUsers: req.user.id });
  const excluded = [...new Set([...(req.user.blockedUsers ?? []).map(String), ...usersBlockingMe.map(String), String(req.user.id)])];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = await User.find({ _id: { $nin: excluded }, username: new RegExp(escaped, 'i') }).select('username role vendorVerified location.localityName').limit(20).lean();
  res.json({ users: users.map(user => ({ id: String(user._id), username: user.username, role: user.role, vendorVerified: user.vendorVerified, localityName: user.location?.localityName ?? '' })) });
});

const expoTokenSchema = z.string().regex(/^(?:Exponent|Expo)PushToken\[[A-Za-z0-9_-]+\]$/).max(128);
router.post('/push-token', requireAuth, async (req, res) => {
  const { token } = z.object({ token: expoTokenSchema }).parse(req.body);
  await User.updateOne({ _id: req.user.id }, { $addToSet: { expoPushTokens: token } });
  res.status(204).end();
});

router.delete('/push-token', requireAuth, async (req, res) => {
  const { token } = z.object({ token: expoTokenSchema }).parse(req.body);
  await User.updateOne({ _id: req.user.id }, { $pull: { expoPushTokens: token } });
  res.status(204).end();
});

// The public form creates a request for manual identity verification. It never
// deletes an account based on an unauthenticated email address alone.
router.post('/deletion-requests', deletionRequestLimiter, async (req, res) => {
  const { email } = z.object({ email: z.email().max(254) }).parse(req.body);
  const request = await saveDeletionRequest(email);
  res.status(202).json({ requestId: String(request._id), message: 'Your deletion request has been received for identity verification.' });
});

router.post('/deletion-requests/web', deletionRequestLimiter, async (req, res) => {
  const parsed = z.object({ email: z.email().max(254) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).type('html').send('<!doctype html><meta name="viewport" content="width=device-width"><h1>Invalid email</h1><p>Enter a valid account email and try again.</p><a href="/delete-account">Back</a>');
  const request = await saveDeletionRequest(parsed.data.email);
  res.status(202).type('html').send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Request received</title><main style="font:16px/1.6 system-ui;max-width:600px;margin:40px auto;padding:20px"><h1>Request received</h1><p>Your request is queued for identity verification. Submitting this form does not immediately delete an account.</p><p>Request ID: <strong>${String(request._id)}</strong></p><a href="/privacy-policy">Privacy policy</a></main>`);
});

export default router;
