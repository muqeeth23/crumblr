const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true }
}, { timestamps: true });

schema.methods.compare = function (plain) { return bcrypt.compare(plain, this.passwordHash); };

module.exports = mongoose.model('User', schema);

