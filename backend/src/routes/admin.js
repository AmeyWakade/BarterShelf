import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { Report } from '../models/Report.js';
import { Listing } from '../models/Listing.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { Dispute } from '../models/Dispute.js';
import { deleteListingImages } from './uploads.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-f]{24}$/i);
router.use(requireAuth, requireAdmin);

router.get('/reports', async (_req, res) => {
  const reports = await Report.find({ status: 'pending' })
    .populate('reporterId', 'username')
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();
  const listingIds = reports.filter(report => report.targetType === 'listing').map(report => report.targetId);
  const messageIds = reports.filter(report => report.targetType === 'chat_message').map(report => report.targetId);
  const [listings, messages] = await Promise.all([
    Listing.find({ _id: { $in: listingIds } }).populate('ownerId', 'username isBanned').select('title description category status images ownerId').lean(),
    Message.find({ _id: { $in: messageIds } }).populate('senderId', 'username isBanned').select('chatId senderId text kind createdAt').lean(),
  ]);
  const listingById = new Map(listings.map(item => [String(item._id), item]));
  const messageById = new Map(messages.map(item => [String(item._id), item]));
  res.json({ reports: reports.map(report => ({
    id: String(report._id),
    targetId: String(report.targetId),
    targetType: report.targetType,
    reason: report.reason,
    createdAt: report.createdAt,
    reporter: report.reporterId ? { id: String(report.reporterId._id), username: report.reporterId.username } : null,
    target: report.targetType === 'listing' ? listingById.get(String(report.targetId)) ?? null : messageById.get(String(report.targetId)) ?? null,
  })) });
});

router.patch('/reports/:id', async (req, res) => {
  if (!objectId.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid report id.' });
  const parsed = z.object({ status: z.enum(['reviewed', 'dismissed']).optional(), banUser: z.boolean().optional() })
    .refine(value => value.status !== undefined || value.banUser === true, 'Choose a moderation action.')
    .safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid moderation action.' });

  const report = await Report.findOne({ _id: req.params.id, status: 'pending' });
  if (!report) return res.status(404).json({ error: 'Pending report not found or already handled.' });
  let offendingUserId;
  let deletedListingCount = 0;
  if (parsed.data.banUser) {
    if (report.targetType === 'listing') {
      const target = await Listing.findById(report.targetId).select('ownerId');
      offendingUserId = target?.ownerId;
    } else {
      const target = await Message.findById(report.targetId).select('senderId');
      offendingUserId = target?.senderId;
    }
    if (!offendingUserId) return res.status(404).json({ error: 'Reported content no longer exists.' });
    if (String(offendingUserId) === String(req.user.id)) return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });

    // Enforce the ban before cleanup so the account cannot create new content
    // while its active listings are being removed.
    const bannedUser = await User.findByIdAndUpdate(offendingUserId, { $set: { isBanned: true, bannedAt: new Date(), expoPushTokens: [] } }, { new: true }).select('_id username');
    if (!bannedUser) return res.status(404).json({ error: 'Offending account no longer exists.' });
    const activeListings = await Listing.find({ ownerId: offendingUserId, status: 'active' }).select('_id images').lean();
    try {
      await Promise.all(activeListings.map(listing => deleteListingImages(listing.images ?? [], String(offendingUserId))));
      const listingIds = activeListings.map(listing => listing._id);
      const result = await Listing.deleteMany({ _id: { $in: listingIds }, ownerId: offendingUserId, status: 'active' });
      deletedListingCount = result.deletedCount ?? 0;
    } catch (error) {
      console.error('Administrator ban listing cleanup failed:', error);
      return res.status(503).json({ error: 'The account is suspended, but listing cleanup did not finish. Retry this pending report to complete cleanup.' });
    }
    report.status = 'reviewed';
    report.moderationAction = 'user_banned';
  } else {
    report.status = parsed.data.status;
    report.moderationAction = parsed.data.status;
  }
  report.reviewedBy = new mongoose.Types.ObjectId(req.user.id);
  report.reviewedAt = new Date();
  await report.save();
  res.json({ reportId: String(report.id), status: report.status, action: report.moderationAction, bannedUserId: offendingUserId ? String(offendingUserId) : null, deletedListingCount });
});

router.get('/disputes', async (_req, res) => {
  const disputes = await Dispute.find({ status: { $in: ['open', 'under_review'] } })
    .populate({ path: 'transactionId', select: 'type amount status listingId', populate: { path: 'listingId', select: 'title category' } })
    .populate('complainantId', 'username').populate('accusedId', 'username')
    .sort({ createdAt: 1 }).limit(100).lean();
  res.json({ disputes });
});

router.patch('/disputes/:id', async (req, res) => {
  if (!objectId.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid dispute id.' });
  const parsed = z.object({ status: z.enum(['under_review', 'resolved']), resolutionNote: z.string().trim().max(2000).optional().default('') }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a valid dispute status and resolution note.' });
  if (parsed.data.status === 'resolved' && parsed.data.resolutionNote.length < 10) return res.status(400).json({ error: 'Add a resolution note of at least 10 characters.' });
  const dispute = await Dispute.findOne({ _id: req.params.id, status: { $in: ['open', 'under_review'] } });
  if (!dispute) return res.status(404).json({ error: 'Open dispute not found or already resolved.' });
  dispute.status = parsed.data.status;
  if (parsed.data.status === 'resolved') {
    dispute.resolutionNote = parsed.data.resolutionNote;
    dispute.resolvedBy = req.user._id;
    dispute.resolvedAt = new Date();
  }
  await dispute.save();
  res.json({ dispute: { id: String(dispute.id), status: dispute.status, resolutionNote: dispute.resolutionNote, resolvedAt: dispute.resolvedAt } });
});

export default router;
