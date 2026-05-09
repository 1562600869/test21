import { Schema, model, Document, Model } from 'mongoose';

export interface IUrlHash extends Document {
  urlHash: string;
  url: string;
  crawledAt?: Date;
  createdAt: Date;
}

const urlHashSchema = new Schema<IUrlHash>({
  urlHash: { type: String, required: true, unique: true, index: true },
  url: { type: String, required: true },
  crawledAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

export interface ICrawlerResult extends Document {
  taskId: string;
  url: string;
  urlHash: string;
  status: 'success' | 'failed';
  title?: string;
  content?: string;
  error?: string;
  responseTime?: number;
  statusCode?: number;
  userAgent?: string;
  viewport?: { width: number; height: number };
  proxy?: string;
  domain: string;
  metadata?: Record<string, unknown>;
  completedAt: Date;
}

const crawlerResultSchema = new Schema<ICrawlerResult>({
  taskId: { type: String, required: true, index: true },
  url: { type: String, required: true },
  urlHash: { type: String, required: true, index: true },
  status: { type: String, required: true, enum: ['success', 'failed'] },
  title: { type: String },
  content: { type: String },
  error: { type: String },
  responseTime: { type: Number },
  statusCode: { type: Number },
  userAgent: { type: String },
  viewport: { width: Number, height: Number },
  proxy: { type: String },
  domain: { type: String, required: true, index: true },
  metadata: { type: Schema.Types.Mixed },
  completedAt: { type: Date, default: Date.now },
});

export interface ICrawlerTaskLog extends Document {
  taskId: string;
  url: string;
  urlHash: string;
  priority: number;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  attempts: number;
  error?: string;
  domain: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

const crawlerTaskLogSchema = new Schema<ICrawlerTaskLog>({
  taskId: { type: String, required: true, unique: true, index: true },
  url: { type: String, required: true },
  urlHash: { type: String, required: true, index: true },
  priority: { type: Number, required: true },
  status: {
    type: String,
    required: true,
    enum: ['queued', 'processing', 'completed', 'failed'],
  },
  attempts: { type: Number, default: 0 },
  error: { type: String },
  domain: { type: String, required: true, index: true },
  createdAt: { type: Date, default: Date.now },
  startedAt: { type: Date },
  completedAt: { type: Date },
});

urlHashSchema.index({ urlHash: 1 }, { unique: true });
crawlerResultSchema.index({ urlHash: 1 });
crawlerTaskLogSchema.index({ status: 1, createdAt: -1 });
crawlerTaskLogSchema.index({ domain: 1, createdAt: -1 });

export const UrlHash = model<IUrlHash>('UrlHash', urlHashSchema);
export const CrawlerResult = model<ICrawlerResult>('CrawlerResult', crawlerResultSchema);
export const CrawlerTaskLog = model<ICrawlerTaskLog>('CrawlerTaskLog', crawlerTaskLogSchema);
