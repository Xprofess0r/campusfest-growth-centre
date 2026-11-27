import { route, body, db } from '@/lib/api/http';
import { DemoSpend } from '@/lib/validation/schemas';
export const POST = route({ limit: 60 }, async ({ req, sb, ws }) => { const b = await body(req, DemoSpend); return { ...db<object>(await sb.rpc('add_demo_spend', { p_ws: ws, p_activity_id: 'SIM-' + b.idempotencyKey, p_campaign: b.campaignId, p_date: b.date, p_amount: b.amountInr, p_note: b.note ?? null })), simulated: true }; });
