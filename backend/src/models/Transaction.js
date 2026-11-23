import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
  listingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
  buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['sale', 'rental', 'swap'], required: true },
  amount: { type: Number, required: true, min: 0 },
  depositAmount: { type: Number, min: 0, default: 0 },
  depositState: { type: String, enum: ['not_applicable', 'not_collected', 'held_in_escrow', 'refunded_to_buyer', 'deducted_for_damage'], default: 'not_applicable' },
  status: { type: String, enum: ['completed', 'pending_pickup', 'approved'], default: 'pending_pickup', index: true },
  completedAt: { type: Date, default: null, index: true },
}, { timestamps: true, versionKey: false });

transactionSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
export const Transaction = mongoose.model('Transaction', transactionSchema);
