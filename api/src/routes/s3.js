const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { randomKey, presignPut } = require('../utils/s3');

const router = express.Router();

router.post('/presign-upload', requireAuth, async (req, res) => {
  const { contentType, contentLength } = req.body || {};
  if (!contentType || !contentLength) return res.status(400).json({ error: 'contentType and contentLength required' });

  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowed.includes(contentType)) return res.status(400).json({ error: 'Unsupported type' });
  if (contentLength > 10 * 1024 * 1024) return res.status(400).json({ error: 'Max 10MB' });

  const ext = contentType.split('/')[1];
  const key = randomKey(ext);
  const signed = await presignPut({ key, contentType });
  res.json(signed);
});

module.exports = router;

