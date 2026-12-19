import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Listing } from '../models/Listing.js';
import { Transaction } from '../models/Transaction.js';
import { Chat } from '../models/Chat.js';
import { Message } from '../models/Message.js';
import { requireAuth } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { notifyUser } from '../services/notifications.js';
import { deleteListingImages } from './uploads.js';

const router = Router();
const objectId = z.string().regex(/^[0-9a-f]{24}$/i);

router.post('/', requireAuth, async (req, res) => {
  const { listingId, type, days } = z.object({ listingId: objectId, type: z.enum(['sale', 'rental']), days: z.number().int().min(1).max(365).optional() }).parse(req.body);
  const listing = await Listing.findOne({ _id: listingId, status: 'active' });
  if (!listing) return res.status(404).json({ error: 'This listing is no longer available.' });
  if (String(listing.ownerId) === String(req.user.id)) return res.status(400).json({ error: 'You cannot transact on your own listing.' });
  const seller = await User.findById(listing.ownerId).select('blockedUsers');
  if ((req.user.blockedUsers ?? []).some(id => String(id) === String(listing.ownerId)) || seller?.blockedUsers?.some(id => String(id) === String(req.user.id))) return res.status(403).json({ error: 'Transactions are unavailable between these accounts.' });
  if (type === 'rental' && (!listing.transactionTypes.includes('rent') || !listing.rentalDetails)) return res.status(400).json({ error: 'This listing is not available to rent.' });
  if (type === 'sale' && !listing.transactionTypes.some(t => ['buy', 'sell'].includes(t))) return res.status(400).json({ error: 'This listing is not available for purchase.' });
  const amount = type === 'rental' ? listing.rentalDetails.pricePerDay * (days ?? 1) : listing.price;
  const depositAmount = type === 'rental' ? listing.rentalDetails.securityDeposit ?? 0 : 0;
  const transaction = await Transaction.create({ listingId, buyerId: req.user.id, sellerId: listing.ownerId, type, amount, depositAmount, depositState: depositAmount > 0 ? 'not_collected' : 'not_applicable', status: 'pending_pickup' });
  notifyUser(listing.ownerId, { title: 'New neighborhood request', body: `Someone requested ${type === 'rental' ? 'to rent' : 'to buy'} ${listing.title}.`, data: { kind: 'transaction', transactionId: String(transaction.id) } });
  res.status(201).json({ transaction });
});

router.get('/mine', requireAuth, async (req, res) => {
  const transactions = await Transaction.find({ $or: [{ sellerId: req.user.id }, { buyerId: req.user.id }] })
    .populate('listingId', 'title images status')
    .populate('buyerId', 'username')
    .populate('sellerId', 'username')
    .sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ transactions });
});

