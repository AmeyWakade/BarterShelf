import mongoose from 'mongoose';

const disputeSchema = new mongoose.Schema({
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true, index: true },
  complainantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  accusedId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  reason: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
  evidenceImages: { type: [{ type: String, maxlength: 2048 }], default: [], validate: value => value.length <= 4 },
  status: { type: String, enum: ['open', 'under_review', 'resolved'], default: 'open', index: true },
  resolutionNote: { type: String, trim: true, maxlength: 2000, default: '' },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

disputeSchema.index({ transactionId: 1, complainantId: 1 }, { unique: true });
export const Dispute = mongoose.model('Dispute', disputeSchema);
