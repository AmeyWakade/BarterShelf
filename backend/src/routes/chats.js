import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Chat } from '../models/Chat.js';
import { Message } from '../models/Message.js';
import { Listing } from '../models/Listing.js';
import { Transaction } from '../models/Transaction.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { notifyUser } from '../services/notifications.js';

const router = Router();
const memberFilter = (chatId, userId) => ({ _id: chatId, participants: userId });
const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);
async function blockedInChat(chat, user) {
  const otherId = chat.participants.find(id => String(id) !== String(user.id));
  if (!otherId || (user.blockedUsers ?? []).some(id => String(id) === String(otherId))) return true;
  return Boolean(await User.exists({ _id: otherId, blockedUsers: user.id }));
}

router.get('/', requireAuth, async (req, res) => {
  const usersBlockingMe = await User.distinct('_id', { blockedUsers: req.user.id });
  const excludedOwners = [...new Set([...(req.user.blockedUsers ?? []).map(String), ...usersBlockingMe.map(String)])];
  const chats = await Chat.find({ $and: [{ participants: req.user.id }, { participants: { $nin: excludedOwners } }] }).populate('listingId', 'title images status ownerId').populate('participants', 'username avatarUrl role vendorVerified').sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ chats });
});

router.post('/', requireAuth, async (req, res) => {
  const { listingId } = z.object({ listingId: idSchema }).parse(req.body);
  const listing = await Listing.findOne({ _id: listingId, status: 'active' });
  if (!listing) return res.status(404).json({ error: 'Listing is no longer available.' });
  if (String(listing.ownerId) === String(req.user.id)) return res.status(400).json({ error: 'You cannot start a chat on your own listing.' });
  const owner = await User.findById(listing.ownerId).select('blockedUsers');
  if ((req.user.blockedUsers ?? []).some(id => String(id) === String(listing.ownerId)) || owner?.blockedUsers?.some(id => String(id) === String(req.user.id))) return res.status(403).json({ error: 'Messaging is unavailable between these accounts.' });
  const participants = [String(req.user.id), String(listing.ownerId)].sort();
  const participantKey = participants.join(':');
  let chat = await Chat.findOne({ listingId, participants: { $all: participants } });
  let created = false;
  if (!chat) {
    try { [chat] = await Chat.create([{ listingId, participants, participantKey, initiatorId: req.user.id }]); created = true; }
    catch (error) {
      if (error.code !== 11000) throw error;
      chat = await Chat.findOne({ listingId, participants: { $all: participants } });
      if (!chat) throw error;
    }
  }
  const populated = await Chat.findById(chat.id).populate('listingId', 'title images status ownerId').populate('participants', 'username avatarUrl role vendorVerified').lean();
  res.status(created ? 201 : 200).json({ chat: populated });
});

router.get('/:id/messages', requireAuth, async (req, res) => {
  const chat = await Chat.findOne(memberFilter(req.params.id, req.user.id)).select('_id participants');
  if (!chat) return res.status(404).json({ error: 'Conversation not found.' });
  if (await blockedInChat(chat, req.user)) return res.status(403).json({ error: 'Messaging is unavailable between these accounts.' });
  const messages = await Message.find({ chatId: chat.id }).sort({ createdAt: 1 }).limit(500).populate('senderId', 'username').lean();
  res.json({ messages });
});

