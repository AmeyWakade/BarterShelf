import mongoose from 'mongoose';

const deletionRequestSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  status: { type: String, enum: ['pending', 'verified', 'processing', 'completed', 'rejected'], default: 'pending', index: true },
  verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  verifiedAt: { type: Date, default: null },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

deletionRequestSchema.index({ email: 1, createdAt: -1 });
export const DeletionRequest = mongoose.model('DeletionRequest', deletionRequestSchema);
