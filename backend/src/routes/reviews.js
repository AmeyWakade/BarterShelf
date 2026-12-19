import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { Review } from '../models/Review.js';
import { Transaction } from '../models/Transaction.js';
import { notifyUser } from '../services/notifications.js';

const router = Router();
const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);

router.get('/transaction/:transactionId', requireAuth, async (req, res) => {
  if (!idSchema.safeParse(req.params.transactionId).success) return res.status(400).json({ error: 'Invalid transaction id.' });
  const transaction = await Transaction.exists({ _id: req.params.transactionId, buyerId: req.user.id });
  if (!transaction) return res.status(404).json({ error: 'Transaction not found.' });
  const review = await Review.findOne({ transactionId: req.params.transactionId, reviewerId: req.user.id }).select('rating comment createdAt').lean();
  res.json({ review: review ? { id: String(review._id), rating: review.rating, comment: review.comment, createdAt: review.createdAt } : null });
});

router.post('/', requireAuth, async (req, res) => {
  const input = z.object({
    transactionId: idSchema,
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional().default(''),
  }).parse(req.body);
  const transaction = await Transaction.findOne({ _id: input.transactionId, buyerId: req.user.id, status: 'completed' }).select('_id buyerId sellerId');
  if (!transaction) return res.status(404).json({ error: 'Only the buyer of a completed transaction can review its seller.' });
  if (String(transaction.sellerId) === String(req.user.id)) return res.status(400).json({ error: 'You cannot review your own account.' });
  const review = await Review.create({ ...input, reviewerId: req.user.id, sellerId: transaction.sellerId });
  notifyUser(transaction.sellerId, {
    title: `New ${input.rating}★ seller review`,
    body: input.comment ? input.comment.slice(0, 120) : 'A neighbor left you a rating on a completed handoff.',
    data: { kind: 'review', transactionId: String(transaction._id) },
  });
  res.status(201).json({ review: { id: String(review.id), transactionId: String(review.transactionId), sellerId: String(review.sellerId), rating: review.rating, comment: review.comment, createdAt: review.createdAt } });
});

router.get('/seller/:sellerId', requireAuth, async (req, res) => {
  if (!idSchema.safeParse(req.params.sellerId).success) return res.status(400).json({ error: 'Invalid seller id.' });
  const reviews = await Review.find({ sellerId: req.params.sellerId }).populate('reviewerId', 'username').sort({ createdAt: -1 }).limit(50).lean();
  res.json({ reviews: reviews.map(review => ({ id: String(review._id), rating: review.rating, comment: review.comment, reviewer: review.reviewerId?.username ?? 'Neighbor', createdAt: review.createdAt })) });
});

export default router;
