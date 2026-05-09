import mongoose, { Connection } from 'mongoose';
import * as dotenv from 'dotenv';
import {
  UrlHash, CrawlerResult, CrawlerTaskLog, ICrawlerResult, ICrawlerTaskLog } from '../models/crawler';
import { hashUrl, extractDomain } from '../utils/helpers';
import { CrawlerResult as CrawlerResultType } from '../types';

dotenv.config();

export class DatabaseService {
  private connection: Connection | null = null;
  private isConnected = false;

  async connect(): Promise<void> {
    if (this.isConnected) return;

    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crawler';

    try {
      await mongoose.connect(mongoUri);
      this.connection = mongoose.connection;
      this.isConnected = true;
      console.log('✅ MongoDB 连接成功');
    } catch (error) {
      console.error('❌ MongoDB 连接失败:', error);
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await mongoose.disconnect();
      this.isConnected = false;
      console.log('✅ MongoDB 连接已关闭');
    }
  }

  async isUrlCrawled(url: string): Promise<boolean> {
    const urlHash = hashUrl(url);
    const existing = await UrlHash.findOne({ urlHash });
    return !!existing;
  }

  async markUrlAsCrawled(url: string): Promise<void> {
    const urlHash = hashUrl(url);
    await UrlHash.updateOne(
      { urlHash },
      { urlHash, url, crawledAt: new Date() },
      { upsert: true }
    );
  }

  async saveResult(result: CrawlerResultType, metadata?: Record<string, unknown>): Promise<ICrawlerResult> {
    const urlHash = hashUrl(result.url);
    const domain = extractDomain(result.url);

    return CrawlerResult.create({
      taskId: result.taskId,
      url: result.url,
      urlHash,
      status: result.status,
      title: result.title,
      content: result.content,
      error: result.error,
      responseTime: result.responseTime,
      statusCode: result.statusCode,
      userAgent: result.userAgent,
      viewport: result.viewport,
      proxy: result.proxy,
      domain,
      metadata,
    });
  }

  async createTaskLog(
    taskId: string,
    url: string,
    priority: number
  ): Promise<ICrawlerTaskLog> {
    const urlHash = hashUrl(url);
    const domain = extractDomain(url);

    return CrawlerTaskLog.create({
      taskId,
      url,
      urlHash,
      priority,
      status: 'queued',
      domain,
    });
  }

  async updateTaskLogStart(taskId: string): Promise<void> {
    await CrawlerTaskLog.updateOne(
      { taskId },
      { status: 'processing', startedAt: new Date(), $inc: { attempts: 1 } }
    );
  }

  async updateTaskLogComplete(taskId: string, status: 'completed' | 'failed', error?: string): Promise<void> {
    await CrawlerTaskLog.updateOne(
      { taskId },
      { status, completedAt: new Date(), error }
    );
  }

  async getTaskLogs(limit = 100): Promise<ICrawlerTaskLog[]> {
    return CrawlerTaskLog.find()
      .sort({ createdAt: -1 })
      .limit(limit);
  }

  async getStats(): Promise<{
    total: number;
    success: number;
    failed: number;
    queued: number;
    processing: number;
    successRate: number;
  }> {
    const [total, success, failed, queued, processing] = await Promise.all([
      CrawlerTaskLog.countDocuments(),
      CrawlerTaskLog.countDocuments({ status: 'completed' }),
      CrawlerTaskLog.countDocuments({ status: 'failed' }),
      CrawlerTaskLog.countDocuments({ status: 'queued' }),
      CrawlerTaskLog.countDocuments({ status: 'processing' }),
    ]);

    const successRate = (success + failed) > 0 ? (success / (success + failed)) * 100 : 0;

    return {
      total,
      success,
      failed,
      queued,
      processing,
      successRate: parseFloat(successRate.toFixed(2)),
    };
  }

  async getDomainStats(): Promise<{ domain: string; count: number; success: number; failed: number }[]> {
    const results = await CrawlerTaskLog.aggregate([
      {
        $group: {
          _id: '$domain',
          count: { $sum: 1 },
          success: {
            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
          },
          failed: {
            $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] },
          },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 20 },
    ]);

    return results.map((r) => ({
      domain: r._id,
      count: r.count,
      success: r.success,
      failed: r.failed,
    }));
  }
}

export const databaseService = new DatabaseService();
