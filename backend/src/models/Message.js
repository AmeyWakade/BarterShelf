import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema({
  chatId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chat', required: true, index: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  kind: { type: String, enum: ['text', 'offer', 'cash_offer', 'trade_offer'], default: 'text' },
  offer: {
    type: { type: String, enum: ['cash', 'trade'] },
    amount: { type: Number, min: 0 },
    itemDescription: { type: String, trim: true, maxlength: 300 },
    status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
  },
  attachment: {
    type: { type: String, enum: ['image', 'document', 'live_location', 'safe_zone', 'handover'] },
    url: { type: String, trim: true, maxlength: 2048 },
    fileName: { type: String, trim: true, maxlength: 160 },
    label: { type: String, trim: true, maxlength: 240 },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    status: { type: String, enum: ['pending', 'agreed', 'declined', 'complete'], default: 'pending' },
    confirmedBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  },
  isReported: { type: Boolean, default: false },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });
messageSchema.index({ chatId: 1, createdAt: 1 });
export const Message = mongoose.model('Message', messageSchema);
