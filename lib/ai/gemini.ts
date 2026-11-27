import 'server-only';
import { GoogleGenAI, FunctionCallingConfigMode } from '@google/genai';
import { geminiEnv } from '@/lib/env';
import { LlmError, type Llm, type LlmTurn } from './copilot';

export function geminiLlm(timeoutMs = 25_000): Llm {
  const { key, model } = geminiEnv(); const ai = new GoogleGenAI({ apiKey: key });
  const clean = (s: string) => s.split(key).join('[key]').slice(0, 600);
  const dev = process.env.NODE_ENV !== 'production';
  return {
    userContent: (text) => ({ role: 'user', parts: [{ text }] }),
    toolResponses: (rs) => ({ role: 'user', parts: rs.map((r) => ({ functionResponse: { name: r.name, response: r.response as Record<string, unknown> } })) }),
    async generate(history, system, tools): Promise<LlmTurn> {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const res = await ai.models.generateContent({ model, contents: history as never, config: { systemInstruction: system, tools: [{ functionDeclarations: tools as never }], toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } }, temperature: 0.2, maxOutputTokens: 1500, abortSignal: ctl.signal } });
        const content = res.candidates?.[0]?.content;   // appended verbatim (keeps thought signatures)
        const calls = (res.functionCalls ?? []).map((c) => ({ name: c.name ?? '', args: c.args ?? {} }));
        return { text: calls.length ? null : (res.text ?? null), calls, modelContent: content };
      } catch (e) {
        const raw = e instanceof Error ? e.message : String(e);
        console.error(`[gemini] model=${model} error:`, clean(raw));   // server log only, key removed
        const detail = dev ? ` (${clean(raw).slice(0, 300)})` : '';
        if (ctl.signal.aborted) throw new LlmError('The AI request timed out.', 504);
        if (/429|quota|rate/i.test(raw)) throw new LlmError('The AI provider rate limit or quota was reached.' + detail, 429);
        if (/API key|PERMISSION|403|401|UNAUTHENTICATED/i.test(raw)) throw new LlmError('The AI provider rejected the credentials. Check GEMINI_API_KEY.' + detail, 502);
        if (/404|not found|not supported/i.test(raw)) throw new LlmError(`Model "${model}" was not found or does not support this call. Check GEMINI_MODEL.` + detail, 502);
        throw new LlmError('The AI provider returned an error.' + detail, 502);
      } finally { clearTimeout(t); }
    },
  };
}