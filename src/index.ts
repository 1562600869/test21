import * as dotenv from 'dotenv';
import { crawlerQueue } from './queues/crawlerQueue';
import { databaseService } from './services/database';
import { CrawlerTask } from './types';

dotenv.config();

async function main() {
  await databaseService.connect();

  const tasks: CrawlerTask[] = [
    {
      url: 'https://example.com',
      priority: 1,
      delay: 0,
      metadata: { category: 'test' },
    },
    {
      url: 'https://example.org',
      priority: 5,
      delay: 5000,
      metadata: { category: 'test' },
    },
  ];

  for (const task of tasks) {
    const job = await crawlerQueue.addTask(task);
    await databaseService.createTaskLog(job.data.id, task.url, task.priority || 5);
    console.log(`任务已添加: ${task.url} (Bull ID: ${job.id}, Task ID: ${job.data.id})`);
  }

  await crawlerQueue.close();
  await databaseService.disconnect();

  console.log('\n✅ 示例任务已添加到队列。');
  console.log('请运行以下命令启动 Worker:');
  console.log('  npm run worker');
  console.log('\n请运行以下命令启动仪表盘:');
  console.log('  npm run dashboard');
}

main().catch((error) => {
  console.error('❌ 错误:', error);
  process.exit(1);
});
