import * as dotenv from 'dotenv';
import express from 'express';
import * as path from 'path';
import { dashboardController } from './controllers/dashboard';
import { databaseService } from './services/database';
import { proxyPool } from './services/proxyPool';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.DASHBOARD_PORT || '3001', 10);

app.set('view engine', 'ejs');
const viewsPath = path.join(__dirname, 'views');
const srcViewsPath = path.join(__dirname, '..', 'src', 'views');
app.set('views', [viewsPath, srcViewsPath]);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', dashboardController.getDashboard);
app.post('/tasks', dashboardController.addTask);
app.post('/tasks/batch', dashboardController.addTasks);
app.get('/api/stats/queue', dashboardController.getQueueStats);
app.get('/api/jobs', dashboardController.getJobs);
app.get('/api/logs', dashboardController.getTaskLogs);
app.get('/api/proxies', dashboardController.getProxyStats);
app.get('/api/rate-limits', dashboardController.getRateLimitStats);
app.post('/api/rate-limits', dashboardController.setRateLimit);

async function startDashboard(): Promise<void> {
  try {
    await databaseService.connect();
    await proxyPool.loadFromFile();

    app.listen(PORT, () => {
      console.log(`✅ 仪表盘已启动: http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('❌ 仪表盘启动失败:', error);
    process.exit(1);
  }
}

startDashboard();

process.on('SIGINT', async () => {
  console.log('📡 收到停止信号...');
  await databaseService.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('📡 收到终止信号...');
  await databaseService.disconnect();
  process.exit(0);
});

export { app };
