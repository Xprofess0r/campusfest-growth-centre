import { route, body, db } from '@/lib/api/http';
import { TaskCreate } from '@/lib/validation/schemas';
import { listTasks } from '@/lib/data/repo';
export const GET = route({}, async ({ req, sb, ws }) => listTasks(sb, ws, { status: req.nextUrl.searchParams.get('status') ?? undefined, campaignPlanId: req.nextUrl.searchParams.get('campaignPlanId') ?? undefined }));
export const POST = route({ limit: 60 }, async ({ req, sb, ws, user }) => { const b = await body(req, TaskCreate); return db(await sb.from('tasks').insert({ ...b, workspace_id: ws, created_by: user.id, created_via: 'manual' }).select().single()); });
