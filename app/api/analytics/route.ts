import { route, query } from '@/lib/api/http';
import { AnalyticsQuery } from '@/lib/validation/schemas';
import { kpisFor } from '@/lib/data/repo';
import { insights } from '@/lib/alerts/insights';
export const GET = route({}, async ({ req, sb, ws }) => { const q = query(req, AnalyticsQuery); const k = await kpisFor(sb, ws, q); return { kpis: k, insights: insights(k) }; });
