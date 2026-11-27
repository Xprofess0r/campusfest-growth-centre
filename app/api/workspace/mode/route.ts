import { route, body, db } from '@/lib/api/http';
import { ModeBody } from '@/lib/validation/schemas';
export const POST = route({ limit: 30 }, async ({ req, sb, ws }) => { const b = await body(req, ModeBody); db(await sb.rpc('set_workspace_mode', { p_ws: ws, p_mode: b.mode })); return { mode: b.mode }; });
