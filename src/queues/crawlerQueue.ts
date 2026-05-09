import Queue, { Job, Queue as BullQueue, QueueOptions, JobOptions } from 'bull';
import * as dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';
import { CrawlerTask, CrawlerTaskData, QueueStats } from '../types';
import { extractDomain, generateId } from '../utils/helpers';
import { MAX_RETRIES, DEFAULT_PRIORITY } from '../utils/constants';

dotenv.config();

export interface CrawlerJobData {
  id: string;
  url: string;
  priority: number;
  metadata: Record<string, unknown>;
  domain: string;
  createdAt: string;
}

export class CrawlerQueue {
  private queue: BullQueue<CrawlerJobData>;
  private isInitialized = false;

  constructor() {
    const redisOptions: QueueOptions = {
      redis: {
        host: process.env.REDIS_HOST || '127.0.0.1',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
        password: process.env.REDIS_PASSWORD || undefined,
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
      },
      defaultJobOptions: {
        attempts: MAX_RETRIES,
        removeOnComplete: false,
        removeOnFail: false,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
      },
    };

    this.queue = new Queue<CrawlerJobData>('crawler-tasks', redisOptions);
    this.setupEventListeners();
    this.isInitialized = true;
    console.log('✅ Bull 队列已初始化');
  }

  private setupEventListeners(): void {
    this.queue.on('error', (error) => {
      console.error('❌ 队列错误:', error);
    });

    this.queue.on('waiting', (jobId) => {
      console.log(`⏳ 任务 ${jobId} 等待中`);
    });

    this.queue.on('active', (job) => {
      console.log(`🔄 任务 ${job.id} 开始执行`);
    });

    this.queue.on('completed', (job) => {
      console.log(`✅ 任务 ${job.id} 完成`);
    });

    this.queue.on('failed', (job, error) => {
      console.log(`❌ 任务 ${job?.id} 失败: ${error.message}`);
    });

    this.queue.on('stalled', (job) => {
      console.warn(`⚠️ 任务 ${job?.id} 停滞`);
    });
  }

  async addTask(task: CrawlerTask): Promise<Job<CrawlerJobData>> {
    const taskId = task.metadata?.id as string || generateId();
    const taskData: CrawlerJobData = {
      id: taskId,
      url: task.url,
      priority: task.priority || DEFAULT_PRIORITY,
      metadata: task.metadata || {},
      domain: extractDomain(task.url),
      createdAt: new Date().toISOString(),
    };

    const jobOptions: JobOptions = {
      priority: this.normalizePriority(task.priority || DEFAULT_PRIORITY),
      attempts: MAX_RETRIES,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      delay: task.delay || 0,
    };

    const job = await this.queue.add(taskData, jobOptions);
    console.log(`📥 任务已添加到队列: ${task.url} (ID: ${job.id})`);

    return job;
  }

  async addTasks(tasks: CrawlerTask[]): Promise<Job<CrawlerJobData>[]> {
    const jobs: Job<CrawlerJobData>[] = [];

    for (const task of tasks) {
      const job = await this.addTask(task);
      jobs.push(job);
    }

    return jobs;
  }

  private normalizePriority(priority: number): number {
    const clamped = Math.max(1, Math.min(10, priority));
    return 11 - clamped;
  }

  process(
    concurrency: number,
    processor: (job: Job<CrawlerJobData>) => Promise<void>
  ): void {
    this.queue.process(concurrency, processor);
    console.log(`✅ 队列处理器已启动 (并发数: ${concurrency})`);
  }

  async getJob(jobId: string): Promise<Job<CrawlerJobData> | null> {
    return this.queue.getJob(jobId);
  }

  async getJobs(
    types: Array<'completed' | 'waiting' | 'active' | 'delayed' | 'failed'> = [
      'waiting',
      'active',
      'completed',
      'failed',
      'delayed',
    ],
    start = 0,
    end = 100
  ): Promise<Job<CrawlerJobData>[]> {
    return this.queue.getJobs(types, start, end, true);
  }

  async getStats(): Promise<QueueStats> {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
      this.queue.getDelayedCount(),
    ]);

    const totalCompletedOrFailed = completed + failed;
    const successRate = totalCompletedOrFailed > 0
      ? (completed / totalCompletedOrFailed) * 100
      : 0;

    return {
      waiting,
      active,
      completed,
      failed,
      delayed,
      successRate: parseFloat(successRate.toFixed(2)),
    };
  }

  async pause(): Promise<void> {
    await this.queue.pause();
    console.log('⏸️ 队列已暂停');
  }

  async resume(): Promise<void> {
    await this.queue.resume();
    console.log('▶️ 队列已恢复');
  }

  async empty(): Promise<void> {
    await this.queue.empty();
    console.log('🗑️ 队列已清空');
  }

  async removeJob(jobId: string): Promise<boolean> {
    const job = await this.queue.getJob(jobId);
    if (job) {
      await job.remove();
      return true;
    }
    return false;
  }

  async close(): Promise<void> {
    await this.queue.close();
    console.log('✅ 队列已关闭');
  }

  getQueue(): BullQueue<CrawlerJobData> {
    return this.queue;
  }
}

export const crawlerQueue = new CrawlerQueue();
