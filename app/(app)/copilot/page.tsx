import { pageCtx, type SP } from '@/lib/page';
import { db } from '@/lib/api/http';
import { CopilotClient } from '@/components/CopilotClient';
export default async function Copilot({ searchParams }: { searchParams: SP }) {
  const c = await pageCtx(searchParams);
  const th = db<{ id: string }[]>(await c.sb.from('chat_threads').select('id').eq('workspace_id', c.ws).eq('user_id', c.user.id).order('created_at', { ascending: false }).limit(1))?.[0];
  const rows = th ? (db<{ role: 'user' | 'assistant'; content: string; evidence: { tool: string; label: string }[] | null }[]>(await c.sb.from('chat_messages').select('role,content,evidence').eq('thread_id', th.id).order('created_at').limit(40)) ?? []) : [];
  return (<div className="space-y-3"><h1 className="text-xl font-semibold">Copilot</h1><CopilotClient ctx={{ mode: c.mode, date: c.date, campaignId: c.campaignId }} threadId={th?.id ?? null} initial={rows.map((r) => ({ role: r.role, content: r.content, evidence: r.evidence ?? undefined }))} /></div>);
}
