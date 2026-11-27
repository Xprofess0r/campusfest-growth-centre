import { route, body, db } from '@/lib/api/http';
import { ResetBody } from '@/lib/validation/schemas';
export const POST = route({ limit: 5 }, async ({ req, sb, ws }) => { const b = await body(req, ResetBody); db(await sb.rpc('reset_demo_workspace', { p_ws: ws, p_confirm: b.confirm })); return { ok: true }; });
