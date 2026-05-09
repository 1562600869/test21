export interface CrawlerTask {
  url: string;
  priority?: number;
  delay?: number;
  metadata?: Record<string, unknown>;
}

export interface CrawlerTaskData {
  id: string;
  url: string;
  priority: number;
  delay: number;
  metadata: Record<string, unknown>;
  domain: string;
  createdAt: Date;
}

export interface CrawlerResult {
  taskId: string;
  url: string;
  status: 'success' | 'failed';
  title?: string;
  html?: string;
  content?: string;
  error?: string;
  responseTime?: number;
  statusCode?: number;
  userAgent?: string;
  viewport?: { width: number; height: number };
  proxy?: string;
  completedAt: Date;
}

export interface Proxy {
  host: string;
  port: number;
  username?: string;
  password?: string;
  failureCount: number;
  lastUsed?: Date;
}

export interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  successRate: number;
}

export interface RateLimitConfig {
  domain: string;
  qps: number;
  burst?: number;
}

export interface TokenBucketState {
  tokens: number;
  lastRefill: number;
}
