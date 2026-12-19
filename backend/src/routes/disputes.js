import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { Dispute } from '../models/Dispute.js';
import { Transaction } from '../models/Transaction.js';
import { notifyUser } from '../services/notifications.js';

const router = Router();
const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);
const inputSchema = z.object({
  transactionId: idSchema,
  reason: z.string().trim().min(10).max(2000),
  evidenceImages: z.array(z.string().url().max(2048)).max(4).optional().default([]),
});

router.get('/mine', requireAuth, async (req, res) => {
  const disputes = await Dispute.find({ $or: [{ complainantId: req.user.id }, { accusedId: req.user.id }] })
    .populate('transactionId', 'type amount status listingId')
    .populate('complainantId', 'username').populate('accusedId', 'username')
    .sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ disputes });
});

router.post('/', requireAuth, async (req, res) => {
  const input = inputSchema.parse(req.body);
  for (const image of input.evidenceImages) {
    let path;
    try { path = new URL(image).pathname; } catch { return res.status(400).json({ error: 'Invalid evidence image URL.' }); }
    if (!path.includes(`/uploads/${req.user.id}/`) && !path.includes(`/bartershelf/${req.user.id}/`)) return res.status(400).json({ error: 'Evidence photos must be uploaded from your account.' });
  }
  const transaction = await Transaction.findOne({ _id: input.transactionId, status: { $in: ['approved', 'completed'] }, $or: [{ buyerId: req.user.id }, { sellerId: req.user.id }] }).select('_id buyerId sellerId');
  if (!transaction) return res.status(404).json({ error: 'A dispute can only be opened by a participant in an approved or completed transaction.' });
  const accusedId = String(transaction.buyerId) === String(req.user.id) ? transaction.sellerId : transaction.buyerId;
  try {
    const dispute = await Dispute.create({ ...input, complainantId: req.user.id, accusedId });
    notifyUser(accusedId, {
      title: 'Transaction issue reported',
      body: 'The other participant opened a transaction review request.',
      data: { kind: 'dispute', transactionId: String(transaction._id) },
    });
    res.status(201).json({ dispute });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'You have already opened a dispute for this transaction.' });
    throw error;
  }
});

export default router;
