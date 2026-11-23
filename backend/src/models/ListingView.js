import mongoose from 'mongoose';

const listingViewSchema = new mongoose.Schema({
  listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
  sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  viewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true },
}, { timestamps: true, versionKey: false });

// Count a signed-in neighbor once per listing per UTC day, limiting refresh spam.
listingViewSchema.index({ listingId: 1, viewerId: 1, day: 1 }, { unique: true });
listingViewSchema.index({ sellerId: 1, createdAt: -1 });
export const ListingView = mongoose.model('ListingView', listingViewSchema);
