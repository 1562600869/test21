import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { Proxy } from '../types';
import { PROXY_FAILURE_THRESHOLD } from '../utils/constants';

dotenv.config();

export class ProxyPool {
  private proxies: Proxy[] = [];
  private currentIndex = 0;
  private failureThreshold: number;
  private isLoaded = false;

  constructor() {
    this.failureThreshold = parseInt(process.env.PROXY_FAILURE_THRESHOLD || PROXY_FAILURE_THRESHOLD.toString(), 10);
  }

  private parseProxyLine(line: string): Proxy | null {
    line = line.trim();
    if (!line || line.startsWith('#')) {
      return null;
    }

    let host: string;
    let port: number;
    let username: string | undefined;
    let password: string | undefined;

    const authMatch = line.match(/^(.+?):(.+?)@(.+)$/);
    if (authMatch) {
      [, username, password, host] = authMatch;
    } else {
      host = line;
    }

    const portMatch = host.match(/^(.+):(\d+)$/);
    if (portMatch) {
      const matchedHost = portMatch[1];
      const matchedPort = portMatch[2];
      return {
        host: matchedHost,
        port: parseInt(matchedPort, 10),
        username,
        password,
        failureCount: 0,
      };
    }

    return null;
  }

  async loadFromFile(filePath?: string): Promise<void> {
    const proxyFile = filePath || path.join(process.cwd(), 'proxies.txt');

    if (!fs.existsSync(proxyFile)) {
      console.log('⚠️ proxies.txt 文件不存在，将不使用代理');
      this.isLoaded = true;
      return;
    }

    const content = fs.readFileSync(proxyFile, 'utf-8');
    const lines = content.split('\n');

    this.proxies = [];

    for (const line of lines) {
      const proxy = this.parseProxyLine(line);
      if (proxy) {
        this.proxies.push(proxy);
      }
    }

    this.isLoaded = true;
    console.log(`✅ 代理池已加载 ${this.proxies.length} 个代理`);
  }

  getProxy(): Proxy | null {
    if (this.proxies.length === 0) {
      return null;
    }

    const proxy = this.proxies[this.currentIndex];
    this.currentIndex = (this.currentIndex + 1) % this.proxies.length;

    proxy.lastUsed = new Date();
    return proxy;
  }

  markSuccess(proxy: Proxy): void {
    const index = this.proxies.findIndex(
      (p) => p.host === proxy.host && p.port === proxy.port
    );

    if (index !== -1 && this.proxies[index].failureCount > 0) {
      this.proxies[index].failureCount = Math.max(0, this.proxies[index].failureCount - 1);
    }
  }

  markFailure(proxy: Proxy): void {
    const index = this.proxies.findIndex(
      (p) => p.host === proxy.host && p.port === proxy.port
    );

    if (index !== -1) {
      this.proxies[index].failureCount++;
      console.log(`⚠️ 代理 ${proxy.host}:${proxy.port} 失败次数: ${this.proxies[index].failureCount}`);

      if (this.proxies[index].failureCount >= this.failureThreshold) {
        console.log(`❌ 代理 ${proxy.host}:${proxy.port} 失败次数达到阈值，已剔除`);
        this.proxies.splice(index, 1);
        if (this.currentIndex >= this.proxies.length) {
          this.currentIndex = 0;
        }
      }
    }
  }

  formatProxyUrl(proxy: Proxy): string {
    let url = '';

    if (proxy.username && proxy.password) {
      url = `${proxy.username}:${proxy.password}@`;
    }

    url += `${proxy.host}:${proxy.port}`;
    return `http://${url}`;
  }

  getProxyCount(): number {
    return this.proxies.length;
  }

  getProxies(): Proxy[] {
    return [...this.proxies];
  }

  reloadFromFile(filePath?: string): Promise<void> {
    this.currentIndex = 0;
    return this.loadFromFile(filePath);
  }
}

export const proxyPool = new ProxyPool();
