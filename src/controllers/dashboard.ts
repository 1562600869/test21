import { Request, Response } from 'express';
import { crawlerQueue } from '../queues/crawlerQueue';
import { databaseService } from '../services/database';
import { proxyPool } from '../services/proxyPool';
import { rateLimiterService } from '../services/rateLimiter';
import { CrawlerTask } from '../types';

export class DashboardController {
  async getDashboard(req: Request, res: Response): Promise<void> {
    try {
      const [queueStats, dbStats, domainStats] = await Promise.all([
        crawlerQueue.getStats(),
        databaseService.getStats(),
        databaseService.getDomainStats(),
      ]);

      const jobs = await crawlerQueue.getJobs(['active', 'waiting', 'completed', 'failed'], 0, 50);
      const activeJobs = jobs.filter((job) => job && job.finishedOn === null);

      const rateLimitStats = Array.from(rateLimiterService.getAllStats().entries()).map(([domain, stats]) => ({
        domain,
        tokens: stats.tokens,
        capacity: stats.capacity,
        qps: stats.qps,
        usagePercent: ((stats.capacity - stats.tokens) / stats.capacity) * 100,
      }));

      const proxyStats = {
        total: proxyPool.getProxyCount(),
        proxies: proxyPool.getProxies(),
      };

      res.render('dashboard', {
        queueStats,
        dbStats,
        domainStats,
        activeJobs,
        allJobs: jobs,
        rateLimitStats,
        proxyStats,
      });
    } catch (error) {
      console.error('获取仪表盘数据失败:', error);
      res.render('dashboard', {
        error: '获取数据失败',
        queueStats: null,
        dbStats: null,
        domainStats: [],
        activeJobs: [],
        allJobs: [],
        rateLimitStats: [],
        proxyStats: { total: 0, proxies: [] },
      });
    }
  }

  async addTask(req: Request, res: Response): Promise<void> {
    try {
      const { url, priority, delay, metadata } = req.body;

      if (!url) {
        res.status(400).json({ success: false, error: 'URL 不能为空' });
        return;
      }

      const task: CrawlerTask = {
        url: url.trim(),
        priority: priority ? parseInt(priority, 10) : 5,
        delay: delay ? parseInt(delay, 10) * 1000 : 0,
        metadata: metadata ? JSON.parse(metadata) : {},
      };

      const job = await crawlerQueue.addTask(task);
      await databaseService.createTaskLog(job.data.id, task.url, task.priority || 5);

      if (req.accepts('html')) {
        res.redirect('/');
      } else {
        res.json({
          success: true,
          jobId: job.id,
          taskId: job.data.id,
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('添加任务失败:', errorMessage);

      if (req.accepts('html')) {
        res.redirect('/');
      } else {
        res.status(500).json({ success: false, error: errorMessage });
      }
    }
  }

  async addTasks(req: Request, res: Response): Promise<void> {
    try {
      const { urls, priority, delay } = req.body;

      if (!urls || !Array.isArray(urls) || urls.length === 0) {
        res.status(400).json({ success: false, error: 'URL 列表不能为空' });
        return;
      }

      const tasks: CrawlerTask[] = urls.map((url: string) => ({
        url: url.trim(),
        priority: priority ? parseInt(priority, 10) : 5,
        delay: delay ? parseInt(delay, 10) * 1000 : 0,
      }));

      const jobs = await crawlerQueue.addTasks(tasks);

      for (const job of jobs) {
        await databaseService.createTaskLog(job.data.id, job.data.url, job.data.priority);
      }

      res.json({
        success: true,
        count: jobs.length,
        jobs: jobs.map((job) => ({ jobId: job.id, taskId: job.data.id, url: job.data.url })),
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ success: false, error: errorMessage });
    }
  }

  async getQueueStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await crawlerQueue.getStats();
      res.json(stats);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: errorMessage });
    }
  }

  async getJobs(req: Request, res: Response): Promise<void> {
    try {
      const { status, start = 0, limit = 50 } = req.query;
      const types = status ? [status as string] : ['waiting', 'active', 'completed', 'failed', 'delayed'];

      const jobs = await crawlerQueue.getJobs(
        types as Array<'completed' | 'waiting' | 'active' | 'delayed' | 'failed'>,
        parseInt(start as string, 10),
        parseInt(limit as string, 10)
      );

      const formattedJobs = jobs.map((job) => ({
        id: job.id,
        taskId: job.data?.id,
        url: job.data?.url,
        priority: job.data?.priority,
        status: job.attemptsMade > 0 && job.failedReason ? 'failed' : job.finishedOn ? 'completed' : 'waiting',
        attempts: job.attemptsMade,
        createdAt: job.timestamp,
        startedAt: job.processedOn,
        finishedAt: job.finishedOn,
        failedReason: job.failedReason,
      }));

      res.json({
        total: formattedJobs.length,
        jobs: formattedJobs,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: errorMessage });
    }
  }

  async getTaskLogs(req: Request, res: Response): Promise<void> {
    try {
      const logs = await databaseService.getTaskLogs(100);
      res.json({
        total: logs.length,
        logs: logs.map((log) => ({
          taskId: log.taskId,
          url: log.url,
          status: log.status,
          priority: log.priority,
          attempts: log.attempts,
          domain: log.domain,
          createdAt: log.createdAt,
          startedAt: log.startedAt,
          completedAt: log.completedAt,
          error: log.error,
        })),
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: errorMessage });
    }
  }

  async getProxyStats(req: Request, res: Response): Promise<void> {
    try {
      res.json({
        total: proxyPool.getProxyCount(),
        proxies: proxyPool.getProxies(),
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: errorMessage });
    }
  }

  async setRateLimit(req: Request, res: Response): Promise<void> {
    try {
      const { domain, qps, burst } = req.body;

      if (!domain || !qps) {
        res.status(400).json({ success: false, error: '域名和 QPS 不能为空' });
        return;
      }

      rateLimiterService.setDomainConfig(domain, {
        qps: parseInt(qps, 10),
        burst: burst ? parseInt(burst, 10) : undefined,
      });

      res.json({ success: true, domain, qps: parseInt(qps, 10) });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ success: false, error: errorMessage });
    }
  }

  async getRateLimitStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = Array.from(rateLimiterService.getAllStats().entries()).map(([domain, stats]) => ({
        domain,
        tokens: stats.tokens,
        capacity: stats.capacity,
        qps: stats.qps,
        usagePercent: ((stats.capacity - stats.tokens) / stats.capacity) * 100,
      }));

      res.json(stats);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: errorMessage });
    }
  }
}

export const dashboardController = new DashboardController();
