import * as dotenv from 'dotenv';
import { Job } from 'bull';
import { crawlerQueue, CrawlerJobData } from './queues/crawlerQueue';
import { databaseService } from './services/database';
import { proxyPool } from './services/proxyPool';
import { browserService } from './services/browser';
import { rateLimiterService } from './services/rateLimiter';
import { CrawlerResult } from './types';

dotenv.config();

const WORKER_CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY || '3', 10);

class CrawlerWorker {
  private isRunning = false;

  async initialize(): Promise<void> {
    console.log('🚀 初始化爬虫 Worker...');

    await databaseService.connect();

    await proxyPool.loadFromFile();

    await browserService.initialize();

    this.isRunning = true;
    console.log('✅ 爬虫 Worker 初始化完成');
  }

  async start(): Promise<void> {
    await this.initialize();

    crawlerQueue.process(WORKER_CONCURRENCY, async (job: Job<CrawlerJobData>) => {
      return this.processJob(job);
    });

    console.log(`✅ 爬虫 Worker 已启动 (并发数: ${WORKER_CONCURRENCY})`);
  }

  private async processJob(job: Job<CrawlerJobData>): Promise<void> {
    const { id, url, metadata, domain } = job.data;
    const bullJobId = job.id.toString();

    console.log(`[${bullJobId}] 开始处理任务: ${url}`);

    try {
      await databaseService.updateTaskLogStart(id);

      const isCrawled = await databaseService.isUrlCrawled(url);
      if (isCrawled) {
        console.log(`[${bullJobId}] URL 已爬取，跳过: ${url}`);
        await databaseService.updateTaskLogComplete(id, 'completed');
        return;
      }

      console.log(`[${bullJobId}] 等待限速令牌: ${domain}`);
      await rateLimiterService.acquireToken(domain);

      console.log(`[${bullJobId}] 开始渲染页面: ${url}`);
      const renderResult = await browserService.render(url, {
        timeout: 30000,
        waitForLoadState: 'networkidle',
      });

      const result: CrawlerResult = {
        taskId: id,
        url,
        status: 'success',
        title: renderResult.title,
        html: renderResult.html,
        content: renderResult.content,
        responseTime: renderResult.responseTime,
        statusCode: renderResult.statusCode,
        userAgent: renderResult.userAgent,
        viewport: renderResult.viewport,
        proxy: renderResult.proxy
          ? proxyPool.formatProxyUrl(renderResult.proxy)
          : undefined,
        completedAt: new Date(),
      };

      console.log(`[${bullJobId}] 页面渲染完成: ${url} (${renderResult.statusCode})`);

      await databaseService.saveResult(result, metadata as Record<string, unknown>);
      await databaseService.markUrlAsCrawled(url);
      await databaseService.updateTaskLogComplete(id, 'completed');

      console.log(`[${bullJobId}] 任务完成: ${url}`);

      job.progress(100);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[${bullJobId}] 任务失败: ${url} - ${errorMessage}`);

      const result: CrawlerResult = {
        taskId: id,
        url,
        status: 'failed',
        error: errorMessage,
        completedAt: new Date(),
      };

      await databaseService.saveResult(result, metadata as Record<string, unknown>);
      await databaseService.updateTaskLogComplete(id, 'failed', errorMessage);

      throw error;
    }
  }

  async stop(): Promise<void> {
    console.log('🛑 正在停止爬虫 Worker...');

    await crawlerQueue.close();
    await browserService.close();
    await databaseService.disconnect();

    this.isRunning = false;
    console.log('✅ 爬虫 Worker 已停止');
  }
}

const worker = new CrawlerWorker();

worker.start().catch((error) => {
  console.error('❌ Worker 启动失败:', error);
  process.exit(1);
});

process.on('SIGINT', async () => {
  console.log('📡 收到停止信号...');
  await worker.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('📡 收到终止信号...');
  await worker.stop();
  process.exit(0);
});

export { CrawlerWorker, worker };
