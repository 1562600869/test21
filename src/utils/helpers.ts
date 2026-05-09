import * as CryptoJS from 'crypto-js';
import { URL } from 'url';
import { v4 as uuidv4 } from 'uuid';

export function hashUrl(url: string): string {
  return CryptoJS.SHA256(url).toString(CryptoJS.enc.Hex);
}

export function extractDomain(url: string): string {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname;
  } catch {
    return '';
  }
}

export function generateId(): string {
  return uuidv4();
}

export function getRandomItem<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function calculateExponentialBackoff(attempt: number, baseDelay = 1000): number {
  return baseDelay * Math.pow(2, attempt - 1);
}
