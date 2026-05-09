import { chromium, Browser, BrowserContext, Page, LaunchOptions } from 'playwright';
import { USER_AGENTS, VIEWPORTS } from '../utils/constants';
import { getRandomItem } from '../utils/helpers';
import { Proxy } from '../types';
import { proxyPool } from './proxyPool';

export interface RenderResult {
  url: string;
  finalUrl: string;
  title: string;
  html: string;
  content: string;
  statusCode: number;
  responseTime: number;
  userAgent: string;
  viewport: { width: number; height: number };
  proxy?: Proxy;
}

export class BrowserService {
  private browser: Browser | null = null;
  private isInitialized = false;

  async initialize(): Promise<void> {
    if (this.isInitialized && this.browser) {
      return;
    }

    const launchOptions: LaunchOptions = {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    };

    this.browser = await chromium.launch(launchOptions);
    this.isInitialized = true;
    console.log('✅ Playwright 浏览器已初始化');
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.isInitialized = false;
      console.log('✅ Playwright 浏览器已关闭');
    }
  }

  private getRandomUserAgent(): string {
    return getRandomItem(USER_AGENTS);
  }

  private getRandomViewport(): { width: number; height: number } {
    return getRandomItem(VIEWPORTS);
  }

  async render(
    url: string,
    options: {
      timeout?: number;
      waitForSelector?: string;
      waitForLoadState?: 'load' | 'domcontentloaded' | 'networkidle' | 'commit';
      useProxy?: boolean;
      proxy?: Proxy;
    } = {}
  ): Promise<RenderResult> {
    if (!this.browser) {
      await this.initialize();
    }

    const {
      timeout = 30000,
      waitForLoadState = 'networkidle',
      useProxy = true,
    } = options;

    const userAgent = this.getRandomUserAgent();
    const viewport = this.getRandomViewport();
    const proxy = useProxy ? (options.proxy || proxyPool.getProxy()) : null;

    const contextOptions: Parameters<Browser['newContext']>[0] = {
      userAgent,
      viewport,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      permissions: ['geolocation'],
      geolocation: { latitude: 31.2304, longitude: 121.4737 },
    };

    if (proxy) {
      contextOptions.proxy = {
        server: `${proxy.host}:${proxy.port}`,
        username: proxy.username,
        password: proxy.password,
      };
    }

    const context = await this.browser!.newContext(contextOptions);

    try {
      const page = await context.newPage();

      await page.setExtraHTTPHeaders({
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      });

      const startTime = Date.now();
      let statusCode = 200;

      page.on('response', (response) => {
        if (response.url() === url) {
          statusCode = response.status();
        }
      });

      await page.goto(url, { timeout, waitUntil: waitForLoadState });

      if (options.waitForSelector) {
        await page.waitForSelector(options.waitForSelector, { timeout });
      }

      const title = await page.title();
      const html = await page.content();
      const content = await page.evaluate(() => document.body.innerText);
      const finalUrl = page.url();
      const responseTime = Date.now() - startTime;

      await page.close();

      if (proxy) {
        proxyPool.markSuccess(proxy);
      }

      return {
        url,
        finalUrl,
        title,
        html,
        content,
        statusCode,
        responseTime,
        userAgent,
        viewport,
        proxy: proxy || undefined,
      };
    } catch (error) {
      if (proxy) {
        proxyPool.markFailure(proxy);
      }
      throw error;
    } finally {
      await context.close();
    }
  }

  async renderWithRetry(
    url: string,
    retries = 3,
    options: Parameters<typeof this.render>[1] = {}
  ): Promise<RenderResult> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        return await this.render(url, options);
      } catch (error) {
        lastError = error as Error;
        console.warn(`⚠️ 页面渲染失败 (尝试 ${attempt}/${retries}): ${url}`);

        if (attempt < retries) {
          const delay = 1000 * Math.pow(2, attempt - 1);
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError || new Error('渲染失败');
  }
}

export const browserService = new BrowserService();
