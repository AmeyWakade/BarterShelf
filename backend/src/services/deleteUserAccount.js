import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Listing } from '../models/Listing.js';
import { Chat } from '../models/Chat.js';
import { Message } from '../models/Message.js';
import { Transaction } from '../models/Transaction.js';
import { Report } from '../models/Report.js';
import { Review } from '../models/Review.js';
import { SavedSearch } from '../models/SavedSearch.js';
import { ListingView } from '../models/ListingView.js';
import { Dispute } from '../models/Dispute.js';
import { deleteStoredImages } from '../routes/uploads.js';

/** Permanently removes a user's BarterShelf records after identity is verified. */
export async function deleteUserAccount(userId, { onTransaction } = {}) {
  const accountId = new mongoose.Types.ObjectId(userId);
  const listings = await Listing.find({ ownerId: accountId }).select('_id images').lean();
  const listingIds = listings.map(item => item._id);
  const chats = await Chat.find({ participants: accountId }).select('_id').lean();
  const chatIds = chats.map(chat => chat._id);
  const messages = await Message.find({ $or: [{ senderId: accountId }, { chatId: { $in: chatIds } }] }).select('_id').lean();
  const messageIds = messages.map(message => message._id);

  await deleteStoredImages(listings.flatMap(item => item.images ?? []), String(accountId));

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Listing.deleteMany({ ownerId: accountId }, { session });
      await Message.deleteMany({ $or: [{ senderId: accountId }, { chatId: { $in: chatIds } }] }, { session });
      await Chat.deleteMany({ participants: accountId }, { session });
      await Transaction.deleteMany({ $or: [{ buyerId: accountId }, { sellerId: accountId }, { listingId: { $in: listingIds } }] }, { session });
      await Report.deleteMany({ reporterId: accountId }, { session });
      await Review.deleteMany({ $or: [{ reviewerId: accountId }, { sellerId: accountId }] }, { session });
      await SavedSearch.deleteMany({ userId: accountId }, { session });
      await ListingView.deleteMany({ $or: [{ viewerId: accountId }, { sellerId: accountId }] }, { session });
      await Dispute.deleteMany({ $or: [{ complainantId: accountId }, { accusedId: accountId }] }, { session });
      await Report.deleteMany({ targetId: { $in: listingIds }, targetType: 'listing' }, { session });
      await Report.deleteMany({ targetId: { $in: messageIds }, targetType: 'chat_message' }, { session });
      await User.updateMany({ blockedUsers: accountId }, { $pull: { blockedUsers: accountId } }, { session });
      await User.deleteOne({ _id: accountId }, { session });
      if (onTransaction) await onTransaction(session);
    });
  } finally {
    await session.endSession();
  }
}
