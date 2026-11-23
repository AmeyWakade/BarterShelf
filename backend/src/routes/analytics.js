import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Chat } from '../models/Chat.js';
import { Listing } from '../models/Listing.js';
import { ListingView } from '../models/ListingView.js';
import { Transaction } from '../models/Transaction.js';

const router = Router();
const DAY_MS = 24 * 60 * 60 * 1000;
const dayKey = date => date.toISOString().slice(0, 10);

router.get('/analytics', requireAuth, async (req, res) => {
  const now = new Date();
  const trendStart = new Date(now.getTime() - 29 * DAY_MS);
  trendStart.setUTCHours(0, 0, 0, 0);
  const activeChatSince = new Date(now.getTime() - 30 * DAY_MS);
  const listingIds = await Listing.distinct('_id', { ownerId: req.user.id });
  const [totalListingViews, activeChatsInitiated, completed, viewTrend, salesTrend, activeListings] = await Promise.all([
    ListingView.countDocuments({ sellerId: req.user.id }),
    Chat.countDocuments({ listingId: { $in: listingIds }, initiatorId: { $ne: req.user.id }, updatedAt: { $gte: activeChatSince } }),
    Transaction.aggregate([
      { $match: { sellerId: req.user._id, status: 'completed' } },
      { $group: { _id: null, count: { $sum: 1 }, earnings: { $sum: '$amount' } } },
    ]),
    ListingView.aggregate([
      { $match: { sellerId: req.user._id, createdAt: { $gte: trendStart } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, views: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Transaction.aggregate([
      { $match: { sellerId: req.user._id, status: 'completed', $or: [{ completedAt: { $gte: trendStart } }, { completedAt: null, updatedAt: { $gte: trendStart } }] } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: { $ifNull: ['$completedAt', '$updatedAt'] }, timezone: 'UTC' } }, sales: { $sum: '$amount' }, transactions: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Listing.countDocuments({ ownerId: req.user.id, status: 'active' }),
  ]);
  const viewsByDay = new Map(viewTrend.map(row => [row._id, row.views]));
  const salesByDay = new Map(salesTrend.map(row => [row._id, { sales: row.sales, transactions: row.transactions }]));
  const trends = [];
  for (let index = 0; index < 30; index += 1) {
    const day = dayKey(new Date(trendStart.getTime() + index * DAY_MS));
    trends.push({ day, views: viewsByDay.get(day) ?? 0, sales: salesByDay.get(day)?.sales ?? 0, transactions: salesByDay.get(day)?.transactions ?? 0 });
  }
  res.json({
    totalListingViews,
    activeChatsInitiated,
    completedTransactions: completed[0]?.count ?? 0,
    totalEarnings: completed[0]?.earnings ?? 0,
    activeListings,
    trends,
  });
});

export default router;