router.post('/:id/messages', requireAuth, async (req, res) => {
  const chat = await Chat.findOne(memberFilter(req.params.id, req.user.id));
  if (!chat) return res.status(404).json({ error: 'Conversation not found.' });
  if (await blockedInChat(chat, req.user)) return res.status(403).json({ error: 'Messaging is unavailable between these accounts.' });
  const input = z.object({ text: z.string().trim().min(1).max(2000), kind: z.enum(['text', 'offer', 'cash_offer', 'trade_offer']).default('text'), offer: z.object({ type: z.enum(['cash', 'trade']), amount: z.number().min(0).optional(), itemDescription: z.string().trim().min(1).max(300).optional() }).optional() }).parse(req.body);
  const normalizedKind = input.kind === 'offer' ? (input.offer?.type === 'cash' ? 'cash_offer' : 'trade_offer') : input.kind;
  if (normalizedKind !== 'text' && !input.offer) return res.status(400).json({ error: 'Add cash or trade details to the offer.' });
  if (normalizedKind === 'cash_offer' && (input.offer?.type !== 'cash' || input.offer.amount === undefined)) return res.status(400).json({ error: 'Enter a cash offer amount.' });
  if (normalizedKind === 'trade_offer' && (input.offer?.type !== 'trade' || !input.offer.itemDescription?.trim())) return res.status(400).json({ error: 'Describe the item you are offering to trade.' });
  if (normalizedKind !== 'text') {
    const listing = await Listing.findOne({ _id: chat.listingId, status: 'active' });
    if (!listing) return res.status(409).json({ error: 'This listing is no longer available for offers.' });
  }
  const recipientId = chat.participants.find(id => String(id) !== String(req.user.id));
  const message = await Message.create({ chatId: chat.id, senderId: req.user.id, text: input.text, kind: normalizedKind, ...(input.offer ? { offer: { ...input.offer, status: 'pending' } } : {}) });
  chat.lastMessage = normalizedKind === 'text' ? input.text : `Offer: ${input.text}`;
  chat.updatedAt = new Date(); await chat.save();
  notifyUser(recipientId, { title: normalizedKind === 'text' ? 'New message' : 'New offer', body: input.text.slice(0, 120), data: { kind: 'chat_message', chatId: String(chat.id) } });
  res.status(201).json({ message });
});

router.post('/:id/messages/:messageId/response', requireAuth, async (req, res) => {
  const parsed = z.object({ decision: z.enum(['accept', 'reject']) }).safeParse(req.body);
  if (!idSchema.safeParse(req.params.id).success || !idSchema.safeParse(req.params.messageId).success || !parsed.success) return res.status(400).json({ error: 'Invalid offer response.' });
  const chat = await Chat.findOne(memberFilter(req.params.id, req.user.id));
  if (!chat) return res.status(404).json({ error: 'Conversation not found.' });
  if (await blockedInChat(chat, req.user)) return res.status(403).json({ error: 'Messaging is unavailable between these accounts.' });
  const listing = await Listing.findOne({ _id: chat.listingId });
  if (!listing || String(listing.ownerId) !== String(req.user.id)) return res.status(403).json({ error: 'Only the listing owner can respond to offers.' });
  const session = await mongoose.startSession();
  let message; let transaction;
  try {
    await session.withTransaction(async () => {
      message = await Message.findOne({ _id: req.params.messageId, chatId: chat.id, senderId: { $ne: req.user.id }, kind: { $in: ['offer', 'cash_offer', 'trade_offer'] }, 'offer.status': 'pending' }).session(session);
      if (!message) throw Object.assign(new Error('Pending offer not found.'), { status: 404 });
      if (parsed.data.decision === 'reject') {
        message.offer.status = 'rejected'; await message.save({ session });
        return;
      }
      const activeListing = await Listing.findOneAndUpdate({ _id: listing.id, ownerId: req.user.id, status: 'active' }, { status: 'reserved' }, { new: true, session });
      if (!activeListing) throw Object.assign(new Error('This listing is no longer available.'), { status: 409 });
      const offerType = message.offer.type;
      transaction = await Transaction.create([{ listingId: listing.id, buyerId: message.senderId, sellerId: req.user.id, type: offerType === 'cash' ? 'sale' : 'swap', amount: offerType === 'cash' ? message.offer.amount : 0, status: 'pending_pickup' }], { session }).then(rows => rows[0]);
      message.offer.status = 'accepted'; message.offer.transactionId = transaction.id; await message.save({ session });
      chat.lastMessage = `Offer accepted: ${message.text}`; chat.updatedAt = new Date(); await chat.save({ session });
    });
  } catch (error) { return res.status(error.status ?? 500).json({ error: error.status ? error.message : 'Could not respond to offer.' }); }
  finally { await session.endSession(); }
  if (transaction) notifyUser(message.senderId, { title: 'Offer accepted', body: 'The listing owner accepted your offer. Open the transaction to arrange pickup.', data: { kind: 'transaction', transactionId: String(transaction.id) } });
  else notifyUser(message.senderId, { title: 'Offer declined', body: 'The listing owner declined your offer.', data: { kind: 'chat_message', chatId: String(chat.id) } });
  res.json({ message, ...(transaction ? { transaction } : {}) });
});

export default router;
