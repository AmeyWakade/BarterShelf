import mongoose from 'mongoose';
import { User } from './User.js';

const reviewSchema = new mongoose.Schema({
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
  reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
  comment: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true, versionKey: false });

reviewSchema.index({ transactionId: 1, reviewerId: 1 }, { unique: true });

// Recompute from source review records so edits and concurrent submissions do
// not accumulate rounding drift or lose updates.
reviewSchema.pre('save', function rememberRatingChanges() {
  this.$locals.recalculateSellerRating = this.isNew || this.isModified('rating');
});

reviewSchema.post('save', async function refreshSellerTrustScore(document) {
  if (!document.$locals.recalculateSellerRating) return;
  try {
    const [aggregate] = await mongoose.model('Review').aggregate([
      { $match: { sellerId: document.sellerId } },
      { $group: { _id: '$sellerId', average: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await User.updateOne({ _id: document.sellerId }, {
      $set: { averageRating: aggregate ? Math.round(aggregate.average * 100) / 100 : 0, reviewCount: aggregate?.count ?? 0 },
    });
  } catch (error) {
    // Keep a successfully stored review successful; the next review save can
    // retry aggregation and operational logs expose persistent DB failures.
    console.error('Could not refresh seller rating aggregate:', error);
  }
});

export const Review = mongoose.model('Review', reviewSchema);
