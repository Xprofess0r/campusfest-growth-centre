import { route, body, db } from '@/lib/api/http';
import { CopilotBody } from '@/lib/validation/schemas';
import { runCopilot } from '@/lib/ai/copilot';
import { geminiLlm } from '@/lib/ai/gemini';
import { supabaseDeps } from '@/lib/ai/deps';
export const maxDuration = 60;
export const POST = route({ limit: 20, key: 'copilot' }, async ({ req, sb, ws, user }) => {
  const b = await body(req, CopilotBody);
  const llm = geminiLlm();   // throws ConfigError (503) when GEMINI_API_KEY / GEMINI_MODEL are missing: no canned fallback
  let threadId = b.threadId ?? null;
  if (!threadId) threadId = db<{ id: string }>(await sb.from('chat_threads').insert({ workspace_id: ws, user_id: user.id, title: b.message.slice(0, 60) }).select('id').single()).id;
  const prior = db<{ role: 'user' | 'assistant'; content: string }[]>(await sb.from('chat_messages').select('role,content').eq('thread_id', threadId).order('created_at', { ascending: false }).limit(12)) ?? [];
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 55_000);
  try {
    const out = await runCopilot({ llm, ctx: { mode: b.context.mode, date: b.context.date, campaignId: b.context.campaignId ?? null }, deps: supabaseDeps(sb, ws, b.context.mode), history: prior.reverse(), message: b.message, signal: ctl.signal });
    db(await sb.from('chat_messages').insert([{ thread_id: threadId, workspace_id: ws, user_id: user.id, role: 'user', content: b.message }, { thread_id: threadId, workspace_id: ws, user_id: user.id, role: 'assistant', content: out.answer, evidence: out.evidence, proposal_id: out.proposals[0]?.id ?? null }]));
    return { threadId, answer: out.answer, evidence: out.evidence, proposals: out.proposals };
  } finally { clearTimeout(timer); }
});