router.get('/sales', requireAuth, async (req, res) => {
  const [transactions, earnings, counts] = await Promise.all([
    Transaction.find({ sellerId: req.user.id }).populate('listingId', 'title images status').populate('buyerId', 'username').sort({ createdAt: -1 }).limit(100).lean(),
    Transaction.aggregate([{ $match: { sellerId: req.user._id, status: 'completed', type: 'sale' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Transaction.aggregate([{ $match: { sellerId: req.user._id, status: { $in: ['pending_pickup','approved'] } } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
  ]);
  res.json({ earnings: earnings[0]?.total ?? 0, pendingPickup: counts.reduce((sum, row) => sum + row.count, 0), transactions });
});

router.get('/:id', requireAuth, async (req, res) => {
  if (!objectId.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid transaction id.' });
  const transaction = await Transaction.findOne({ _id: req.params.id, $or: [{ buyerId: req.user.id }, { sellerId: req.user.id }] }).populate('listingId', 'title images status').populate('buyerId', 'username').populate('sellerId', 'username');
  if (!transaction) return res.status(404).json({ error: 'Transaction not found.' });
  res.json({ transaction });
});

router.patch('/:id/approve', requireAuth, async (req, res) => {
  if (!objectId.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid transaction id.' });
  const session = await mongoose.startSession();
  let transaction; let listingTitle = 'your requested item';
  try {
    await session.withTransaction(async () => {
      transaction = await Transaction.findOneAndUpdate({ _id: req.params.id, sellerId: req.user.id, status: 'pending_pickup' }, { status: 'approved' }, { new: true, session });
      if (!transaction) throw Object.assign(new Error('Pickup request not found or already handled.'), { status: 404 });
      const listing = await Listing.findOneAndUpdate({ _id: transaction.listingId, status: 'active' }, { status: 'reserved' }, { new: true, session });
      if (!listing) throw Object.assign(new Error('This listing is no longer available.'), { status: 409 });
      listingTitle = listing.title;
    });
  } catch (error) { return res.status(error.status ?? 500).json({ error: error.status ? error.message : 'Could not approve pickup request.' }); }
  finally { await session.endSession(); }

  let chatId = null;
  try {
    const sellerId = String(req.user.id);
    const buyerId = String(transaction.buyerId);
    let chat = await Chat.findOne({ listingId: transaction.listingId, participants: { $all: [sellerId, buyerId] } });
    if (!chat) {
      chat = await Chat.create({ listingId: transaction.listingId, participants: [sellerId, buyerId], initiatorId: buyerId });
    }
    chatId = String(chat._id);
    const text = `🎉 Request approved! The seller approved your request for "${listingTitle}".`;
    await Message.create({ chatId: chat._id, senderId: req.user.id, text, kind: 'text' });
    chat.lastMessage = text;
    chat.updatedAt = new Date();
    await chat.save();
  } catch (chatErr) {
    console.warn('Could not post automated chat notification for transaction approval:', chatErr.message);
  }

  notifyUser(transaction.buyerId, {
    title: 'Request Approved! 🎉',
    body: `The seller approved your request for "${listingTitle}".`,
    data: { kind: 'transaction', transactionId: String(transaction.id), ...(chatId ? { chatId } : {}) }
  });

  res.json({ transaction });
});

router.patch('/:id/complete', requireAuth, async (req, res) => {
  if (!objectId.safeParse(req.params.id).success) return res.status(400).json({ error: 'Invalid transaction id.' });
  const session = await mongoose.startSession();
  let transaction; let imageUrls = [];
  try {
    await session.withTransaction(async () => {
      transaction = await Transaction.findOne({ _id: req.params.id, sellerId: req.user.id, status: 'approved' }).session(session);
      if (!transaction) throw Object.assign(new Error('Approved pickup not found.'), { status: 404 });
      const listing = await Listing.findOne({ _id: transaction.listingId, status: { $in: ['active', 'reserved'] } }).session(session);
      if (!listing) throw Object.assign(new Error('Listing status changed before completion.'), { status: 409 });
      if (transaction.type === 'sale' && (listing.stockQuantity ?? 1) > 1) {
        listing.stockQuantity -= 1;
        listing.status = 'active';
      } else {
        listing.status = transaction.type === 'rental' ? 'rented' : 'sold';
        if (transaction.type !== 'rental') imageUrls = [...listing.images];
      }
      await listing.save({ session });
      transaction.status = 'completed';
      transaction.completedAt = new Date();
      await transaction.save({ session });
    });
  } catch (error) { return res.status(error.status ?? 500).json({ error: error.status ? error.message : 'Could not complete transaction.' }); }
  finally { await session.endSession(); }
  if (imageUrls.length) {
    try { await deleteListingImages(imageUrls, String(transaction.sellerId)); await Listing.updateOne({ _id: transaction.listingId }, { $set: { images: [] } }); }
    catch (error) { console.error('Completed listing image cleanup failed:', error.message); }
  }
  notifyUser(transaction.buyerId, { title: 'Transaction completed', body: 'The seller marked your transaction as complete.', data: { kind: 'transaction', transactionId: String(transaction.id) } });
  res.json({ transaction });
});

router.patch('/:id/deposit', requireAuth, async (req, res) => {
  const parsed = z.object({ state: z.enum(['held_in_escrow', 'refunded_to_buyer', 'deducted_for_damage']) }).safeParse(req.body);
  if (!objectId.safeParse(req.params.id).success || !parsed.success) return res.status(400).json({ error: 'Invalid deposit update.' });
  const transaction = await Transaction.findOne({ _id: req.params.id, sellerId: req.user.id, type: 'rental' });
  if (!transaction || transaction.depositAmount <= 0) return res.status(404).json({ error: 'Rental deposit record not found.' });
  const allowed = transaction.depositState === 'not_collected' && parsed.data.state === 'held_in_escrow' || transaction.depositState === 'held_in_escrow' && ['refunded_to_buyer', 'deducted_for_damage'].includes(parsed.data.state);
  if (!allowed) return res.status(409).json({ error: 'That deposit state transition is not allowed.' });
  transaction.depositState = parsed.data.state;
  await transaction.save();
  notifyUser(transaction.buyerId, { title: 'Rental deposit updated', body: `Deposit status: ${parsed.data.state.replaceAll('_', ' ')}.`, data: { kind: 'transaction', transactionId: String(transaction.id) } });
  res.json({ transaction });
});

export default router;
