import { z } from 'zod';
const Public = z.object({ NEXT_PUBLIC_SUPABASE_URL: z.string().url(), NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10) });
export function publicEnv() {
  const r = Public.safeParse({ NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY });
  if (!r.success) throw new ConfigError('Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local (see .env.example).');
  return r.data;
}
export function geminiEnv() {
  const key = process.env.GEMINI_API_KEY, model = process.env.GEMINI_MODEL;
  if (!key || !model) throw new ConfigError('AI is not configured: set GEMINI_API_KEY and GEMINI_MODEL in .env.local. No fallback or canned answers are provided.');
  return { key, model };
}
export class ConfigError extends Error {}
