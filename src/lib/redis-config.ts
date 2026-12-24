/**
 * Resolve a native Redis connection string for BullMQ/ioredis.
 *
 * Upstash REST credentials (UPSTASH_REDIS_REST_URL/TOKEN) are HTTP API
 * credentials and cannot be used by BullMQ. Use the native Upstash
 * rediss:// connection string instead.
 */
export function getRedisUrl(): string | undefined {
  const url = process.env.REDIS_URL || process.env.UPSTASH_REDIS_URL || process.env.UPSTASH_REDIS_TLS_URL;
  if (!url) return undefined;

  if (url.startsWith('http://') || url.startsWith('https://')) {
    throw new Error(
      'BullMQ requires a native Redis URL (redis:// or rediss://). UPSTASH_REDIS_REST_URL cannot be used as REDIS_URL.'
    );
  }

  if (!url.startsWith('redis://') && !url.startsWith('rediss://')) {
    throw new Error('Invalid Redis URL. Use redis:// or rediss:// from the provider connection details.');
  }

  return url;
}
