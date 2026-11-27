import { readFileSync } from 'node:fs';
import type { SourceData } from '@/lib/metrics/types';
export const loadSource = (): SourceData => JSON.parse(readFileSync('data/source.json', 'utf8'));
export const clone = <T,>(x: T): T => structuredClone(x);
