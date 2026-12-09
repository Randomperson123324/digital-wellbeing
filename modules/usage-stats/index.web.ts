// The website can't see phone usage: everything here says "not supported".
import type { Usage } from './types';

export type { AppUsage, Usage } from './types';

export const isSupported = false;

export function hasAccess(): boolean {
  return false;
}

export function openAccessSettings(): void {}

export function getUsage(_startMs: number, _endMs: number): Promise<Usage> {
  return Promise.reject(new Error('usage_not_supported'));
}

export function startOfDay(at: Date = new Date()): number {
  return new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
}

export function getTodayUsage(): Promise<Usage> {
  return Promise.reject(new Error('usage_not_supported'));
}
