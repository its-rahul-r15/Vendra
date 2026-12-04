'use strict';

/**
 * Cloudflare R2 image upload client.
 * Uses AWS SDK v3 S3-compatible API (R2 is S3-compatible).
 *
 * Required env vars:
 *   R2_ACCOUNT_ID        — Cloudflare account ID
 *   R2_ACCESS_KEY_ID     — R2 API token (Access Key ID)
 *   R2_SECRET_ACCESS_KEY  — R2 API token secret
 *   R2_BUCKET_NAME       — Bucket name
 *   R2_PUBLIC_URL        — Public base URL e.g. https://pub-xxx.r2.dev
 */

const crypto = require('crypto');
const logger = require('../config/logger');
const env = require('../config/env');

let _client = null;
let S3Client, PutObjectCommand, DeleteObjectCommand;

function getClient() {
  if (_client) return _client;

  if (!env.r2.accountId || !env.r2.accessKeyId || !env.r2.secretAccessKey) {
    logger.warn('[R2] R2 credentials not configured — image upload will be skipped');
    return null;
  }

  try {
    const s3 = require('@aws-sdk/client-s3');
    S3Client = s3.S3Client;
    PutObjectCommand = s3.PutObjectCommand;
    DeleteObjectCommand = s3.DeleteObjectCommand;
  } catch (err) {
    logger.warn('[R2] @aws-sdk/client-s3 not installed — run "npm install @aws-sdk/client-s3"');
    return null;
  }

  _client = new S3Client({
    region: 'auto',
    endpoint: `https://${env.r2.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.r2.accessKeyId,
      secretAccessKey: env.r2.secretAccessKey,
    },
  });

  return _client;
}

/**
 * Upload a Buffer or file path to R2.
 * @param {Buffer|string} source  - image buffer or local file path
 * @param {{ folder?: string, publicId?: string, contentType?: string }} options
 * @returns {{ url: string, key: string }}
 */
async function uploadImage(source, { folder = 'uploads', publicId, contentType = 'image/jpeg' } = {}) {
  const client = getClient();

  if (!client) {
    logger.warn('[R2] Upload skipped — R2 client not ready');
    return { url: '', key: '' };
  }

  const extMap = {
    'image/png': 'png',
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'application/pdf': 'pdf',
  };
  const ext = extMap[contentType] || 'jpg';
  const fileName = publicId || crypto.randomBytes(16).toString('hex');
  const key = folder ? `${folder}/${fileName}.${ext}` : `${fileName}.${ext}`;

  let body;
  if (Buffer.isBuffer(source)) {
    body = source;
  } else {
    const fs = require('fs');
    body = fs.readFileSync(source);
    try {
      const mime = require('mime-types');
      contentType = mime.lookup(source) || contentType;
    } catch {
      // fallback to contentType
    }
  }

  await client.send(new PutObjectCommand({
    Bucket: env.r2.bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: 'public, max-age=31536000',
  }));

  const url = `${env.r2.publicUrl}/${key}`;
  logger.info('[R2] Image uploaded successfully', { key, url });

  return { url, key };
}

/**
 * Delete an object from R2 by key (the path returned from uploadImage).
 * @param {string} keyOrUrl — R2 object key or full public URL
 */
async function deleteImage(keyOrUrl) {
  const client = getClient();
  if (!client || !keyOrUrl) return;

  let key = keyOrUrl;
  if (keyOrUrl.startsWith('http')) {
    key = keyOrUrl.replace(`${env.r2.publicUrl}/`, '');
  }

  try {
    await client.send(new DeleteObjectCommand({
      Bucket: env.r2.bucket,
      Key: key,
    }));
    logger.info('[R2] Image deleted', { key });
  } catch (err) {
    logger.warn('[R2] Delete failed (non-fatal)', { key, error: err.message });
  }
}

module.exports = { uploadImage, deleteImage };
