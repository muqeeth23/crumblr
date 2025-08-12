const express = require('express');
const Post = require('../models/Post');
const { requireAuth } = require('../middleware/auth');
const { publicUrlFor, presignGet, deleteObject } = require('../utils/s3');
const { CloudFrontClient, CreateInvalidationCommand } = require('@aws-sdk/client-cloudfront');

const router = express.Router();

async function invalidateCF(path) {
  if (!process.env.CF_DISTRIBUTION_ID) return;
  const cf = new CloudFrontClient({ region: process.env.AWS_REGION });
  await cf.send(new CreateInvalidationCommand({
    DistributionId: process.env.CF_DISTRIBUTION_ID,
    InvalidationBatch: {
      CallerReference: String(Date.now()),
      Paths: { Quantity: 1, Items: [ `/${path}` ] }
    }
  }));
}

// Create post (idempotent)
router.post('/', requireAuth, async (req, res) => {
  try {
    const { key, caption = '', idempotencyKey } = req.body || {};
    if (!key || !key.startsWith('uploads/')) return res.status(400).json({ error: 'Invalid key' });

    if (idempotencyKey) {
      const existing = await Post.findOne({ author: req.user.id, idempotencyKey });
      if (existing) return res.json({ id: existing._id, duplicate: true });
    }

    const doc = await Post.create({
      caption,
      imageKey: key,
      imageBucket: process.env.S3_BUCKET,
      author: req.user.id,
      idempotencyKey
    });
    res.status(201).json({ id: doc._id, duplicate: false });
  } catch (e) {
    if (e && e.code === 11000) {
      const { key, idempotencyKey } = req.body || {};
      const existing = await Post.findOne(
        idempotencyKey
          ? { author: req.user.id, idempotencyKey }
          : { author: req.user.id, imageKey: key }
      ).lean();
      if (existing) return res.json({ id: existing._id, duplicate: true });
    }
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
});

// Public feed (no auth): return CloudFront URL if configured, else S3 signed GET
router.get('/', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '12', 10), 50);
  const cursor = req.query.cursor;
  const q = cursor ? { _id: { $lt: cursor } } : {};
  const list = await Post.find(q).sort({ _id: -1 }).limit(limit + 1).populate('author', 'name');
  const hasMore = list.length > limit;
  if (hasMore) list.pop();

  const items = await Promise.all(list.map(async p => ({
    id: p._id,
    caption: p.caption,
    author: p.author?.name || 'Unknown',
    authorId: p.author?._id?.toString() || null,
    createdAt: p.createdAt,
    imageUrl: (publicUrlFor(p.imageKey)) || await presignGet(p.imageKey)
  })));

  res.json({ items, nextCursor: hasMore ? String(list[list.length - 1]._id) : null });
});

// Delete post (owner only) + optional CF invalidation
router.delete('/:id', requireAuth, async (req, res) => {
  const p = await Post.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  if (String(p.author) !== String(req.user.id)) return res.status(403).json({ error: 'Forbidden' });

  await deleteObject(p.imageKey).catch(() => {});
  await invalidateCF(p.imageKey).catch(() => {});
  await p.deleteOne();

  res.json({ ok: true });
});

module.exports = router;

