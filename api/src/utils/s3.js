const crypto = require('crypto');
const {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const REGION = process.env.AWS_REGION;
const BUCKET = process.env.S3_BUCKET;
const CF_DOMAIN = process.env.CF_DOMAIN || '';
if (!REGION || !BUCKET) throw new Error('AWS_REGION or S3_BUCKET missing');

const s3 = new S3Client({ region: REGION });

function randomKey(ext = '') {
  const base = crypto.randomBytes(16).toString('hex');
  const day = new Date().toISOString().slice(0, 10);
  return `uploads/${day}/${base}${ext ? `.${ext}` : ''}`;
}

async function presignPut({ key, contentType }) {
  const cmd = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
    ACL: 'private',
    CacheControl: 'public, max-age=31536000, immutable'
  });
  const url = await getSignedUrl(s3, cmd, { expiresIn: 60 });
  return { url, key, bucket: BUCKET };
}

function publicUrlFor(key) {
  return CF_DOMAIN ? `https://${CF_DOMAIN}/${key}` : null;
}

async function presignGet(key) {
  // fallback when CloudFront is not configured
  const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  return getSignedUrl(s3, cmd, { expiresIn: 3600 });
}

async function deleteObject(key) {
  const cmd = new DeleteObjectCommand({ Bucket: BUCKET, Key: key });
  return s3.send(cmd);
}

module.exports = { s3, BUCKET, CF_DOMAIN, randomKey, presignPut, publicUrlFor, presignGet, deleteObject };

