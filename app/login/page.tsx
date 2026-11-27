'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { browserClient } from '@/lib/supabase/browser';
export default function Login() {
  const r = useRouter(); const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  async function go(kind: 'in' | 'up') {
    setErr(''); setNote(''); setBusy(true);
    try {
      const sb = browserClient();
      if (kind === 'in') { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; r.push('/overview'); r.refresh(); }
      else { const { data, error } = await sb.auth.signUp({ email, password: pw }); if (error) throw error; if (data.session) { r.push('/overview'); r.refresh(); } else setNote('Account created. Confirm via the email link if your Supabase project requires it, then sign in.'); }
    } catch (e) { setErr(e instanceof Error ? e.message : 'Sign-in failed'); } finally { setBusy(false); }
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-sm items-center p-4"><div className="card w-full space-y-3">
      <h1 className="text-lg font-semibold">CampusFest Growth Center</h1><p className="text-sm text-slate-600">Sign in to your workspace. Each account gets a private demo workspace.</p>
      <div><label className="label" htmlFor="em">Email</label><input id="em" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div><label className="label" htmlFor="pw">Password</label><input id="pw" className="input" type="password" autoComplete="current-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      {err && <div role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{err}</div>}{note && <div role="status" className="rounded-lg bg-blue-50 p-2 text-sm text-blue-800">{note}</div>}
      <div className="flex gap-2"><button className="btn flex-1" disabled={busy || !email || pw.length < 8} onClick={() => go('in')}>Sign in</button><button className="btn-ghost flex-1" disabled={busy || !email || pw.length < 8} onClick={() => go('up')}>Create account</button></div>
    </div></main>
  );
}
