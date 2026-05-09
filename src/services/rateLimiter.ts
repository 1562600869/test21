import * as dotenv from 'dotenv';
import { DEFAULT_QPS } from '../utils/constants';

dotenv.config();

interface TokenBucket {
  tokens: number;
  lastRefill: number;
  capacity: number;
  refillRate: number;
}

interface RateLimitConfig {
  domain: string;
  qps: number;
  burst?: number;
}

export class RateLimiterService {
  private buckets: Map<string, TokenBucket> = new Map();
  private domainConfigs: Map<string, RateLimitConfig> = new Map();
  private defaultQps: number;
  private defaultBurst: number;

  constructor(defaultQps?: number, defaultBurst?: number) {
    this.defaultQps = defaultQps || parseInt(process.env.DEFAULT_QPS || DEFAULT_QPS.toString(), 10);
    this.defaultBurst = defaultBurst || 5;
  }

  setDomainConfig(domain: string, config: { qps: number; burst?: number }): void {
    this.domainConfigs.set(domain, {
      domain,
      qps: config.qps,
      burst: config.burst || this.defaultBurst,
    });

    if (!this.buckets.has(domain)) {
      this.createBucket(domain);
    }
  }

  getDomainConfig(domain: string): RateLimitConfig | undefined {
    return this.domainConfigs.get(domain);
  }

  private getConfig(domain: string): RateLimitConfig {
    return (
      this.domainConfigs.get(domain) || {
        domain,
        qps: this.defaultQps,
        burst: this.defaultBurst,
      }
    );
  }

  private createBucket(domain: string): TokenBucket {
    const config = this.getConfig(domain);
    const bucket: TokenBucket = {
      tokens: config.burst || this.defaultBurst,
      lastRefill: Date.now(),
      capacity: config.burst || this.defaultBurst,
      refillRate: config.qps,
    };

    this.buckets.set(domain, bucket);
    return bucket;
  }

  private getOrCreateBucket(domain: string): TokenBucket {
    let bucket = this.buckets.get(domain);
    if (!bucket) {
      bucket = this.createBucket(domain);
    }
    return bucket;
  }

  private refillBucket(bucket: TokenBucket): void {
    const now = Date.now();
    const elapsed = (now - bucket.lastRefill) / 1000;

    if (elapsed > 0) {
      const tokensToAdd = elapsed * bucket.refillRate;
      bucket.tokens = Math.min(bucket.capacity, bucket.tokens + tokensToAdd);
      bucket.lastRefill = now;
    }
  }

  async acquireToken(domain: string): Promise<void> {
    const bucket = this.getOrCreateBucket(domain);

    while (true) {
      this.refillBucket(bucket);

      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return;
      }

      const tokensNeeded = 1 - bucket.tokens;
      const waitTime = Math.ceil((tokensNeeded / bucket.refillRate) * 1000);

      await new Promise((resolve) => setTimeout(resolve, Math.max(waitTime, 100)));
    }
  }

  tryAcquireToken(domain: string): boolean {
    const bucket = this.getOrCreateBucket(domain);
    this.refillBucket(bucket);

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return true;
    }

    return false;
  }

  getTokens(domain: string): number {
    const bucket = this.getOrCreateBucket(domain);
    this.refillBucket(bucket);
    return bucket.tokens;
  }

  getStats(domain: string): { tokens: number; capacity: number; qps: number } | null {
    const bucket = this.buckets.get(domain);
    if (!bucket) {
      return null;
    }

    this.refillBucket(bucket);
    return {
      tokens: bucket.tokens,
      capacity: bucket.capacity,
      qps: bucket.refillRate,
    };
  }

  getAllStats(): Map<
    string,
    { tokens: number; capacity: number; qps: number }
  > {
    const stats = new Map<
      string,
      { tokens: number; capacity: number; qps: number }
    >();

    for (const domain of this.buckets.keys()) {
      const bucketStats = this.getStats(domain);
      if (bucketStats) {
        stats.set(domain, bucketStats);
      }
    }

    return stats;
  }

  resetBucket(domain: string): void {
    this.buckets.delete(domain);
  }

  resetAll(): void {
    this.buckets.clear();
  }

  async withRateLimit<T>(domain: string, fn: () => Promise<T>): Promise<T> {
    await this.acquireToken(domain);
    return fn();
  }
}

export const rateLimiterService = new RateLimiterService();
