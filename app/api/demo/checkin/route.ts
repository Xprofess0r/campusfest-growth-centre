import { route, body, db } from '@/lib/api/http';
import { DemoCheckin } from '@/lib/validation/schemas';
export const POST = route({ limit: 60 }, async ({ req, sb, ws }) => { const b = await body(req, DemoCheckin); return { ...db<object>(await sb.rpc('add_demo_checkin', { p_ws: ws, p_event_id: 'SIM-' + b.idempotencyKey, p_person_id: b.personId ?? null, p_new_person_name: b.newWalkinName ?? null, p_occurred_at: b.occurredAt })), simulated: true }; });
