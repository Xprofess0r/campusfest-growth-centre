import Link from 'next/link';
import { redirect } from 'next/navigation';
import { serverClient } from '@/lib/supabase/server';
import { ConfigError } from '@/lib/env';
const NAV = [['overview', 'Overview'], ['campaigns', 'Campaigns'], ['experiments', 'Experiments'], ['tasks', 'Tasks'], ['forecast', 'Forecast'], ['copilot', 'Copilot'], ['settings', 'Settings']] as const;
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let email = '';
  try { const sb = await serverClient(); const { data: { user } } = await sb.auth.getUser(); if (!user) redirect('/login'); email = user.email ?? ''; }
  catch (e) { if (e instanceof ConfigError) return <main className="mx-auto max-w-xl p-8"><div role="alert" className="card border-red-200 text-red-800"><h1 className="font-semibold">Configuration required</h1><p className="mt-2 text-sm">{e.message}</p></div></main>; throw e; }
  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <nav aria-label="Primary" className="border-b border-slate-200 bg-white md:min-h-screen md:w-56 md:border-b-0 md:border-r">
        <div className="px-4 py-4"><div className="text-sm font-semibold">CampusFest</div><div className="text-xs text-slate-500">Growth Center</div></div>
        <ul className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0">{NAV.map(([h, l]) => (<li key={h}><Link className="block whitespace-nowrap rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100" href={`/${h}`}>{l}</Link></li>))}</ul>
        <div className="hidden px-4 py-4 text-xs text-slate-500 md:block"><div className="truncate">{email}</div><form action="/auth/signout" method="post"><button className="mt-1 underline">Sign out</button></form></div>
      </nav>
      <main id="main" className="flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
