import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Report } from '../models/Report.js';
import { Listing } from '../models/Listing.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { Dispute } from '../models/Dispute.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-f]{24}$/i);

router.get('/reports', async (req, res) => {
  const status = z.enum(['pending', 'reviewed', 'dismissed', 'all']).default('pending').safeParse(req.query.status ?? 'pending');
  if (!status.success) return res.status(400).json({ error: 'Status must be pending, reviewed, dismissed, or all.' });
  const filter = status.data === 'all' ? {} : { status: status.data };
  const reports = await Report.find(filter)
    .populate('reporterId', 'username email role')
    .sort({ createdAt: -1 })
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
    details: report.details ?? '',
    status: report.status,
    createdAt: report.createdAt,
    reporter: report.reporterId ? { id: String(report.reporterId._id), username: report.reporterId.username, email: report.reporterId.email, role: report.reporterId.role } : null,
    target: report.targetType === 'listing' ? listingById.get(String(report.targetId)) ?? null : messageById.get(String(report.targetId)) ?? null,
  })) });
});

router.patch('/reports/:id/resolve', async (req, res) => {
  if (!objectId.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid report id.' });
  const parsed = z.object({ action: z.enum(['dismiss', 'review', 'ban_user_and_remove_listing']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid moderation action.' });

  const report = await Report.findOne({ _id: req.params.id, status: 'pending' });
  if (!report) return res.status(404).json({ error: 'Pending report not found or already handled.' });
  let offendingUserId = null;
  let deactivatedListingCount = 0;
  if (parsed.data.action === 'ban_user_and_remove_listing') {
    if (report.targetType === 'listing') {
      const target = await Listing.findById(report.targetId).select('ownerId');
      offendingUserId = target?.ownerId;
    } else {
      const target = await Message.findById(report.targetId).select('senderId');
      offendingUserId = target?.senderId;
    }
    if (!offendingUserId) return res.status(404).json({ error: 'Reported content no longer exists.' });
    if (String(offendingUserId) === String(req.user.id)) return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });

    const bannedUser = await User.findByIdAndUpdate(offendingUserId, { $set: { isBanned: true, bannedAt: new Date(), expoPushTokens: [] } }, { new: true }).select('_id username');
    if (!bannedUser) return res.status(404).json({ error: 'Offending account no longer exists.' });
    if (report.targetType === 'listing') {
      const result = await Listing.updateMany({ ownerId: offendingUserId, status: { $in: ['active', 'reserved'] } }, { $set: { status: 'inactive' } });
      deactivatedListingCount = result.modifiedCount ?? 0;
    }
    report.status = 'reviewed';
    report.moderationAction = 'user_banned';
  } else {
    report.status = parsed.data.action === 'dismiss' ? 'dismissed' : 'reviewed';
    report.moderationAction = report.status;
  }
  report.reviewedBy = new mongoose.Types.ObjectId(req.user.id);
  report.reviewedAt = new Date();
  await report.save();
  res.json({ reportId: String(report.id), status: report.status, action: parsed.data.action, bannedUserId: offendingUserId ? String(offendingUserId) : null, deactivatedListingCount });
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
