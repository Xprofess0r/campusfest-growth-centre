import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { serverClient } from '@/lib/supabase/server';
import { ConfigError } from '@/lib/env';
import { LlmError } from '@/lib/ai/copilot';

export class HttpError extends Error { constructor(public status: number, message: string, public code?: string) { super(message); } }
const MAX_BODY = 64 * 1024;
const buckets = new Map<string, { n: number; reset: number }>();
/** Per-instance sliding window (documented limitation: not shared across serverless instances). */
export function rateLimit(key: string, limit: number, windowMs = 60_000) {
  const now = Date.now(); const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return; }
  if (++b.n > limit) throw new HttpError(429, 'Too many requests; slow down and retry shortly.');
}
export function mapDbError(e: { code?: string; message?: string }): HttpError {
  const m = (e.message ?? 'Database error').replace(/^[A-Za-z_]+: /, (x) => x);
  switch (e.code) {
    case 'PT401': return new HttpError(401, 'Not authenticated');
    case 'PT403': case '42501': return new HttpError(403, 'You do not have permission for this workspace or action.');
    case 'PT404': return new HttpError(404, m);
    case 'PT409': case '23505': return new HttpError(409, m);
    case 'PT422': case '23514': case '23503': case '22P02': case '22007': case '22008': return new HttpError(422, m);
    default: return new HttpError(500, 'Unexpected database error');
  }
}
export function db<T>(r: {
  data: T | null;
  error: { code?: string; message?: string } | null;
}): T {
  if (r.error) {
    console.error("DATABASE ERROR:", r.error);
    throw mapDbError(r.error);
  }

  return r.data as T;
}

const wsCache = new Map<string, { ws: string; exp: number }>();
export interface Ctx<P = Record<string, string>> { req: NextRequest; sb: SupabaseClient; user: User; ws: string; params: P; requestId: string }
export function route<P = Record<string, string>>(opts: { limit?: number; key?: string }, handler: (c: Ctx<P>) => Promise<unknown>) {
  return async (req: NextRequest, rc: { params: Promise<P> }) => {
    const requestId = randomUUID();
    try {
      const sb = await serverClient();
      const { data: { user } } = await sb.auth.getUser(); if (!user) throw new HttpError(401, 'Not authenticated');
      rateLimit(`${user.id}:${opts.key ?? req.nextUrl.pathname}`, opts.limit ?? 120);
      let ws = wsCache.get(user.id); if (!ws || ws.exp < Date.now()) { ws = { ws: db<string>(await sb.rpc('bootstrap_workspace')), exp: Date.now() + 300_000 }; wsCache.set(user.id, ws); }
      const out = await handler({ req, sb, user, ws: ws.ws, params: (await rc.params) ?? ({} as P), requestId });
      return NextResponse.json(out ?? { ok: true }, { headers: { 'x-request-id': requestId } });
    } catch (e) {
      const h = toHttp(e); if (h.status >= 500) console.error(`[${requestId}]`, e instanceof Error ? e.message : 'error');   // redacted: message only
      return NextResponse.json({ error: h.message, requestId }, { status: h.status, headers: { 'x-request-id': requestId } });
    }
  };
}
function toHttp(e: unknown): HttpError {
  if (e instanceof HttpError) return e;
  if (e instanceof ZodError) return new HttpError(400, 'Invalid input: ' + e.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).slice(0, 5).join('; '));
  if (e instanceof LlmError) return new HttpError(e.status, e.message);
  if (e instanceof ConfigError) return new HttpError(503, e.message);
  return new HttpError(500, 'Unexpected server error');
}
export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const text = await req.text(); if (text.length > MAX_BODY) throw new HttpError(413, 'Payload too large');
  let json: unknown; try { json = text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, 'Body must be valid JSON'); }
  return schema.parse(json);
}
export function query<T>(req: NextRequest, schema: ZodType<T>): T { return schema.parse(Object.fromEntries(req.nextUrl.searchParams)); }
