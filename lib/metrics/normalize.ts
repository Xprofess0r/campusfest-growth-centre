import type { Quarantined } from './types';

function stable(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
}

export interface DedupResult<T> { rows: T[]; duplicatesIgnored: number; quarantined: Quarantined[] }

/** Dedupe by stable ID. Exact duplicates are ignored; same-ID rows that differ are quarantined (neither is kept). Missing IDs throw. */
export function dedupeById<T extends object>(table: string, key: keyof T & string, input: T[]): DedupResult<T> {
  const byId = new Map<string, T[]>();
  for (const r of input) {
    const id = (r as Record<string, unknown>)[key];
    if (id === null || id === undefined || id === '') throw new Error(`${table}: row with missing required ${key}`);
    const k = String(id);
    const g = byId.get(k); if (g) g.push(r); else byId.set(k, [r]);
  }
  const rows: T[] = []; const quarantined: Quarantined[] = []; let duplicatesIgnored = 0;
  for (const [id, group] of byId) {
    const distinct = new Set(group.map(stable));
    if (distinct.size === 1) { rows.push(group[0]!); duplicatesIgnored += group.length - 1; }
    else quarantined.push({ table, id, reason: `conflicting duplicates (${distinct.size} distinct versions)`, rows: group });
  }
  return { rows, duplicatesIgnored, quarantined };
}
