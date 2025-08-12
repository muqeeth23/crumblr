const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  caption: { type: String, trim: true, maxlength: 2200, default: '' },
  imageKey: { type: String, required: true },
  imageBucket: { type: String, required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  likes: { type: Number, default: 0 },
  // idempotency to prevent duplicate posts on rapid clicks/retries
  idempotencyKey: { type: String, index: true }
}, { timestamps: true, autoIndex: true });

// one post per user per S3 object key
schema.index({ author: 1, imageKey: 1 }, { unique: true });
// optional: one post per user per idempotency key
schema.index({ author: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Post', schema);

